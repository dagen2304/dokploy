"use client";
import type { inferRouterOutputs } from "@trpc/server";
import {
	ArrowRight,
	GitCommitHorizontal,
	ListTodo,
	Loader2,
	Server,
	Square,
	XCircle,
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";
import type { AppRouter } from "@/server/api/root";
import { api } from "@/utils/api";

type QueueRow =
	inferRouterOutputs<AppRouter>["deployment"]["queueList"][number];

type JobData = {
	applicationType?: string;
	applicationId?: string;
	composeId?: string;
	previewDeploymentId?: string;
	titleLog?: string;
};

const TYPE_LABELS: Record<string, string> = {
	application: "Application",
	compose: "Compose",
	"application-preview": "Preview",
};

function formatTime(ts?: number): string {
	if (ts == null) return "—";
	return new Date(ts).toLocaleTimeString([], {
		hour: "2-digit",
		minute: "2-digit",
	});
}

function since(ts?: number): string {
	if (ts == null) return "";
	const minutes = Math.floor((Date.now() - ts) / 60_000);
	if (minutes < 1) return "à l'instant";
	if (minutes < 60) return `depuis ${minutes} min`;
	return `depuis ${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

const placementOf = (row: QueueRow) => row.placement;
const commitInfo = (row: QueueRow) => row.commit;

function StateCell({ row }: { row: QueueRow }) {
	const placement = placementOf(row);
	if (row.state === "active") {
		return (
			<div className="flex flex-col gap-1">
				<Badge variant="yellow" className="w-fit">
					En cours
				</Badge>
				<span className="text-xs text-muted-foreground">
					{since(row.processedOn)}
				</span>
			</div>
		);
	}
	return (
		<div className="flex flex-col gap-1">
			<Badge variant="secondary" className="w-fit">
				{placement?.position
					? `En attente · n°${placement.position}`
					: "En attente"}
			</Badge>
			{placement?.waitingAhead ? (
				<span className="text-xs text-muted-foreground">
					{placement.waitingAhead} déploiement
					{placement.waitingAhead > 1 ? "s" : ""} avant
				</span>
			) : null}
		</div>
	);
}

function QueueStatus() {
	const { data: status } = api.deployment.queueStatus.useQuery(undefined, {
		refetchInterval: 3000,
	});
	if (!status?.length) return null;
	return (
		<div className="flex flex-wrap gap-2">
			{status.map((item) => {
				const busy = item.running >= item.slots;
				return (
					<div
						key={item.serverName}
						className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm"
					>
						<Server className="size-4 text-muted-foreground" />
						<span className="font-medium">{item.serverName}</span>
						<Badge variant={busy ? "yellow" : "green"}>
							{busy ? "Occupé" : "Disponible"}
						</Badge>
						<span className="text-muted-foreground">
							{item.running}/{item.slots} build{item.slots > 1 ? "s" : ""} en
							cours · {item.waiting} en attente
						</span>
					</div>
				);
			})}
		</div>
	);
}

export function ShowQueueTable(props: { embedded?: boolean }) {
	const { embedded: _embedded = false } = props;
	const { data: queueList, isLoading } = api.deployment.queueList.useQuery(
		undefined,
		{ refetchInterval: 3000 },
	);
	const utils = api.useUtils();
	const refresh = () => {
		void utils.deployment.queueList.invalidate();
		void utils.deployment.queueStatus.invalidate();
	};

	const cancelQueued = api.deployment.cancelQueuedJob.useMutation({
		onSuccess: () => {
			toast.success("Déploiement retiré de la file");
			refresh();
		},
		onError: (error) => toast.error(error.message),
	});
	const stopApplication = api.application.killBuild.useMutation({
		onSuccess: () => {
			toast.success("Arrêt du build demandé");
			refresh();
		},
		onError: (error) => toast.error(error.message),
	});
	const stopCompose = api.compose.killBuild.useMutation({
		onSuccess: () => {
			toast.success("Arrêt du build demandé");
			refresh();
		},
		onError: (error) => toast.error(error.message),
	});
	const isStopping = stopApplication.isPending || stopCompose.isPending;

	return (
		<div className="flex flex-col gap-4 px-0" data-no-translate>
			<QueueStatus />
			{isLoading ? (
				<div className="flex gap-4 w-full items-center justify-center min-h-[30vh] text-muted-foreground">
					<Loader2 className="size-4 animate-spin" />
					<span>Chargement de la file…</span>
				</div>
			) : (
				<div className="rounded-md border overflow-x-auto">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Service</TableHead>
								<TableHead>Déploiement</TableHead>
								<TableHead>Serveur</TableHead>
								<TableHead>État</TableHead>
								<TableHead>Ajouté</TableHead>
								<TableHead className="w-[180px]">Actions</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{queueList?.length ? (
								queueList.map((row) => {
									const data = (row.data ?? {}) as JobData;
									const path = row.servicePath;
									const commit = commitInfo(row);
									const placement = placementOf(row);
									return (
										<TableRow key={String(row.id)}>
											<TableCell>
												<div className="font-medium">
													{path?.name ??
														TYPE_LABELS[data.applicationType ?? ""]}
												</div>
												<div className="text-xs text-muted-foreground">
													{[
														path?.projectName,
														TYPE_LABELS[data.applicationType ?? ""],
													]
														.filter(Boolean)
														.join(" · ")}
												</div>
											</TableCell>
											<TableCell className="max-w-[280px]">
												<div className="truncate">
													{commit?.message ?? data.titleLog ?? "Déploiement"}
												</div>
												{commit?.hash && (
													<div className="flex items-center gap-1 font-mono text-xs text-muted-foreground">
														<GitCommitHorizontal className="size-3" />
														{commit.hash}
													</div>
												)}
											</TableCell>
											<TableCell className="text-sm">
												{placement?.serverName ?? "—"}
											</TableCell>
											<TableCell>
												<StateCell row={row} />
											</TableCell>
											<TableCell className="text-muted-foreground text-xs">
												{formatTime(row.timestamp)}
											</TableCell>
											<TableCell>
												<div className="flex items-center gap-1">
													{path?.href && (
														<Button variant="ghost" size="sm" asChild>
															<Link href={path.href}>
																<ArrowRight className="size-4 mr-1" />
																Service
															</Link>
														</Button>
													)}
													{row.state === "waiting" && (
														<Button
															variant="ghost"
															size="sm"
															className="text-destructive hover:text-destructive"
															disabled={cancelQueued.isPending}
															onClick={() =>
																cancelQueued.mutate({ jobId: String(row.id) })
															}
														>
															<XCircle className="size-4 mr-1" />
															Annuler
														</Button>
													)}
													{row.state === "active" &&
														data.applicationType !== "application-preview" && (
															<Button
																variant="ghost"
																size="sm"
																className="text-destructive hover:text-destructive"
																disabled={isStopping}
																onClick={() => {
																	if (data.composeId) {
																		stopCompose.mutate({
																			composeId: data.composeId,
																		});
																	} else if (data.applicationId) {
																		stopApplication.mutate({
																			applicationId: data.applicationId,
																		});
																	}
																}}
															>
																<Square className="size-4 mr-1" />
																Arrêter
															</Button>
														)}
												</div>
											</TableCell>
										</TableRow>
									);
								})
							) : (
								<TableRow>
									<TableCell colSpan={6} className="text-center py-12">
										<div className="flex flex-col items-center justify-center gap-2 text-muted-foreground min-h-[30vh]">
											<ListTodo className="size-8" />
											<p className="font-medium">La file est vide</p>
											<p className="text-sm">
												Les déploiements apparaissent ici dès que vous les
												lancez.
											</p>
										</div>
									</TableCell>
								</TableRow>
							)}
						</TableBody>
					</Table>
				</div>
			)}
		</div>
	);
}
