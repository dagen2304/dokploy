import { getDokployUrl } from "@dokploy/server/services/admin";
import {
	execAsync,
	execAsyncRemote,
} from "@dokploy/server/utils/process/execAsync";
import { sendEmail } from "@dokploy/server/verification/send-verification-email";
import { notifyOwners } from "./billing";
import { getOlympeConfig } from "./config";
import { escapeHtml, renderOlympeEmail } from "./email-layout";
import { tenantServerId } from "./placement";

type Env = Record<string, string | undefined>;

const percent = (value: string | undefined, fallback: number) => {
	const parsed = Number.parseInt(value ?? "", 10);
	return Number.isFinite(parsed) && parsed > 0 && parsed <= 100
		? parsed
		: fallback;
};

export const getAlertConfig = (env: Env = process.env) => ({
	email: env.OLYMPE_ALERT_EMAIL?.trim() || null,
	telegramToken: env.OLYMPE_TELEGRAM_BOT_TOKEN?.trim() || null,
	telegramChatId: env.OLYMPE_TELEGRAM_CHAT_ID?.trim() || null,
	diskPercent: percent(env.OLYMPE_ALERT_DISK_PERCENT, 80),
	ramPercent: percent(env.OLYMPE_ALERT_RAM_PERCENT, 85),
	queueMinutes: Number.parseInt(env.OLYMPE_ALERT_QUEUE_MIN ?? "", 10) || 5,
});

export type ChannelResult = "envoyé" | "non configuré" | `échec : ${string}`;

const sendTelegram = async (text: string): Promise<ChannelResult> => {
	const { telegramToken, telegramChatId } = getAlertConfig();
	if (!telegramToken || !telegramChatId) return "non configuré";
	try {
		const response = await fetch(
			`https://api.telegram.org/bot${telegramToken}/sendMessage`,
			{
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					chat_id: telegramChatId,
					text,
					parse_mode: "HTML",
					disable_web_page_preview: true,
				}),
				signal: AbortSignal.timeout(10_000),
			},
		);
		if (response.ok) return "envoyé";
		// Telegram's error description never echoes the token.
		const body = (await response.json().catch(() => null)) as {
			description?: string;
		} | null;
		return `échec : ${body?.description ?? `HTTP ${response.status}`}`;
	} catch (error) {
		return `échec : ${error instanceof Error ? error.name : "erreur réseau"}`;
	}
};

const OPERATOR_PATH = "/dashboard/olympe";

const sendOperatorEmail = async (
	subject: string,
	lines: string[],
): Promise<ChannelResult> => {
	if (!process.env.SMTP_SERVER) return "non configuré";
	const html = `<p style="margin:0;">${lines.map(escapeHtml).join("<br>")}</p>`;
	const { email } = getAlertConfig();
	try {
		if (email) {
			const baseUrl = await getDokployUrl();
			await sendEmail({
				email,
				subject: `Olympe — ${subject}`,
				text: renderOlympeEmail({
					baseUrl,
					title: subject.charAt(0).toUpperCase() + subject.slice(1),
					body: html,
					action: {
						label: "Ouvrir la page opérateur",
						url: `${baseUrl}${OPERATOR_PATH}`,
					},
				}),
			});
		} else {
			const { operatorOrgId } = getOlympeConfig();
			if (!operatorOrgId) return "non configuré";
			await notifyOwners(operatorOrgId, subject, html, {
				label: "Ouvrir la page opérateur",
				path: OPERATOR_PATH,
			});
		}
		return "envoyé";
	} catch (error) {
		return `échec : ${error instanceof Error ? error.message : "erreur"}`;
	}
};

export const sendOperatorAlert = async (subject: string, lines: string[]) => {
	const [email, telegram] = await Promise.all([
		sendOperatorEmail(subject, lines),
		sendTelegram(
			`<b>${escapeHtml(subject)}</b>\n${lines.map(escapeHtml).join("\n")}`,
		),
	]);
	return { email, telegram };
};

export type HostLoad = {
	host: string | null;
	diskPercent: number;
	ramPercent: number;
};

const MEASURE =
	"df -P / | awk 'NR==2{gsub(\"%\",\"\",$5); print $5}'; free -b | awk '/^Mem:/{print $2, $7}'";

export const parseHostLoad = (stdout: string) => {
	const [diskLine = "", memLine = ""] = stdout.trim().split("\n");
	const disk = Number.parseInt(diskLine.trim(), 10);
	const [total = 0, available = 0] = memLine.trim().split(/\s+/).map(Number);
	if (!Number.isFinite(disk) || !(total > 0)) return null;
	return {
		diskPercent: disk,
		ramPercent: Math.round(((total - available) / total) * 100),
	};
};

const measureHost = async (host: string | null): Promise<HostLoad> => {
	const { stdout } = host
		? await execAsyncRemote(host, MEASURE)
		: await execAsync(MEASURE);
	const load = parseHostLoad(stdout);
	if (!load) throw new Error("mesure illisible");
	return { host, ...load };
};

