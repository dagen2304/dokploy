import { and, desc, eq, gt, inArray } from "drizzle-orm";
import { quote } from "shell-quote";
import { db } from "../../db";
import { organization } from "../../db/schema/account";
import { applications } from "../../db/schema/application";
import { compose } from "../../db/schema/compose";
import { deployments } from "../../db/schema/deployment";
import {
	olympeScanException,
	olympeScanResult,
	olympeSetting,
} from "../../db/schema/olympe";
import { execAsync, execAsyncRemote } from "../../utils/process/execAsync";
import {
	isClientOrganization,
	isMultiTenant,
	organizationIdOfService,
} from "./tenancy";

export type ScanMode = "off" | "warn" | "block";
export type ScanServiceType = "application" | "compose";

const SCAN_MODE_KEY = "scan_mode";
// Warn first, so clients hear about their vulnerable images before any
// deployment gets refused.
const DEFAULT_SCAN_MODE: ScanMode = "warn";
const DEFAULT_SCANNER_IMAGE = "aquasec/trivy:0.71.2";
const SCAN_TIMEOUT_SECONDS = 900;
export const MAX_EXCEPTION_DAYS = 90;
export const SCAN_MARKER = "[olympe-scan]";

const VULNERABILITY_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{2,63}$/;

export const isValidVulnerabilityId = (id: string) => VULNERABILITY_ID.test(id);

export const scannerImage = (
	env: Record<string, string | undefined> = process.env,
) => env.OLYMPE_TRIVY_IMAGE?.trim() || DEFAULT_SCANNER_IMAGE;

// Trivy's own release channels were hijacked in March 2026 and tags were
// re-pointed to malicious builds: only a digest guarantees which scanner runs
// with access to the Docker socket.
export const isPinnedImage = (image: string) =>
	/@sha256:[a-f0-9]{64}$/.test(image);

export const getScanMode = async (): Promise<ScanMode> => {
	const row = await db.query.olympeSetting.findFirst({
		where: eq(olympeSetting.key, SCAN_MODE_KEY),
	});
	const value = row?.value;
	return value === "off" || value === "warn" || value === "block"
		? value
		: DEFAULT_SCAN_MODE;
};

export const setScanMode = async (mode: ScanMode) => {
	await db
		.insert(olympeSetting)
		.values({ key: SCAN_MODE_KEY, value: mode })
		.onConflictDoUpdate({
			target: olympeSetting.key,
			set: { value: mode, updatedAt: new Date() },
		});
};

// Trivy runs templates against the list of results itself, not the whole
// report: the root is ranged over with `.`, there is no `.Results` field.
const REPORT_TEMPLATE = `{{- range . }}{{ $target := .Target }}{{ range .Vulnerabilities }}{{ if .FixedVersion }}FIX{{ else }}NOFIX{{ end }}|{{ .VulnerabilityID }}|{{ .PkgName }}|{{ .InstalledVersion }}|{{ .FixedVersion }}|{{ $target }}
{{ end }}{{ end }}`;

