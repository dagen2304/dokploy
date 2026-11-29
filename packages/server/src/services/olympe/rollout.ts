import { eq, sql } from "drizzle-orm";
import { quote } from "shell-quote";
import { db } from "../../db";
import { olympeComposeSetting } from "../../db/schema/olympe";
import type {
	ComposeSpecification,
	DefinitionsService,
} from "../../utils/docker/types";

export const ROLLOUT_TIMEOUT_SECONDS = 300;

export const getZeroDowntime = async (composeId: string | undefined) => {
	if (!composeId) return false;
	const row = await db.query.olympeComposeSetting.findFirst({
		where: eq(olympeComposeSetting.composeId, composeId),
	});
	return row?.zeroDowntime ?? false;
};

export const setZeroDowntime = async (composeId: string, enabled: boolean) => {
	await db
		.insert(olympeComposeSetting)
		.values({ composeId, zeroDowntime: enabled })
		.onConflictDoUpdate({
			target: olympeComposeSetting.composeId,
			set: { zeroDowntime: enabled, updatedAt: sql`now()` },
		});
};

const usesNamedVolume = (service: DefinitionsService) =>
	(service.volumes ?? []).some((volume) => {
		if (typeof volume === "string") {
			const source = volume.split(":")[0] ?? "";
			return (
				volume.includes(":") && !/^[./~$]/.test(source) && source.length > 0
			);
		}
		return volume.type === "volume" && !!volume.source;
	});

const hasHealthcheck = (service: DefinitionsService) => {
	const check = service.healthcheck;
	if (!check || check.disable) return false;
	const test = Array.isArray(check.test) ? check.test[0] : check.test;
	return !!test && test !== "NONE";
};

export type RolloutPlan = {
	rolling: string[];
	restarted: { name: string; reason: string }[];
};

// Two copies of a service run side by side during the switch: anything that
// cannot be shared by two containers at once is restarted the usual way.
export const planRollout = (spec: ComposeSpecification): RolloutPlan => {
	const plan: RolloutPlan = { rolling: [], restarted: [] };
	for (const [name, service] of Object.entries(spec.services ?? {})) {
		const reason = !hasHealthcheck(service)
			? "pas de healthcheck"
			: usesNamedVolume(service)
				? "volume de données"
				: service.ports?.length
					? "port publié sur l'hôte"
					: service.container_name
						? "container_name fixe"
						: service.network_mode
							? "network_mode"
							: null;
		if (reason) plan.restarted.push({ name, reason });
		else plan.rolling.push(name);
	}
	return plan;
};

// Swarm can start the new task before stopping the old one; it is only
// unsafe for services whose data volume would then be opened twice.
export const applyStartFirst = (spec: ComposeSpecification) => {
	for (const service of Object.values(spec.services ?? {})) {
		if (usesNamedVolume(service)) continue;
		service.deploy ??= {};
		const current = service.deploy.update_config ?? {};
		if (current.order) continue;
		service.deploy.update_config = {
			...current,
			order: "start-first",
			failure_action: current.failure_action ?? "rollback",
		};
	}
	return spec;
};

const ROLL_FUNCTION = (timeout: number) => `
olympe_roll() {
	svc="$1"
	old="$(olympe_dc ps -q "$svc" 2>/dev/null)"
	if [ -z "$old" ]; then
		echo "▶ $svc : premier démarrage"
		olympe_dc up -d --build --no-deps --remove-orphans $OLYMPE_PULL "$svc" 2>&1 || return 1
		return 0
	fi
	count="$(printf '%s\\n' "$old" | wc -l)"
	echo "🔄 $svc : démarrage de la nouvelle version à côté de l'ancienne"
	olympe_dc rm -f "$svc" >/dev/null 2>&1
	if ! olympe_dc up -d --build --no-deps --no-recreate --remove-orphans $OLYMPE_PULL --scale "$svc=$((count * 2))" "$svc" 2>&1; then
		new="$(olympe_dc ps -aq "$svc" 2>/dev/null | grep -vxF "$old" || true)"
		[ -n "$new" ] && docker rm -f $new >/dev/null 2>&1
		echo "❌ $svc : la nouvelle version n'a pas pu démarrer, l'ancienne reste en service"
		return 1
	fi
	new="$(olympe_dc ps -aq "$svc" 2>/dev/null | grep -vxF "$old" || true)"
	if [ -z "$new" ]; then
		echo "❌ $svc : aucune nouvelle instance n'a démarré, l'ancienne reste en service"
		return 1
	fi
	deadline=$(( $(date +%s) + ${timeout} ))
	while :; do
		state=healthy
		for c in $new; do
			s="$(docker inspect -f '{{if not .State.Running}}arrêtée{{else if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$c" 2>/dev/null || echo missing)"
			case "$s" in
				healthy) ;;
				starting) [ "$state" = healthy ] && state=starting ;;
				*) state="$s"; break ;;
			esac
		done
		[ "$state" = healthy ] && break
		if [ "$state" != starting ] || [ "$(date +%s)" -ge "$deadline" ]; then
			[ "$state" = starting ] && state="toujours en démarrage après ${timeout} s"
			echo "❌ $svc : la nouvelle version n'est pas saine ($state), l'ancienne reste en service"
			for c in $new; do docker logs --tail 30 "$c" 2>&1 | sed 's/^/   │ /'; done
			docker rm -f $new >/dev/null 2>&1
			return 1
		fi
		sleep 2
	done
	docker stop $old >/dev/null 2>&1
	docker rm $old >/dev/null 2>&1
	echo "✅ $svc : nouvelle version en service, sans coupure"
}
`;

export const rolloutScript = ({
	dockerCompose,
	pull,
	plan,
	timeout = ROLLOUT_TIMEOUT_SECONDS,
}: {
	dockerCompose: string;
	pull: boolean;
	plan: RolloutPlan;
	timeout?: number;
}) => {
	const lines = [
		`olympe_dc() { ${dockerCompose} "$@"; }`,
		`OLYMPE_PULL="${pull ? "--pull always" : ""}"`,
		ROLL_FUNCTION(timeout),
		`echo "Déploiement sans coupure :"`,
		...plan.rolling.map(
			(name) => `echo ${quote([`  • ${name} : bascule sans coupure`])}`,
		),
		...plan.restarted.map(
			(service) =>
				`echo ${quote([`  • ${service.name} : redémarrage normal (${service.reason})`])}`,
		),
	];
	if (plan.restarted.length > 0) {
		lines.push(
			`olympe_dc up -d --build --no-deps --remove-orphans $OLYMPE_PULL ${quote(plan.restarted.map((service) => service.name))} 2>&1 || { echo "Error: ❌ Docker command failed"; exit 1; }`,
		);
	}
	lines.push("olympe_failed=");
	for (const name of plan.rolling) {
		lines.push(`olympe_roll ${quote([name])} || olympe_failed=1`);
	}
	lines.push(
		`[ -z "$olympe_failed" ] || { echo "Error: ❌ Au moins un service n'a pas pu basculer"; exit 1; }`,
	);
	return lines.join("\n");
};
