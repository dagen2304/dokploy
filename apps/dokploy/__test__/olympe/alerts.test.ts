import {
	evaluateConditions,
	getAlertConfig,
	parseHostLoad,
	sendOperatorAlert,
} from "@dokploy/server/services/olympe/alerts";
import { afterEach, describe, expect, it, vi } from "vitest";

const config = getAlertConfig({});
const names = new Map([["vps2", "olympe-run-1"]]);
const NOW = 1_000_000_000;

describe("getAlertConfig", () => {
	it("uses 80 % disk, 85 % memory and 5 min of queue by default", () => {
		expect(config).toMatchObject({
			diskPercent: 80,
			ramPercent: 85,
			queueMinutes: 5,
			telegramToken: null,
		});
	});

	it("ignores out-of-range thresholds", () => {
		expect(
			getAlertConfig({ OLYMPE_ALERT_DISK_PERCENT: "150" }).diskPercent,
		).toBe(80);
		expect(
			getAlertConfig({ OLYMPE_ALERT_DISK_PERCENT: "70" }).diskPercent,
		).toBe(70);
	});
});

describe("parseHostLoad", () => {
	it("reads df and free output", () => {
		expect(parseHostLoad("42\n16000000000 4000000000\n")).toEqual({
			diskPercent: 42,
			ramPercent: 75,
		});
	});

	it("refuses unreadable output", () => {
		expect(parseHostLoad("")).toBeNull();
		expect(parseHostLoad("abc\n0 0")).toBeNull();
	});
});

describe("evaluateConditions", () => {
	const run = (
		hosts: Parameters<typeof evaluateConditions>[0],
		previous = new Set<string>(),
		queue: Parameters<typeof evaluateConditions>[2] = [],
	) => evaluateConditions(hosts, previous, queue, names, NOW, config);

	it("alerts at once on disk, with the server's name", () => {
		const { conditions } = run([
			{ host: "vps2", diskPercent: 91, ramPercent: 10 },
		]);
		expect(conditions.map((c) => c.key)).toEqual(["disk:vps2"]);
		expect(conditions[0]?.subject).toContain("olympe-run-1");
	});

	it("alerts on memory only at the second high measure", () => {
		const first = run([{ host: null, diskPercent: 10, ramPercent: 95 }]);
		expect(first.conditions).toEqual([]);
		const second = run(
			[{ host: null, diskPercent: 10, ramPercent: 95 }],
			first.highRam,
		);
		expect(second.conditions.map((c) => c.key)).toEqual(["ram:main"]);
	});

	it("alerts when a server cannot be measured", () => {
		const { conditions } = run([{ host: "vps2", error: "timeout" }]);
		expect(conditions.map((c) => c.key)).toEqual(["down:vps2"]);
	});

	it("alerts when a deployment waits longer than the limit", () => {
		const queue = [
			{ partition: "vps2", oldestWaitingSince: NOW - 6 * 60_000, waiting: 3 },
			{ partition: "__local__", oldestWaitingSince: NOW - 60_000, waiting: 1 },
		];
		const { conditions } = run([], new Set(), queue);
		expect(conditions.map((c) => c.key)).toEqual(["queue:vps2"]);
		expect(conditions[0]?.lines[0]).toContain("3 déploiement(s)");
	});
});

describe("sendOperatorAlert", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.unstubAllEnvs();
	});

	it("sends to Telegram when configured, without leaking the token", async () => {
		vi.stubEnv("SMTP_SERVER", "");
		vi.stubEnv("OLYMPE_TELEGRAM_BOT_TOKEN", "123:secret");
		vi.stubEnv("OLYMPE_TELEGRAM_CHAT_ID", "-100");
		const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
		vi.stubGlobal("fetch", fetchMock);
		const result = await sendOperatorAlert("disque <plein>", ["ligne & suite"]);
		expect(result).toEqual({ email: "non configuré", telegram: "envoyé" });
		const [url, init] = fetchMock.mock.calls[0] as unknown as [
			string,
			RequestInit,
		];
		expect(url).toBe("https://api.telegram.org/bot123:secret/sendMessage");
		expect(JSON.parse(String(init.body))).toMatchObject({
			chat_id: "-100",
			text: "<b>disque &lt;plein&gt;</b>\nligne &amp; suite",
			parse_mode: "HTML",
		});
	});

	it("reports Telegram's error message", async () => {
		vi.stubEnv("SMTP_SERVER", "");
		vi.stubEnv("OLYMPE_TELEGRAM_BOT_TOKEN", "123:secret");
		vi.stubEnv("OLYMPE_TELEGRAM_CHAT_ID", "-100");
		vi.stubGlobal(
			"fetch",
			vi.fn(
				async () =>
					new Response(JSON.stringify({ description: "chat not found" }), {
						status: 400,
					}),
			),
		);
		const result = await sendOperatorAlert("test", []);
		expect(result.telegram).toBe("échec : chat not found");
	});

	it("skips channels that are not configured", async () => {
		vi.stubEnv("SMTP_SERVER", "");
		vi.stubEnv("OLYMPE_TELEGRAM_BOT_TOKEN", "");
		const result = await sendOperatorAlert("test", []);
		expect(result).toEqual({
			email: "non configuré",
			telegram: "non configuré",
		});
	});
});