// POSIX sh: the deployment shells are not guaranteed to be bash. Each image
// is scanned for critical vulnerabilities only. Those with a published fix
// count towards blocking; those without one are reported but never block,
// since the client cannot act on them.
export const scanPreamble = ({
	mode,
	ignore,
	scanner,
}: {
	mode: Exclude<ScanMode, "off">;
	ignore: string[];
	scanner: string;
}) => {
	const ignoreLines = ignore.filter(isValidVulnerabilityId).join("\n");
	return `
OLYMPE_SCAN_MODE=${mode}
OLYMPE_SCAN_BLOCKING=0
OLYMPE_SCAN_DIR="$(mktemp -d /tmp/olympe-scan.XXXXXX)"
cat > "$OLYMPE_SCAN_DIR/report.tpl" <<'OLYMPE_SCAN_TPL'
${REPORT_TEMPLATE}
OLYMPE_SCAN_TPL
cat > "$OLYMPE_SCAN_DIR/.trivyignore" <<'OLYMPE_SCAN_IGNORE'
${ignoreLines}
OLYMPE_SCAN_IGNORE
olympe_scan() {
	olympe_image="$1"
	echo "🔎 Analyse de sécurité de $olympe_image (failles critiques)…"
	if ! timeout ${SCAN_TIMEOUT_SECONDS} docker run --rm \\
		-v /var/run/docker.sock:/var/run/docker.sock:ro \\
		-v olympe-trivy-cache:/root/.cache/ \\
		-v "$OLYMPE_SCAN_DIR":/olympe:ro \\
		${quote([scanner])} image --quiet --no-progress --image-src docker \\
		--scanners vuln --severity CRITICAL \\
		--ignorefile /olympe/.trivyignore \\
		--format template --template @/olympe/report.tpl \\
		"$olympe_image" > "$OLYMPE_SCAN_DIR/report.txt" 2> "$OLYMPE_SCAN_DIR/errors.txt"; then
		echo "⚠️ L'analyse de sécurité n'a pas pu aboutir, le déploiement continue :"
		tail -n 5 "$OLYMPE_SCAN_DIR/errors.txt" || true
		echo "${SCAN_MARKER} image=$olympe_image status=error"
		return 0
	fi
	olympe_fixable=0
	olympe_unfixed=0
	olympe_ids=""
	while IFS='|' read -r olympe_kind olympe_id olympe_pkg olympe_installed olympe_fixed olympe_target || [ -n "$olympe_kind" ]; do
		[ -n "$olympe_id" ] || continue
		if [ "$olympe_kind" = FIX ]; then
			olympe_fixable=$((olympe_fixable + 1))
			case ",$olympe_ids," in *",$olympe_id,"*) ;; *) olympe_ids="$olympe_ids\${olympe_ids:+,}$olympe_id" ;; esac
			echo "   ❌ $olympe_id · $olympe_pkg $olympe_installed, corrigée en $olympe_fixed ($olympe_target)"
		else
			olympe_unfixed=$((olympe_unfixed + 1))
			echo "   ⚠️ $olympe_id · $olympe_pkg $olympe_installed, pas encore de correctif ($olympe_target)"
		fi
	done < "$OLYMPE_SCAN_DIR/report.txt"
	if [ "$olympe_fixable" -eq 0 ] && [ "$olympe_unfixed" -eq 0 ]; then
		echo "✅ Aucune faille critique trouvée."
	elif [ "$olympe_unfixed" -gt 0 ]; then
		echo "ℹ️ $olympe_unfixed faille(s) critique(s) n'ont pas encore de correctif publié : elles ne bloquent pas le déploiement, mais surveillez les mises à jour de votre image."
	fi
	echo "${SCAN_MARKER} image=$olympe_image status=ok fixable=$olympe_fixable unfixed=$olympe_unfixed ids=$olympe_ids"
	OLYMPE_SCAN_BLOCKING=$((OLYMPE_SCAN_BLOCKING + olympe_fixable))
}
olympe_scan_verdict() {
	rm -rf "$OLYMPE_SCAN_DIR"
	if [ "$OLYMPE_SCAN_BLOCKING" -gt 0 ]; then
		if [ "$OLYMPE_SCAN_MODE" = block ]; then
			echo "${SCAN_MARKER} verdict=blocked"
			echo "❌ Déploiement bloqué : $OLYMPE_SCAN_BLOCKING faille(s) critique(s) ont un correctif disponible. Mettez à jour les paquets indiqués ci-dessus (souvent en passant à une version plus récente de l'image de base), puis redéployez. La version déjà en ligne, s'il y en a une, n'a pas été modifiée."
			exit 1
		fi
		echo "⚠️ $OLYMPE_SCAN_BLOCKING faille(s) critique(s) ont un correctif disponible. Le déploiement continue pour l'instant, mais ces failles bloqueront bientôt vos déploiements : corrigez-les dès que possible."
	fi
}
`;
};

type ScanTarget = {
	appName: string;
	environment?: { project?: { organizationId?: string | null } | null } | null;
};

const scanSettingsFor = async (
	target: ScanTarget,
	exceptionFilter: { applicationId?: string; composeId?: string },
) => {
	if (!isMultiTenant()) return null;
	const organizationId = await organizationIdOfService(target);
	if (!isClientOrganization(organizationId)) return null;
	const mode = await getScanMode();
	if (mode === "off") return null;
	const ignore = await activeExceptionIds(exceptionFilter);
	return scanPreamble({ mode, ignore, scanner: scannerImage() });
};

export const applicationScanCommand = async (application: {
	applicationId: string;
	appName: string;
	sourceType: string;
	dockerImage: string | null;
	environment?: ScanTarget["environment"];
}) => {
	const preamble = await scanSettingsFor(application, {
		applicationId: application.applicationId,
	});
	if (!preamble) return "";
	const image =
		application.sourceType === "docker"
			? application.dockerImage
			: `${application.appName}:latest`;
	if (!image) return "";
	return `${preamble}
olympe_scan ${quote([image])}
olympe_scan_verdict
`;
};

