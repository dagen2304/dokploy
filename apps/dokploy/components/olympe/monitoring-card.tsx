import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { api } from "@/utils/api";

const level = (value: number, threshold: number): "red" | "yellow" | "green" =>
	value >= threshold ? "red" : value >= threshold - 10 ? "yellow" : "green";

export const MonitoringCard = () => {
	const utils = api.useUtils();
	const { data } = api.olympe.operator.monitoring.useQuery(undefined, {
		refetchInterval: 60_000,
	});
	const measure = api.olympe.operator.measureServers.useMutation({
		onSuccess: () => utils.olympe.operator.monitoring.invalidate(),
		onError: (error) => toast.error(error.message),
	});
	const test = api.olympe.operator.testAlert.useMutation({
		onSuccess: (result) =>
			toast.message("Alerte de test", {
				description: `E-mail : ${result.email} · Telegram : ${result.telegram}`,
			}),
		onError: (error) => toast.error(error.message),
	});

	return (
		<Card>
			<CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
				<div className="flex flex-col gap-1.5">
					<CardTitle>Supervision</CardTitle>
					<CardDescription>
						Mesure toutes les 5 minutes. Alerte au-delà de{" "}
						{data?.thresholds.diskPercent ?? 80} % de disque,{" "}
						{data?.thresholds.ramPercent ?? 85} % de mémoire (deux mesures de
						suite), ou si un déploiement attend plus de{" "}
						{data?.thresholds.queueMinutes ?? 5} min.
					</CardDescription>
				</div>
				<div className="flex gap-2">
					<Button
						variant="outline"
						size="sm"
						isLoading={measure.isPending}
						onClick={() => measure.mutate()}
					>
						Mesurer maintenant
					</Button>
					<Button
						variant="outline"
						size="sm"
						isLoading={test.isPending}
						onClick={() => test.mutate()}
					>
						Envoyer une alerte de test
					</Button>
				</div>
			</CardHeader>
			<CardContent className="flex flex-col gap-4">
				<div className="flex flex-wrap gap-2 text-sm">
					<Badge variant={data?.channels.email ? "green" : "outline"}>
						E-mail {data?.channels.email ? "actif" : "non configuré"}
					</Badge>
					{data?.channels.email && (
						<span className="text-muted-foreground">
							vers {data.channels.emailTo}
						</span>
					)}
					<Badge variant={data?.channels.telegram ? "green" : "outline"}>
						Telegram {data?.channels.telegram ? "actif" : "non configuré"}
					</Badge>
				</div>
				{data?.hosts.length ? (
					<div className="grid gap-3 md:grid-cols-2">
						{data.hosts.map((host) => (
							<div
								key={host.host ?? "main"}
								className="flex items-center justify-between rounded-md border p-3"
							>
								<span className="font-medium">{host.name}</span>
								{"error" in host ? (
									<Badge variant="red">Injoignable</Badge>
								) : (
									<div className="flex gap-2">
										<Badge
											variant={level(
												host.diskPercent,
												data.thresholds.diskPercent,
											)}
										>
											Disque {host.diskPercent} %
										</Badge>
										<Badge
											variant={level(
												host.ramPercent,
												data.thresholds.ramPercent,
											)}
										>
											Mémoire {host.ramPercent} %
										</Badge>
									</div>
								)}
							</div>
						))}
					</div>
				) : (
					<p className="text-sm text-muted-foreground">
						Pas encore de mesure : cliquez sur « Mesurer maintenant ».
					</p>
				)}
				{data?.measuredAt && (
					<p className="text-xs text-muted-foreground">
						Dernière mesure : {new Date(data.measuredAt).toLocaleString()}
					</p>
				)}
			</CardContent>
		</Card>
	);
};
