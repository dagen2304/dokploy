import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	isPinnedImage,
	isValidVulnerabilityId,
	parseScanLog,
	scannerImage,
	scanPreamble,
} from "@dokploy/server/services/olympe/scan";
import { describe, expect, it } from "vitest";

const REPORT_FIXABLE = [
	"FIX|CVE-2024-0001|openssl|3.0.1|3.0.13|app (debian 12.4)",
	"NOFIX|CVE-2024-0002|zlib|1.2.13||app (debian 12.4)",
	"FIX|CVE-2024-0001|openssl|3.0.1|3.0.13|other",
].join("\n");

// Runs the generated script under dash with a fake `docker` that prints the
// given Trivy report, the same way the deployment shell would.
const runScan = (
	mode: "warn" | "block",
	report: string | null,
	ignore: string[] = [],
) => {
	const bin = mkdtempSync(join(tmpdir(), "olympe-scan-bin-"));
	const reportFile = join(bin, "report");
	writeFileSync(reportFile, report ?? "");
	writeFileSync(
		join(bin, "docker"),
		report === null
			? `#!/bin/sh\necho "FATAL db download failed" >&2\nexit 1\n`
			: `#!/bin/sh\nfor last; do :; done\nfor arg; do case "$arg" in --ignorefile) ;; esac; done\ncat ${JSON.stringify(reportFile)}\n`,
	);
	chmodSync(join(bin, "docker"), 0o755);
	const script = `set -e
${scanPreamble({ mode, ignore, scanner: "aquasec/trivy:test" })}
olympe_scan 'shop-web:latest'
olympe_scan_verdict
echo "SUITE"`;
	try {
		const stdout = execFileSync("/usr/bin/dash", ["-c", script], {
			env: { ...process.env, PATH: `${bin}:/usr/bin:/bin` },
			encoding: "utf8",
		});
		return { code: 0, stdout };
	} catch (error) {
		const failure = error as { status: number; stdout: string };
		return { code: failure.status, stdout: failure.stdout };
	}
};

describe("vulnerability scan script", () => {
	it("blocks in block mode when a critical vulnerability has a fix", () => {
		const { code, stdout } = runScan("block", REPORT_FIXABLE);
		expect(code).toBe(1);
		expect(stdout).toContain(
			"❌ CVE-2024-0001 · openssl 3.0.1, corrigée en 3.0.13",
		);
		expect(stdout).toContain("pas encore de correctif");
		expect(stdout).toContain("Déploiement bloqué : 2 faille(s)");
		expect(stdout).not.toContain("SUITE");
		const { scans, blocked } = parseScanLog(stdout);
		expect(blocked).toBe(true);
		expect(scans).toEqual([
			{
				image: "shop-web:latest",
				status: "ok",
				fixable: 2,
				unfixed: 1,
				ids: ["CVE-2024-0001"],
				findings: [
					{
						id: "CVE-2024-0001",
						pkg: "openssl",
						installed: "3.0.1",
						fixed: "3.0.13",
						target: "app (debian 12.4)",
					},
					{
						id: "CVE-2024-0002",
						pkg: "zlib",
						installed: "1.2.13",
						fixed: null,
						target: "app (debian 12.4)",
					},
					{
						id: "CVE-2024-0001",
						pkg: "openssl",
						installed: "3.0.1",
						fixed: "3.0.13",
						target: "other",
					},
				],
			},
		]);
	});

	it("only warns in warn mode", () => {
		const { code, stdout } = runScan("warn", REPORT_FIXABLE);
		expect(code).toBe(0);
		expect(stdout).toContain("bloqueront bientôt vos déploiements");
		expect(stdout).toContain("SUITE");
		expect(parseScanLog(stdout).blocked).toBe(false);
	});

	it("never blocks on vulnerabilities without a fix", () => {
		const { code, stdout } = runScan(
			"block",
			"NOFIX|CVE-2024-0002|zlib|1.2.13||app",
		);
		expect(code).toBe(0);
		expect(stdout).toContain("ne bloquent pas le déploiement");
	});

	it("reports a clean image", () => {
		const { code, stdout } = runScan("block", "");
		expect(code).toBe(0);
		expect(stdout).toContain("Aucune faille critique trouvée");
	});

	it("lets the deployment through when the scanner itself fails", () => {
		const { code, stdout } = runScan("block", null);
		expect(code).toBe(0);
		expect(stdout).toContain("n'a pas pu aboutir");
		expect(stdout).toContain("FATAL db download failed");
		expect(parseScanLog(stdout).scans[0]?.status).toBe("error");
	});

	it("writes only well-formed vulnerability ids to the ignore file", () => {
		const script = scanPreamble({
			mode: "block",
			ignore: ["CVE-2024-0001", "x; rm -rf /", "GHSA-abcd-efgh-ijkl"],
			scanner: "aquasec/trivy:test",
		});
		expect(script).toContain(
			"CVE-2024-0001\nGHSA-abcd-efgh-ijkl\nOLYMPE_SCAN_IGNORE",
		);
		expect(script).not.toContain("x; rm");
	});
});