// Builds and pulls what `up` / `stack deploy` would run, so the exact images
// are scanned before any container is replaced.
export const composeScanCommand = async (
	target: {
		composeId: string;
		appName: string;
		composeType: string;
		pullImages: boolean | null;
		environment?: ScanTarget["environment"];
	},
	dockerCompose: string,
	dockerEnv: string,
) => {
	const preamble = await scanSettingsFor(target, {
		composeId: target.composeId,
	});
	if (!preamble) return "";
	const build =
		target.composeType === "docker-compose"
			? `${dockerCompose} build 2>&1 || { echo "Error: ❌ Docker build failed"; exit 1; }`
			: "";
	return `${preamble}
${build}
OLYMPE_SCAN_IMAGES="$(${dockerCompose} config --images 2>/dev/null | sort -u)" || OLYMPE_SCAN_IMAGES=""
if [ -z "$OLYMPE_SCAN_IMAGES" ]; then
	echo "⚠️ Impossible de lister les images du compose : analyse de sécurité ignorée."
fi
for olympe_compose_image in $OLYMPE_SCAN_IMAGES; do
	if ${target.pullImages ? "true" : "false"} || ! docker image inspect "$olympe_compose_image" >/dev/null 2>&1; then
		${dockerEnv} docker pull "$olympe_compose_image" >/dev/null 2>&1 || true
	fi
	olympe_scan "$olympe_compose_image"
done
olympe_scan_verdict
`;
};

export const activeExceptionIds = async (filter: {
	applicationId?: string;
	composeId?: string;
}) => {
	const serviceCondition = filter.applicationId
		? eq(olympeScanException.applicationId, filter.applicationId)
		: filter.composeId
			? eq(olympeScanException.composeId, filter.composeId)
			: null;
	if (!serviceCondition) return [];
	const rows = await db
		.select({ id: olympeScanException.vulnerabilityId })
		.from(olympeScanException)
		.where(
			and(serviceCondition, gt(olympeScanException.expiresAt, new Date())),
		);
	return [...new Set(rows.map((row) => row.id))];
};

export type ScanFinding = {
	id: string;
	pkg: string;
	installed: string;
	fixed: string | null;
	target: string;
};

export type ParsedScan = {
	image: string;
	status: "ok" | "error";
	fixable: number;
	unfixed: number;
	ids: string[];
	findings: ScanFinding[];
};

const MAX_STORED_FINDINGS = 100;
const SCAN_START = "🔎 Analyse de sécurité de ";
const FIXABLE_LINE = /^\s*❌ (\S+) · (\S+) (\S+), corrigée en (\S+) \((.*)\)$/u;
const UNFIXED_LINE =
	/^\s*⚠️ (\S+) · (\S+) (\S+), pas encore de correctif \((.*)\)$/u;

// Reads back what the scan script printed: the machine summary of each image
// and, for the client's service page, the detail of every vulnerability.
export const parseScanLog = (log: string) => {
	const scans = new Map<string, ParsedScan>();
	let blocked = false;
	let pending: ScanFinding[] = [];
	for (const line of log.split("\n")) {
		if (line.includes(SCAN_START)) {
			pending = [];
			continue;
		}
		const fixable = FIXABLE_LINE.exec(line);
		const unfixed = fixable ? null : UNFIXED_LINE.exec(line);
		if (fixable || unfixed) {
			const [, id, pkg, installed] = (fixable ?? unfixed) as RegExpExecArray;
			if (isValidVulnerabilityId(id as string)) {
				pending.push({
					id: id as string,
					pkg: pkg as string,
					installed: installed as string,
					fixed: fixable ? (fixable[4] as string) : null,
					target: (fixable
						? fixable[5]
						: (unfixed as RegExpExecArray)[4]) as string,
				});
			}
			continue;
		}
		const at = line.indexOf(SCAN_MARKER);
		if (at === -1) continue;
		const fields = Object.fromEntries(
			line
				.slice(at + SCAN_MARKER.length)
				.trim()
				.split(/\s+/)
				.map((pair) => {
					const eq = pair.indexOf("=");
					return eq === -1
						? [pair, ""]
						: [pair.slice(0, eq), pair.slice(eq + 1)];
				}),
		);
		if (fields.verdict === "blocked") {
			blocked = true;
			continue;
		}
		if (!fields.image) continue;
		scans.set(fields.image, {
			image: fields.image,
			status: fields.status === "ok" ? "ok" : "error",
			fixable: Number.parseInt(fields.fixable ?? "", 10) || 0,
			unfixed: Number.parseInt(fields.unfixed ?? "", 10) || 0,
			ids: (fields.ids ?? "").split(",").filter(isValidVulnerabilityId),
			findings: pending.slice(0, MAX_STORED_FINDINGS),
		});
		pending = [];
	}
	return { scans: [...scans.values()], blocked };
};

