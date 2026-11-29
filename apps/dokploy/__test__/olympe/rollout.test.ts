import { execFileSync } from "node:child_process";
import {
	applyStartFirst,
	planRollout,
	rolloutScript,
} from "@dokploy/server/services/olympe/rollout";
import type { ComposeSpecification } from "@dokploy/server/utils/docker/types";
import { describe, expect, it, vi } from "vitest";

const healthcheck = { test: ["CMD", "true"] };

describe("planRollout", () => {
	it("switches stateless services with a healthcheck and restarts the rest", () => {
		const plan = planRollout({
			services: {
				api: { build: ".", healthcheck, volumes: ["./files:/app/files"] },
				web: { image: "web", healthcheck },
				worker: { image: "worker" },
				mongo: {
					image: "mongo",
					healthcheck,
					volumes: ["mongo_data:/data/db"],
				},
				minio: {
					image: "minio",
					healthcheck,
					volumes: [{ type: "volume", source: "minio", target: "/data" }],
				},
				proxy: { image: "nginx", healthcheck, ports: ["8080:80"] },
				named: { image: "x", healthcheck, container_name: "fixed" },
				off: { image: "x", healthcheck: { test: ["NONE"] } },
				disabled: { image: "x", healthcheck: { disable: true } },
			},
		});
		expect(plan.rolling).toEqual(["api", "web"]);
		expect(plan.restarted).toEqual([
			{ name: "worker", reason: "pas de healthcheck" },
			{ name: "mongo", reason: "volume de données" },
			{ name: "minio", reason: "volume de données" },
			{ name: "proxy", reason: "port publié sur l'hôte" },
			{ name: "named", reason: "container_name fixe" },
			{ name: "off", reason: "pas de healthcheck" },
			{ name: "disabled", reason: "pas de healthcheck" },
		]);
	});
});

describe("applyStartFirst", () => {
	it("starts new tasks first, except for data services and explicit choices", () => {
		const spec = applyStartFirst({
			services: {
				api: { image: "api" },
				db: { image: "postgres", volumes: ["pg:/var/lib/postgresql/data"] },
				custom: {
					image: "x",
					deploy: { update_config: { order: "stop-first" } },
				},
				tuned: {
					image: "x",
					deploy: {
						update_config: { parallelism: 2, failure_action: "pause" },
					},
				},
			},
		} as ComposeSpecification);
		expect(spec.services?.api?.deploy?.update_config).toEqual({
			order: "start-first",
			failure_action: "rollback",
		});
		expect(spec.services?.db?.deploy).toBeUndefined();
		expect(spec.services?.custom?.deploy?.update_config).toEqual({
			order: "stop-first",
		});
		expect(spec.services?.tuned?.deploy?.update_config).toEqual({
			parallelism: 2,
			failure_action: "pause",
			order: "start-first",
		});
	});
});

describe("rolloutScript", () => {
	const script = rolloutScript({
		dockerCompose: "docker compose -p demo -f docker-compose.yml",
		pull: true,
		plan: {
			rolling: ["api"],
			restarted: [{ name: "mongo", reason: "volume de données" }],
		},
	});

	it("is valid shell", () => {
		expect(() => execFileSync("bash", ["-n", "-c", script])).not.toThrow();
	});

	it("restarts data services first, then switches the others", () => {
		const restart = script.indexOf(
			"olympe_dc up -d --build --no-deps --remove-orphans $OLYMPE_PULL mongo",
		);
		const roll = script.indexOf("olympe_roll api || olympe_failed=1");
		expect(restart).toBeGreaterThan(0);
		expect(roll).toBeGreaterThan(restart);
		expect(script).toContain('OLYMPE_PULL="--pull always"');
	});

	it("keeps the old version when the new one is not healthy", () => {
		const rollback = script.slice(script.indexOf("n'est pas saine"));
		expect(rollback.indexOf("docker rm -f $new")).toBeLessThan(
			rollback.indexOf("docker stop $old"),
		);
	});

	it("quotes service names", () => {
		const odd = rolloutScript({
			dockerCompose: "docker compose",
			pull: false,
			plan: { rolling: ["a;b"], restarted: [] },
		});
		expect(odd).not.toContain("olympe_roll a;b");
		expect(() => execFileSync("bash", ["-n", "-c", odd])).not.toThrow();
	});
});

describe("getBuildComposeCommand with zero downtime", () => {
	it("uses the rollout for docker compose and start-first for stacks", async () => {
		vi.resetModules();
		const spec = (): ComposeSpecification => ({
			services: {
				api: { image: "api", healthcheck },
				db: { image: "mongo", volumes: ["data:/data/db"] },
			},
		});
		const written: ComposeSpecification[] = [];
		vi.doMock("@dokploy/server/utils/docker/domain", () => ({
			writeDomainsToCompose: vi.fn(
				async (
					_c: unknown,
					_d: unknown,
					onSpec?: (s: ComposeSpecification) => void,
				) => {
					const s = spec();
					onSpec?.(s);
					written.push(s);
					return "";
				},
			),
		}));
		vi.doMock("@dokploy/server/services/olympe/rollout", async (original) => ({
			...(await original<object>()),
			getZeroDowntime: vi.fn(async () => true),
		}));
		const { getBuildComposeCommand } = await import(
			"@dokploy/server/utils/builders/compose"
		);
		const base = {
			composeId: "c1",
			appName: "demo",
			sourceType: "raw",
			command: "",
			composePath: "docker-compose.yml",
			isolatedDeployment: false,
			randomize: false,
			suffix: "",
			serverId: null,
			env: "",
			mounts: [],
			domains: [],
			environment: { project: { env: "" }, env: "" },
		};
		const compose = await getBuildComposeCommand({
			...base,
			composeType: "docker-compose",
		} as never);
		expect(compose).toContain("olympe_roll api");
		expect(compose).toContain("redémarrage normal (pas de healthcheck)");
		expect(compose).not.toContain("up -d --build --remove-orphans 2>&1");

		const stack = await getBuildComposeCommand({
			...base,
			composeType: "stack",
		} as never);
		expect(stack).toContain("stack deploy");
		expect(written[1]?.services?.api?.deploy?.update_config?.order).toBe(
			"start-first",
		);

		const custom = await getBuildComposeCommand({
			...base,
			composeType: "docker-compose",
			command: "compose up -d",
		} as never);
		expect(custom).not.toContain("olympe_roll");
		vi.doUnmock("@dokploy/server/utils/docker/domain");
		vi.doUnmock("@dokploy/server/services/olympe/rollout");
	});
});