describe("scan settings", () => {
	it("validates vulnerability ids", () => {
		expect(isValidVulnerabilityId("CVE-2024-12345")).toBe(true);
		expect(isValidVulnerabilityId("GHSA-ghv9-86vm-4v8m")).toBe(true);
		expect(isValidVulnerabilityId("a b")).toBe(false);
		expect(isValidVulnerabilityId("$(id)")).toBe(false);
	});

	it("only treats digest references as pinned", () => {
		expect(isPinnedImage("aquasec/trivy:0.71.2")).toBe(false);
		expect(isPinnedImage(`aquasec/trivy:0.71.2@sha256:${"a".repeat(64)}`)).toBe(
			true,
		);
		expect(scannerImage({ OLYMPE_TRIVY_IMAGE: " custom:1 " })).toBe("custom:1");
	});
});

// The real Trivy binary, when present (TRIVY_BIN or on PATH), renders a stored
// report through the generated template: this is the part a fake docker
// cannot check.
const trivyBin =
	process.env.TRIVY_BIN ??
	(spawnSync("trivy", ["--version"]).status === 0 ? "trivy" : null);

describe.skipIf(
	!trivyBin || (process.env.TRIVY_BIN && !existsSync(process.env.TRIVY_BIN)),
)("scan script with the real Trivy", () => {
	it("parses the report Trivy renders with our template", () => {
		const bin = mkdtempSync(join(tmpdir(), "olympe-scan-real-"));
		const fixture = join(__dirname, "fixtures", "trivy-report.json");
		writeFileSync(
			join(bin, "docker"),
			`#!/bin/sh
for arg; do case "$arg" in *:/olympe:ro) dir="\${arg%:/olympe:ro}" ;; esac; done
exec ${JSON.stringify(trivyBin)} convert --quiet --format template --template "@$dir/report.tpl" ${JSON.stringify(fixture)}
`,
		);
		chmodSync(join(bin, "docker"), 0o755);
		const script = `set -e
${scanPreamble({ mode: "block", ignore: [], scanner: "aquasec/trivy:test" })}
olympe_scan 'shop:latest'
olympe_scan_verdict`;
		const result = spawnSync("/usr/bin/dash", ["-c", script], {
			env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
			encoding: "utf8",
		});
		expect(result.status).toBe(1);
		expect(parseScanLog(result.stdout).scans).toEqual([
			{
				image: "shop:latest",
				status: "ok",
				fixable: 2,
				unfixed: 1,
				ids: ["CVE-2024-0001", "GHSA-xxxx-yyyy-zzzz"],
				findings: [
					{
						id: "CVE-2024-0001",
						pkg: "openssl",
						installed: "3.0.1",
						fixed: "3.0.13",
						target: "shop:latest (debian 12.4)",
					},
					{
						id: "CVE-2024-0002",
						pkg: "zlib",
						installed: "1.2.13",
						fixed: null,
						target: "shop:latest (debian 12.4)",
					},
					{
						id: "GHSA-xxxx-yyyy-zzzz",
						pkg: "lodash",
						installed: "4.17.0",
						fixed: "4.17.21",
						target: "app/package-lock.json",
					},
				],
			},
		]);
		expect(result.stdout).toContain(
			"❌ CVE-2024-0001 · openssl 3.0.1, corrigée en 3.0.13 (shop:latest (debian 12.4))",
		);
	});
});

describe("parseScanLog with several images", () => {
	it("attaches each detail line to the image it belongs to", () => {
		const log = [
			"🔎 Analyse de sécurité de api:latest (failles critiques)…",
			"   ❌ CVE-2024-1 · openssl 3.0.1, corrigée en 3.0.2 (api (alpine 3.19))",
			"[olympe-scan] image=api:latest status=ok fixable=1 unfixed=0 ids=CVE-2024-1",
			"🔎 Analyse de sécurité de redis:7 (failles critiques)…",
			"   ⚠️ CVE-2024-2 · zlib 1.3, pas encore de correctif (redis:7 (debian 12))",
			"[olympe-scan] image=redis:7 status=ok fixable=0 unfixed=1 ids=",
			"🔎 Analyse de sécurité de broken:1 (failles critiques)…",
			"[olympe-scan] image=broken:1 status=error",
		].join("\n");
		const { scans } = parseScanLog(log);
		expect(
			scans.map((scan) => [scan.image, scan.findings.map((f) => f.id)]),
		).toEqual([
			["api:latest", ["CVE-2024-1"]],
			["redis:7", ["CVE-2024-2"]],
			["broken:1", []],
		]);
		expect(scans[1]?.findings[0]).toEqual({
			id: "CVE-2024-2",
			pkg: "zlib",
			installed: "1.3",
			fixed: null,
			target: "redis:7 (debian 12)",
		});
	});
});