// Called once a deployment ends: copies the scan summary written in its log
// into the database, so the operator sees which services are (or would be)
// blocked without opening every log.
export const recordScanFromDeployment = async (deploymentId: string) => {
	if (!isMultiTenant()) return;
	const deployment = await db.query.deployments.findFirst({
		where: eq(deployments.deploymentId, deploymentId),
		with: {
			application: {
				columns: { applicationId: true, serverId: true, buildServerId: true },
				with: {
					environment: {
						with: { project: { columns: { organizationId: true } } },
					},
				},
			},
			compose: {
				columns: { composeId: true, serverId: true },
				with: {
					environment: {
						with: { project: { columns: { organizationId: true } } },
					},
				},
			},
		},
	});
	if (!deployment) return;
	const service = deployment.application
		? {
				type: "application" as const,
				id: deployment.application.applicationId,
				organizationId:
					deployment.application.environment.project.organizationId,
				serverId:
					deployment.application.buildServerId ??
					deployment.application.serverId,
			}
		: deployment.compose
			? {
					type: "compose" as const,
					id: deployment.compose.composeId,
					organizationId: deployment.compose.environment.project.organizationId,
					serverId: deployment.compose.serverId,
				}
			: null;
	if (!service || !isClientOrganization(service.organizationId)) return;

	const patterns = [SCAN_MARKER, SCAN_START, "   ❌ ", "   ⚠️ "]
		.map((pattern) => `-e ${quote([pattern])}`)
		.join(" ");
	const command = `grep -F ${patterns} ${quote([deployment.logPath])} || true`;
	const { stdout } = service.serverId
		? await execAsyncRemote(service.serverId, command)
		: await execAsync(command);
	const { scans, blocked } = parseScanLog(stdout);
	if (scans.length === 0) return;

	await db.transaction(async (tx) => {
		await tx
			.delete(olympeScanResult)
			.where(
				and(
					eq(olympeScanResult.serviceType, service.type),
					eq(olympeScanResult.serviceId, service.id),
				),
			);
		await tx.insert(olympeScanResult).values(
			scans.map((scan) => ({
				serviceType: service.type,
				serviceId: service.id,
				image: scan.image,
				organizationId: service.organizationId,
				status: scan.status,
				fixable: scan.fixable,
				unfixed: scan.unfixed,
				vulnerabilityIds: scan.ids.join(","),
				findings: scan.findings,
				blocked: blocked && scan.fixable > 0,
				deploymentId,
			})),
		);
	});
};

