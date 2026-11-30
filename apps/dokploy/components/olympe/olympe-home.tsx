import { formatDistanceToNow } from "date-fns";
import { fr } from "date-fns/locale";
import {
	AlertTriangle,
	ArrowRight,
	CheckCircle2,
	Cpu,
	Rocket,
} from "lucide-react";
import Link from "next/link";
import { type ReactNode, useMemo } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { api } from "@/utils/api";
import { daysUntil, formatDay, STATUS_LABELS } from "./format";
import { UsageGauges } from "./usage-gauges";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

const DEPLOYMENT_STATUS: Record<string, { label: string; className: string }> =
	{
		done: {
			label: "Réussi",
			className:
				"bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
		},
		error: {
			label: "Échoué",
			className:
				"bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300",
		},
		running: {
			label: "En cours",
			className:
				"bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-300",
		},
		idle: { label: "En attente", className: "text-muted-foreground" },
		cancelled: { label: "Annulé", className: "text-muted-foreground" },
	};

const StatusPill = ({ status }: { status?: string | null }) => {
	const state = DEPLOYMENT_STATUS[status ?? "idle"] ?? DEPLOYMENT_STATUS.idle;
	return (
		<Badge
			variant="outline"
			className={cn("shrink-0 border-transparent text-xs", state?.className)}
		>
			{state?.label}
		</Badge>
	);
};

const Stat = ({
	label,
	value,
	detail,
	href,
}: {
	label: string;
	value: ReactNode;
	detail: ReactNode;
	href?: string;
}) => {
	const body = (
		<div
			className={cn(
				"flex h-full min-h-32 flex-col justify-between gap-3 rounded-xl border bg-card p-5",
				href && "transition-colors hover:bg-muted/50",
			)}
		>
			<span className="text-sm font-medium text-muted-foreground">{label}</span>
			<div className="flex flex-col gap-1">
				<span className="text-3xl font-bold tracking-tight">{value}</span>
				<span className="text-sm text-muted-foreground">{detail}</span>
			</div>
		</div>
	);
	return href ? (
		<Link href={href} className="block h-full">
			{body}
		</Link>
	) : (
		body
	);
};

const Panel = ({
	title,
	icon,
	action,
	children,
}: {
	title: string;
	icon: ReactNode;
	action?: ReactNode;
	children: ReactNode;
}) => (
	<section className="flex flex-col rounded-xl border bg-card">
		<div className="flex items-center justify-between gap-2 border-b px-5 py-4">
			<h2 className="flex items-center gap-2 text-sm font-semibold">
				{icon}
				{title}
			</h2>
			{action}
		</div>
		{children}
	</section>
);

type DeploymentRow = {
	deploymentId: string;
	createdAt: string;
	status?: string | null;
	application?: {
		name: string;
		applicationId: string;
		environment?: {
			name: string;
			environmentId: string;
			project?: { name: string; projectId: string } | null;
		} | null;
	} | null;
	compose?: {
		name: string;
		composeId: string;
		environment?: {
			name: string;
			environmentId: string;
			project?: { name: string; projectId: string } | null;
		} | null;
	} | null;
};

const describeDeployment = (deployment: DeploymentRow) => {
	const service = deployment.application ?? deployment.compose;
	const environment = service?.environment;
	const project = environment?.project;
	if (!service || !environment || !project) return null;
	const type = deployment.application ? "application" : "compose";
	const id = deployment.application
		? deployment.application.applicationId
		: deployment.compose?.composeId;
	return {
		name: service.name,
		place: `${project.name} · ${environment.name}`,
		href: `/dashboard/project/${project.projectId}/environment/${environment.environmentId}/services/${type}/${id}?tab=deployments`,
	};
};

type ServiceRow = Record<string, unknown> & { name: string };

const SERVICE_KINDS = [
	["applications", "application", "applicationId", "applicationStatus"],
	["compose", "compose", "composeId", "composeStatus"],
	["postgres", "postgres", "postgresId", "applicationStatus"],
	["mysql", "mysql", "mysqlId", "applicationStatus"],
	["mariadb", "mariadb", "mariadbId", "applicationStatus"],
	["mongo", "mongo", "mongoId", "applicationStatus"],
	["redis", "redis", "redisId", "applicationStatus"],
	["libsql", "libsql", "libsqlId", "applicationStatus"],
] as const;

const failingServices = (environment: object) => {
	const found: { id: string; name: string; type: string }[] = [];
	for (const [list, type, idKey, statusKey] of SERVICE_KINDS) {
		const services = (environment as Record<string, ServiceRow[] | undefined>)[
			list
		];
		for (const service of services ?? []) {
			if (service[statusKey] !== "error") continue;
			found.push({ id: String(service[idKey]), name: service.name, type });
		}
	}
	return found;
};

