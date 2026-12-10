import {
	ExternalLink,
	ShieldAlert,
	ShieldCheck,
	ShieldQuestion,
	ShieldX,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";
import { api, type RouterOutputs } from "@/utils/api";

type Summary = NonNullable<RouterOutputs["application"]["scanResult"]>;
type ImageScan = Summary["images"][number];

const dateFormat = new Intl.DateTimeFormat("fr-FR", {
	day: "numeric",
	month: "long",
	hour: "2-digit",
	minute: "2-digit",
});

const vulnerabilityUrl = (id: string) =>
	`https://osv.dev/vulnerability/${encodeURIComponent(id)}`;

const overall = (summary: Summary) => {
	const images = summary.images;
	if (images.some((image) => image.blocked)) {
		return {
			icon: ShieldX,
			tone: "red" as const,
			label: "Déploiement bloqué",
		};
	}
	const fixable = images.reduce((sum, image) => sum + image.fixable, 0);
	if (fixable > 0) {
		return {
			icon: ShieldAlert,
			tone: "red" as const,
			label: `${fixable} faille${fixable > 1 ? "s" : ""} à corriger`,
		};
	}
	if (images.some((image) => image.status === "error")) {
		return {
			icon: ShieldQuestion,
			tone: "yellow" as const,
			label: "Analyse incomplète",
		};
	}
	const unfixed = images.reduce((sum, image) => sum + image.unfixed, 0);
	if (unfixed > 0) {
		return {
			icon: ShieldAlert,
			tone: "yellow" as const,
			label: `${unfixed} faille${unfixed > 1 ? "s" : ""} sans correctif`,
		};
	}
	return {
		icon: ShieldCheck,
		tone: "green" as const,
		label: "Aucune faille critique",
	};
};

export const ServiceSecurityCard = ({
	type,
	id,
}: {
	type: "application" | "compose";
	id: string;
}) => {
	const application = api.application.scanResult.useQuery(
		{ applicationId: id },
		{ enabled: type === "application" },
	);
	const compose = api.compose.scanResult.useQuery(
		{ composeId: id },
		{ enabled: type === "compose" },
	);
	const query = type === "application" ? application : compose;
	const summary = query.data;

	// Not scanned at all here (operator space, single-tenant install).
	if (query.isLoading || summary === null || summary === undefined) {
		return null;
	}

	const status =
		summary.images.length > 0
			? overall(summary)
			: {
					icon: ShieldQuestion,
					tone: "outline" as const,
					label: "Pas encore analysé",
				};
	const Icon = status.icon;
	const hasFixable = summary.images.some((image) => image.fixable > 0);
	const lastScan = summary.images.reduce<Date | null>((latest, image) => {
		const date = new Date(image.scannedAt);
		return !latest || date > latest ? date : latest;
	}, null);

	return (
		<Card data-no-translate>
			<CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
				<div className="flex max-w-2xl flex-col gap-1.5">
					<CardTitle className="flex items-center gap-2 text-xl">
						<Icon aria-hidden className="size-5" />
						Sécurité de l'image
					</CardTitle>
					<CardDescription>
						{summary.images.length === 0
							? "Votre image sera analysée au prochain déploiement, à la recherche de failles de sécurité critiques."
							: `Dernière analyse le ${lastScan ? dateFormat.format(lastScan) : "—"}, lors du dernier déploiement. Seules les failles critiques sont recherchées.`}
					</CardDescription>
				</div>
				<Badge variant={status.tone}>{status.label}</Badge>
			</CardHeader>
			{summary.images.length > 0 && (
				<CardContent className="flex flex-col gap-5">
					{hasFixable && (
						<p className="rounded-lg border border-red-600/20 bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950/30 dark:text-red-300">
							Mettez à jour les paquets indiqués, le plus souvent en passant à
							une version plus récente de l'image de base (ligne{" "}
							<code>FROM</code> de votre Dockerfile) ou de l'image Docker
							utilisée, puis redéployez.{" "}
							{summary.mode === "block"
								? "Tant qu'une de ces failles reste présente, vos déploiements sont refusés ; la version en ligne n'est pas touchée."
								: "Ces failles ne bloquent pas encore vos déploiements, mais elles le pourront bientôt."}
						</p>
					)}
					{summary.images.map((image) => (
						<ImageResult
							key={image.image}
							image={image}
							showName={summary.images.length > 1}
						/>
					))}
					{summary.exceptions.length > 0 && (
						<p className="text-xs text-muted-foreground">
							Exceptions accordées par l'équipe Olympe pour ce service :{" "}
							{summary.exceptions.join(", ")}.
						</p>
					)}
				</CardContent>
			)}
		</Card>
	);
};

const ImageResult = ({
	image,
	showName,
}: {
	image: ImageScan;
	showName: boolean;
}) => {
	const findings = [...image.findings].sort(
		(a, b) => Number(b.fixed !== null) - Number(a.fixed !== null),
	);
	return (
		<section className="flex flex-col gap-2">
			{showName && (
				<h3 className="break-all font-mono text-sm font-medium">
					{image.image}
				</h3>
			)}
			{image.status === "error" ? (
				<p className="text-sm text-muted-foreground">
					L'analyse n'a pas pu aboutir pour cette image ; le déploiement a
					continué. Elle sera relancée au prochain déploiement.
				</p>
			) : findings.length === 0 ? (
				<p className="text-sm text-muted-foreground">
					{image.fixable + image.unfixed === 0
						? "Aucune faille critique trouvée."
						: `${image.fixable} faille(s) à corriger et ${image.unfixed} sans correctif : le détail est dans le journal du déploiement.`}
				</p>
			) : (
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Faille</TableHead>
							<TableHead>Paquet</TableHead>
							<TableHead>Version installée</TableHead>
							<TableHead>Corrigée en</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{findings.map((finding) => (
							<TableRow key={`${finding.id}-${finding.pkg}-${finding.target}`}>
								<TableCell>
									<a
										href={vulnerabilityUrl(finding.id)}
										target="_blank"
										rel="noreferrer"
										className="inline-flex items-center gap-1 font-mono text-xs underline underline-offset-2"
									>
										{finding.id}
										<ExternalLink aria-hidden className="size-3" />
										<span className="sr-only">(nouvel onglet)</span>
									</a>
								</TableCell>
								<TableCell>
									<div className="font-medium">{finding.pkg}</div>
									<div className="max-w-56 truncate text-xs text-muted-foreground">
										{finding.target}
									</div>
								</TableCell>
								<TableCell className="font-mono text-xs">
									{finding.installed}
								</TableCell>
								<TableCell>
									{finding.fixed ? (
										<span className="font-mono text-xs">{finding.fixed}</span>
									) : (
										<span className="text-xs text-muted-foreground">
											Pas encore de correctif
										</span>
									)}
								</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			)}
		</section>
	);
};