export const scanOverview = async () => {
	const results = await db
		.select({
			serviceType: olympeScanResult.serviceType,
			serviceId: olympeScanResult.serviceId,
			image: olympeScanResult.image,
			organizationId: olympeScanResult.organizationId,
			organizationName: organization.name,
			status: olympeScanResult.status,
			fixable: olympeScanResult.fixable,
			unfixed: olympeScanResult.unfixed,
			vulnerabilityIds: olympeScanResult.vulnerabilityIds,
			blocked: olympeScanResult.blocked,
			scannedAt: olympeScanResult.scannedAt,
		})
		.from(olympeScanResult)
		.innerJoin(
			organization,
			eq(organization.id, olympeScanResult.organizationId),
		)
		.orderBy(desc(olympeScanResult.scannedAt));

	const applicationIds = results
		.filter((row) => row.serviceType === "application")
		.map((row) => row.serviceId);
	const composeIds = results
		.filter((row) => row.serviceType === "compose")
		.map((row) => row.serviceId);
	const names = new Map<string, string>();
	if (applicationIds.length > 0) {
		for (const row of await db
			.select({ id: applications.applicationId, name: applications.name })
			.from(applications)
			.where(inArray(applications.applicationId, applicationIds))) {
			names.set(`application:${row.id}`, row.name);
		}
	}
	if (composeIds.length > 0) {
		for (const row of await db
			.select({ id: compose.composeId, name: compose.name })
			.from(compose)
			.where(inArray(compose.composeId, composeIds))) {
			names.set(`compose:${row.id}`, row.name);
		}
	}

	const exceptions = await db
		.select({
			exceptionId: olympeScanException.exceptionId,
			organizationName: organization.name,
			applicationId: olympeScanException.applicationId,
			composeId: olympeScanException.composeId,
			vulnerabilityId: olympeScanException.vulnerabilityId,
			reason: olympeScanException.reason,
			expiresAt: olympeScanException.expiresAt,
		})
		.from(olympeScanException)
		.innerJoin(
			organization,
			eq(organization.id, olympeScanException.organizationId),
		)
		.where(gt(olympeScanException.expiresAt, new Date()))
		.orderBy(olympeScanException.expiresAt);

	const serviceName = (type: ScanServiceType, id: string | null) =>
		id ? (names.get(`${type}:${id}`) ?? null) : null;

	const scanner = scannerImage();
	return {
		mode: await getScanMode(),
		scanner,
		scannerPinned: isPinnedImage(scanner),
		scannedServices: new Set(
			results.map((row) => `${row.serviceType}:${row.serviceId}`),
		).size,
		errors: results.filter((row) => row.status === "error").length,
		findings: results
			.filter(
				(row) =>
					row.fixable > 0 && names.has(`${row.serviceType}:${row.serviceId}`),
			)
			.map((row) => ({
				...row,
				serviceName: serviceName(row.serviceType, row.serviceId) ?? "",
				vulnerabilityIds: row.vulnerabilityIds.split(",").filter(Boolean),
			})),
		exceptions: exceptions.map((row) => ({
			...row,
			serviceName:
				serviceName("application", row.applicationId) ??
				serviceName("compose", row.composeId) ??
				"Service supprimé",
		})),
	};
};

export const addScanException = async (input: {
	serviceType: ScanServiceType;
	serviceId: string;
	vulnerabilityId: string;
	reason: string;
	days: number;
	createdBy: string;
}) => {
	if (!isValidVulnerabilityId(input.vulnerabilityId)) {
		throw new Error("Identifiant de faille invalide.");
	}
	const days = Math.min(
		Math.max(Math.round(input.days), 1),
		MAX_EXCEPTION_DAYS,
	);
	const service =
		input.serviceType === "application"
			? await db.query.applications.findFirst({
					where: eq(applications.applicationId, input.serviceId),
					columns: { applicationId: true },
					with: {
						environment: {
							with: { project: { columns: { organizationId: true } } },
						},
					},
				})
			: await db.query.compose.findFirst({
					where: eq(compose.composeId, input.serviceId),
					columns: { composeId: true },
					with: {
						environment: {
							with: { project: { columns: { organizationId: true } } },
						},
					},
				});
	if (!service) throw new Error("Service introuvable.");
	const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
	await db.insert(olympeScanException).values({
		organizationId: service.environment.project.organizationId,
		applicationId: input.serviceType === "application" ? input.serviceId : null,
		composeId: input.serviceType === "compose" ? input.serviceId : null,
		vulnerabilityId: input.vulnerabilityId,
		reason: input.reason,
		expiresAt,
		createdBy: input.createdBy,
	});
	return { expiresAt };
};

export const removeScanException = async (exceptionId: string) => {
	await db
		.delete(olympeScanException)
		.where(eq(olympeScanException.exceptionId, exceptionId));
};

// The last scan of one client service, for its own page. Null when the
// service is not scanned at all (operator space, single-tenant install).
export const serviceScanSummary = async (
	serviceType: ScanServiceType,
	serviceId: string,
	organizationId: string,
) => {
	if (!isMultiTenant() || !isClientOrganization(organizationId)) return null;
	const images = await db
		.select({
			image: olympeScanResult.image,
			status: olympeScanResult.status,
			fixable: olympeScanResult.fixable,
			unfixed: olympeScanResult.unfixed,
			findings: olympeScanResult.findings,
			blocked: olympeScanResult.blocked,
			scannedAt: olympeScanResult.scannedAt,
		})
		.from(olympeScanResult)
		.where(
			and(
				eq(olympeScanResult.serviceType, serviceType),
				eq(olympeScanResult.serviceId, serviceId),
				eq(olympeScanResult.organizationId, organizationId),
			),
		)
		.orderBy(olympeScanResult.image);
	const exceptions = await activeExceptionIds(
		serviceType === "application"
			? { applicationId: serviceId }
			: { composeId: serviceId },
	);
	return { mode: await getScanMode(), images, exceptions };
};