export const OlympeHome = () => {
	const { data: auth } = api.user.get.useQuery();
	const { data: stats } = api.project.homeStats.useQuery();
	const { data: projects } = api.project.all.useQuery();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data: olympe } = api.olympe.me.useQuery();
	const canReadDeployments = !!permissions?.deployment.read;
	const { data: deployments } = api.deployment.allCentralized.useQuery(
		undefined,
		{ enabled: canReadDeployments, refetchInterval: 15_000 },
	);
	const isOperator = !!olympe?.isOperator && olympe.multiTenant;
	const { data: monitoring } = api.olympe.operator.monitoring.useQuery(
		undefined,
		{ enabled: isOperator },
	);

	const firstName = auth?.user?.firstName?.trim();
	const tenant = olympe?.tenant;

	const week = useMemo(() => {
		const since = Date.now() - WEEK_MS;
		const recent = (deployments ?? []).filter(
			(deployment) => new Date(deployment.createdAt).getTime() >= since,
		);
		return {
			total: recent.length,
			failed: recent.filter((deployment) => deployment.status === "error")
				.length,
		};
	}, [deployments]);

	const latest = useMemo(
		() =>
			[...((deployments ?? []) as DeploymentRow[])]
				.sort(
					(a, b) =>
						new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
				)
				.map((deployment) => ({
					deployment,
					info: describeDeployment(deployment),
				}))
				.filter((row) => row.info)
				.slice(0, 8),
		[deployments],
	);

	const failing = useMemo(() => {
		const rows: { key: string; name: string; place: string; href: string }[] =
			[];
		for (const project of projects ?? []) {
			for (const environment of project.environments ?? []) {
				for (const service of failingServices(environment)) {
					rows.push({
						key: service.id,
						name: service.name,
						place: `${project.name} · ${environment.name}`,
						href: `/dashboard/project/${project.projectId}/environment/${environment.environmentId}/services/${service.type}/${service.id}`,
					});
				}
			}
		}
		return rows;
	}, [projects]);

	const status = stats?.status ?? { running: 0, error: 0, idle: 0 };

	return (
		<div className="w-full">
			<Card className="min-h-[85vh] rounded-xl bg-sidebar p-2.5">
				<div className="flex h-full flex-col gap-6 rounded-xl bg-background p-6 shadow-md">
					<div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
						<div className="flex flex-col gap-1">
							<h1 className="text-3xl font-bold tracking-tight">
								{firstName ? `Bonjour, ${firstName}` : "Bonjour"}
							</h1>
							<p className="text-muted-foreground">
								{failing.length > 0
									? `${failing.length} service${failing.length > 1 ? "s demandent" : " demande"} votre attention.`
									: status.running > 0
										? "Tous vos services déployés fonctionnent."
										: "Aucun service déployé pour l'instant."}
							</p>
						</div>
						<Button asChild className="w-fit">
							<Link href="/dashboard/projects">
								Voir les projets
								<ArrowRight className="size-4" />
							</Link>
						</Button>
					</div>

					<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
						<Stat
							label="Services"
							value={stats?.services ?? 0}
							detail={`${status.running} déployé${status.running > 1 ? "s" : ""} · ${status.error} en échec · ${status.idle} autre${status.idle > 1 ? "s" : ""}`}
						/>
						<Stat
							label="Projets"
							value={stats?.projects ?? 0}
							detail={`${stats?.environments ?? 0} environnement${(stats?.environments ?? 0) > 1 ? "s" : ""}`}
							href="/dashboard/projects"
						/>
						<Stat
							label="Déploiements sur 7 jours"
							value={canReadDeployments ? week.total : "—"}
							detail={
								canReadDeployments
									? `${week.total - week.failed} réussi${week.total - week.failed > 1 ? "s" : ""} ou en cours · ${week.failed} échoué${week.failed > 1 ? "s" : ""}`
									: "Accès non autorisé"
							}
							href={
								canReadDeployments
									? "/dashboard/overview?tab=deployments"
									: undefined
							}
						/>
						{tenant ? (
							<Stat
								label={`Forfait ${tenant.plan.name}`}
								value={
									tenant.currentPeriodEnd
										? `${Math.max(0, daysUntil(tenant.currentPeriodEnd))} j`
										: STATUS_LABELS[tenant.status]
								}
								detail={
									tenant.currentPeriodEnd
										? `${STATUS_LABELS[tenant.status] ?? tenant.status} jusqu'au ${formatDay(tenant.currentPeriodEnd)}`
										: "Voir la facturation"
								}
								href="/dashboard/billing"
							/>
						) : (
							<Stat
								label="Bases de données"
								value={stats?.databases ?? 0}
								detail={`${stats?.applications ?? 0} application${(stats?.applications ?? 0) > 1 ? "s" : ""} · ${stats?.compose ?? 0} Compose`}
							/>
						)}
					</div>

					<div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
						<div className="xl:col-span-2">
							<Panel
								title="Derniers déploiements"
								icon={<Rocket className="size-4 text-muted-foreground" />}
								action={
									canReadDeployments && (
										<Link
											href="/dashboard/overview?tab=deployments"
											className="text-sm text-primary underline-offset-4 hover:underline"
										>
											Tout voir
										</Link>
									)
								}
							>
								{latest.length === 0 ? (
									<div className="flex min-h-48 flex-col items-center justify-center gap-2 p-10 text-center text-sm text-muted-foreground">
										<Rocket className="size-7 opacity-50" />
										{canReadDeployments
											? "Aucun déploiement pour l'instant."
											: "Vous n'avez pas accès aux déploiements."}
									</div>
								) : (
									<ul className="divide-y">
										{latest.map(({ deployment, info }) =>
											info ? (
												<li key={deployment.deploymentId}>
													<Link
														href={info.href}
														className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-muted/50"
													>
														<div className="flex min-w-0 flex-1 flex-col">
															<span className="truncate text-sm font-medium">
																{info.name}
															</span>
															<span className="truncate text-xs text-muted-foreground">
																{info.place}
															</span>
														</div>
														<StatusPill status={deployment.status} />
														<span className="hidden w-32 text-right text-xs text-muted-foreground sm:inline">
															{formatDistanceToNow(
																new Date(deployment.createdAt),
																{
																	addSuffix: true,
																	locale: fr,
																},
															)}
														</span>
													</Link>
												</li>
											) : null,
										)}
									</ul>
								)}
							</Panel>
						</div>

						<div className="flex flex-col gap-6">
							<Panel
								title="À surveiller"
								icon={
									failing.length > 0 ? (
										<AlertTriangle className="size-4 text-destructive" />
									) : (
										<CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
									)
								}
							>
								{failing.length === 0 ? (
									<p className="px-5 py-4 text-sm text-muted-foreground">
										Aucun service en échec.
									</p>
								) : (
									<ul className="divide-y">
										{failing.slice(0, 6).map((service) => (
											<li key={service.key}>
												<Link
													href={service.href}
													className="flex flex-col px-5 py-3 transition-colors hover:bg-muted/50"
												>
													<span className="text-sm font-medium">
														{service.name}
													</span>
													<span className="text-xs text-muted-foreground">
														{service.place} · en échec
													</span>
												</Link>
											</li>
										))}
									</ul>
								)}
							</Panel>

							{tenant && olympe?.usage && (
								<Panel
									title="Ressources"
									icon={<Cpu className="size-4 text-muted-foreground" />}
									action={
										<Link
											href="/dashboard/billing"
											className="text-sm text-primary underline-offset-4 hover:underline"
										>
											Forfaits
										</Link>
									}
								>
									<div className="p-5">
										<UsageGauges
											plan={tenant.plan}
											usage={olympe.usage}
											compact
										/>
									</div>
								</Panel>
							)}

							{isOperator && (
								<Panel
									title="Serveurs"
									icon={<Cpu className="size-4 text-muted-foreground" />}
									action={
										<Link
											href="/dashboard/olympe"
											className="text-sm text-primary underline-offset-4 hover:underline"
										>
											Supervision
										</Link>
									}
								>
									{monitoring?.hosts.length ? (
										<ul className="divide-y">
											{monitoring.hosts.map((host) => (
												<li
													key={host.host ?? "main"}
													className="flex items-center justify-between gap-3 px-5 py-3 text-sm"
												>
													<span className="font-medium">{host.name}</span>
													{"error" in host ? (
														<span className="text-destructive">
															Injoignable
														</span>
													) : (
														<span className="text-muted-foreground tabular-nums">
															Disque {host.diskPercent} % · Mémoire{" "}
															{host.ramPercent} %
														</span>
													)}
												</li>
											))}
										</ul>
									) : (
										<p className="px-5 py-4 text-sm text-muted-foreground">
											Pas encore de mesure : la première arrive dans les 5
											minutes qui suivent le démarrage du panel.
										</p>
									)}
								</Panel>
							)}
						</div>
					</div>
				</div>
			</Card>
		</div>
	);
};
