import { Clock, Loader2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/utils/api";

interface Props {
	id: string;
	type: "application" | "compose";
}

// A deployment only gets a row in the list once its build starts: until
// then, without this, clicking Deploy looks like it did nothing.
export const QueuedDeployments = ({ id, type }: Props) => {
	const utils = api.useUtils();
	const { data } = api.deployment.queueList.useQuery(undefined, {
		refetchInterval: 3000,
	});
	const cancel = api.deployment.cancelQueuedJob.useMutation({
		onSuccess: () => {
			toast.success("Déploiement retiré de la file");
			void utils.deployment.queueList.invalidate();
		},
		onError: (error) => toast.error(error.message),
	});

	const mine = (data ?? []).filter((row) => {
		const job = (row.data ?? {}) as {
			applicationId?: string;
			composeId?: string;
			applicationType?: string;
		};
		if (row.state !== "waiting") return false;
		return type === "compose"
			? job.composeId === id
			: job.applicationId === id && job.applicationType === "application";
	});
	if (mine.length === 0) return null;

	return (
		<div className="flex flex-col gap-2" data-no-translate>
			{mine.map((row) => {
				const placement = row.placement;
				const commit = row.commit;
				return (
					<div
						key={String(row.id)}
						className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed p-4"
					>
						<div className="flex items-center gap-3">
							<Clock className="size-4 text-muted-foreground" />
							<div className="flex flex-col">
								<span className="font-medium">
									En attente
									{placement?.position ? ` · n°${placement.position}` : ""}
									{placement?.serverName ? ` sur ${placement.serverName}` : ""}
								</span>
								<span className="text-sm text-muted-foreground">
									{commit?.message ?? "Déploiement"}
									{commit?.hash ? ` · ${commit.hash}` : ""}
									{placement?.waitingAhead
										? ` · ${placement.waitingAhead} déploiement${placement.waitingAhead > 1 ? "s" : ""} avant`
										: " · démarre dès qu'une place se libère"}
								</span>
							</div>
						</div>
						<div className="flex items-center gap-2">
							<Loader2 className="size-4 animate-spin text-muted-foreground" />
							<Button
								variant="ghost"
								size="sm"
								className="text-destructive hover:text-destructive"
								disabled={cancel.isPending}
								onClick={() => cancel.mutate({ jobId: String(row.id) })}
							>
								<XCircle className="size-4 mr-1" />
								Annuler
							</Button>
						</div>
					</div>
				);
			})}
		</div>
	);
};