export type QueueProbe = () => {
	partition: string;
	oldestWaitingSince: number | null;
	waiting: number;
}[];

let queueProbe: QueueProbe = () => [];

// The deployment queue lives in the app; it registers how to read it.
export const setQueueProbe = (probe: QueueProbe) => {
	queueProbe = probe;
};

export type AlertCondition = {
	key: string;
	subject: string;
	lines: string[];
};

type Measurement = HostLoad | { host: string | null; error: string };

type Snapshot = {
	measuredAt: Date;
	hosts: (Measurement & { name: string })[];
};

let lastSnapshot: Snapshot | null = null;
export const getLastSnapshot = () => lastSnapshot;

const hostName = (host: string | null, names: Map<string, string>) =>
	host ? (names.get(host) ?? host) : "Serveur principal";

// RAM spikes during a build are normal: memory only alerts when high at two
// checks in a row. Disk, unreachable servers and the queue alert at once.
export const evaluateConditions = (
	hosts: Measurement[],
	previousHighRam: Set<string>,
	queue: ReturnType<QueueProbe>,
	names: Map<string, string>,
	now: number,
	config: ReturnType<typeof getAlertConfig>,
) => {
	const conditions: AlertCondition[] = [];
	const highRam = new Set<string>();
	for (const item of hosts) {
		const name = hostName(item.host, names);
		const id = item.host ?? "main";
		if ("error" in item) {
			conditions.push({
				key: `down:${id}`,
				subject: `${name} injoignable`,
				lines: [`Impossible de mesurer ${name} : ${item.error}.`],
			});
			continue;
		}
		if (item.diskPercent >= config.diskPercent) {
			conditions.push({
				key: `disk:${id}`,
				subject: `disque de ${name} à ${item.diskPercent} %`,
				lines: [
					`Le disque de ${name} est utilisé à ${item.diskPercent} % (seuil ${config.diskPercent} %).`,
					"Au-delà de 100 %, déploiements, bases de données et journaux échouent.",
				],
			});
		}
		if (item.ramPercent >= config.ramPercent) {
			highRam.add(id);
			if (previousHighRam.has(id)) {
				conditions.push({
					key: `ram:${id}`,
					subject: `mémoire de ${name} à ${item.ramPercent} %`,
					lines: [
						`La mémoire de ${name} est utilisée à ${item.ramPercent} % depuis au moins deux mesures (seuil ${config.ramPercent} %).`,
					],
				});
			}
		}
	}
	for (const partition of queue) {
		if (!partition.oldestWaitingSince) continue;
		const minutes = Math.floor((now - partition.oldestWaitingSince) / 60_000);
		if (minutes < config.queueMinutes) continue;
		const host =
			partition.partition === "__local__" ? null : partition.partition;
		const name = hostName(host, names);
		conditions.push({
			key: `queue:${partition.partition}`,
			subject: `file de build bloquée sur ${name}`,
			lines: [
				`${partition.waiting} déploiement(s) en attente sur ${name}, le plus ancien depuis ${minutes} min.`,
				"Vérifiez la file dans Vue d'ensemble → Deployments → Queue.",
			],
		});
	}
	return { conditions, highRam };
};

const REMIND_AFTER_MS = 12 * 60 * 60 * 1000;
const active = new Map<string, { subject: string; lastSentAt: number }>();
let previousHighRam = new Set<string>();

export const runMonitoring = async (
	names: Map<string, string>,
	now = Date.now(),
) => {
	const hostsToMeasure = [null, tenantServerId()].filter(
		(host, index, list) => list.indexOf(host) === index,
	);
	const hosts = await Promise.all(
		hostsToMeasure.map((host) =>
			measureHost(host).catch((error: unknown) => ({
				host,
				error: error instanceof Error ? error.message : "erreur",
			})),
		),
	);
	lastSnapshot = {
		measuredAt: new Date(now),
		hosts: hosts.map((item) => ({ ...item, name: hostName(item.host, names) })),
	};

	const config = getAlertConfig();
	const { conditions, highRam } = evaluateConditions(
		hosts,
		previousHighRam,
		queueProbe(),
		names,
		now,
		config,
	);
	previousHighRam = highRam;

	const current = new Set(conditions.map((condition) => condition.key));
	for (const condition of conditions) {
		const known = active.get(condition.key);
		if (known && now - known.lastSentAt < REMIND_AFTER_MS) continue;
		await sendOperatorAlert(`⚠️ ${condition.subject}`, condition.lines);
		active.set(condition.key, { subject: condition.subject, lastSentAt: now });
	}
	for (const [key, known] of active) {
		if (current.has(key)) continue;
		active.delete(key);
		await sendOperatorAlert(`✅ résolu : ${known.subject}`, [
			"La situation est revenue à la normale.",
		]);
	}
	return { conditions, hosts };
};
