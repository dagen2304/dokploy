import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
	mode: "block",
	client: true,
	exceptions: [] as { id: string }[],
}));

vi.mock("@dokploy/server/db", () => ({
	db: {
		query: {
			olympeSetting: { findFirst: async () => ({ value: state.mode }) },
		},
		select: () => ({
			from: () => ({ where: async () => state.exceptions }),
		}),
	},
}));

vi.mock("@dokploy/server/services/olympe/tenancy", () => ({
	isMultiTenant: () => true,
	isClientOrganization: () => state.client,
	organizationIdOfService: async () => "org-client",
}));

const { applicationScanCommand, composeScanCommand } = await import(
	"@dokploy/server/services/olympe/scan"
);

const application = {
	applicationId: "app1",
	appName: "shop-web",
	sourceType: "github",
	dockerImage: null,
};

// A fake `docker` that records its calls and returns a fixable critical
// vulnerability for every scanned image.
const fakeDocker = () => {
	const bin = mkdtempSync(join(tmpdir(), "olympe-scan-cmd-"));
	const calls = join(bin, "calls");
	writeFileSync(
		join(bin, "docker"),
		`#!/bin/sh
echo "$*" >> ${JSON.stringify(calls)}
case "$*" in
	*"config --images"*) printf 'shop-api:latest\\nredis:7\\n' ;;
	*" image --quiet"*) for last; do :; done; echo "FIX|CVE-2024-0001|openssl|3.0.1|3.0.13|$last" ;;
esac
`,
	);
	chmodSync(join(bin, "docker"), 0o755);
	return { bin, calls };
};

const run = (script: string, bin: string) => {
	try {
		return {
			code: 0,
			stdout: execFileSync(
				"/usr/bin/dash",
				["-c", `set -e\n${script}\necho SUITE`],
				{
					env: { ...process.env, PATH: `${bin}:/usr/bin:/bin` },
					encoding: "utf8",
				},
			),
		};
	} catch (error) {
		const failure = error as { status: number; stdout: string };
		return { code: failure.status, stdout: failure.stdout };
	}
};

beforeEach(() => {
	state.mode = "block";
	state.client = true;
	state.exceptions = [];
});

describe("application scan command", () => {
	it("scans the built image and blocks it", async () => {
		const { bin } = fakeDocker();
		const { code, stdout } = run(
			await applicationScanCommand(application),
			bin,
		);
		expect(code).toBe(1);
		expect(stdout).toContain("Analyse de sécurité de shop-web:latest");
	});

	it("scans the pulled image for Docker sources", async () => {
		const script = await applicationScanCommand({
			...application,
			sourceType: "docker",
			dockerImage: "nginx:1.25",
		});
		const { bin } = fakeDocker();
		expect(run(script, bin).stdout).toContain(
			"Analyse de sécurité de nginx:1.25",
		);
	});

	it("skips the operator's own services and the off mode", async () => {
		state.client = false;
		expect(await applicationScanCommand(application)).toBe("");
		state.client = true;
		state.mode = "off";
		expect(await applicationScanCommand(application)).toBe("");
	});

	it("passes the active exceptions to Trivy", async () => {
		state.exceptions = [{ id: "CVE-2024-0001" }];
		expect(await applicationScanCommand(application)).toContain(
			"CVE-2024-0001\nOLYMPE_SCAN_IGNORE",
		);
	});
});

describe("compose scan command", () => {
	const target = {
		composeId: "cmp1",
		appName: "shop",
		composeType: "docker-compose",
		pullImages: false,
	};

	it("builds, pulls missing images and scans each one before up", async () => {
		const { bin, calls } = fakeDocker();
		const script = await composeScanCommand(
			target,
			"docker compose -p shop -f docker-compose.yml",
			"",
		);
		const { code, stdout } = run(script, bin);
		expect(code).toBe(1);
		expect(stdout).toContain("Analyse de sécurité de shop-api:latest");
		expect(stdout).toContain("Analyse de sécurité de redis:7");
		expect(stdout).toContain("Déploiement bloqué : 2 faille(s)");
		const log = execFileSync("cat", [calls], { encoding: "utf8" });
		expect(log).toContain("compose -p shop -f docker-compose.yml build");
		expect(log).toContain("image inspect redis:7");
	});

	it("lets the deployment continue in warn mode", async () => {
		state.mode = "warn";
		const { bin } = fakeDocker();
		const { code, stdout } = run(
			await composeScanCommand(target, "docker compose -p shop", ""),
			bin,
		);
		expect(code).toBe(0);
		expect(stdout).toContain("SUITE");
	});

	it("does not build stacks", async () => {
		const script = await composeScanCommand(
			{ ...target, composeType: "stack" },
			"docker compose -p shop",
			"",
		);
		expect(script).not.toContain("docker compose -p shop build");
	});
});
