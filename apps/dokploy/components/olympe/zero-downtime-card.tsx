import { toast } from "sonner";
import { AlertBlock } from "@/components/shared/alert-block";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { api } from "@/utils/api";

export const ZeroDowntimeCard = ({ composeId }: { composeId: string }) => {
	const utils = api.useUtils();
	const { data: compose } = api.compose.one.useQuery({ composeId });
	const { data: enabled } = api.compose.zeroDowntime.useQuery({ composeId });
	const save = api.compose.setZeroDowntime.useMutation({
		onSuccess: (value) => {
			utils.compose.zeroDowntime.setData({ composeId }, value);
			toast.success(
				value
					? "Déploiement sans coupure activé, effectif au prochain déploiement"
					: "Déploiement sans coupure désactivé",
			);
		},
		onError: (error) => toast.error(error.message),
	});
	const isStack = compose?.composeType === "stack";

	return (
		<Card className="bg-background">
			<CardHeader className="flex flex-row items-start justify-between gap-4">
				<div className="flex flex-col gap-1.5">
					<CardTitle className="text-xl">Déploiement sans coupure</CardTitle>
					<CardDescription>
						{isStack
							? "La nouvelle version de chaque service démarre avant l'arrêt de l'ancienne, et Swarm revient automatiquement à l'ancienne si elle échoue."
							: "La nouvelle version de chaque service démarre à côté de l'ancienne. L'ancienne n'est retirée qu'une fois la nouvelle déclarée saine par son healthcheck ; sinon, l'ancienne reste en service et le déploiement est marqué en échec."}
					</CardDescription>
				</div>
				<Switch
					checked={!!enabled}
					disabled={enabled === undefined || save.isPending}
					onCheckedChange={(value) =>
						save.mutate({ composeId, enabled: value })
					}
				/>
			</CardHeader>
			<CardContent className="flex flex-col gap-3 text-sm text-muted-foreground">
				{isStack ? (
					<p>
						Les services qui montent un volume de données (bases, stockage)
						gardent l'ordre habituel, pour ne jamais ouvrir leurs données deux
						fois en même temps.
					</p>
				) : (
					<>
						<p>
							Un service bascule sans coupure s'il a un <code>healthcheck</code>{" "}
							et s'il n'a ni volume de données, ni port publié sur l'hôte, ni{" "}
							<code>container_name</code>. Les autres (bases, stockage…) sont
							redémarrés normalement, en premier. Le journal de déploiement
							indique le choix fait pour chaque service.
						</p>
						<p>
							Exemple de healthcheck pour une API :{" "}
							<code>
								healthcheck: {"{"} test: ["CMD", "wget", "-qO-",
								"http://localhost:3000/health"], interval: 5s, retries: 5 {"}"}
							</code>
						</p>
					</>
				)}
				{compose?.command && (
					<AlertBlock type="warning">
						Une commande personnalisée est définie pour ce Compose : elle est
						utilisée telle quelle et l'option est ignorée.
					</AlertBlock>
				)}
			</CardContent>
		</Card>
	);
};
