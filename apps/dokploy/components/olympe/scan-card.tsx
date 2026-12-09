import { ShieldAlert } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { DialogAction } from "@/components/shared/dialog-action";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { api, type RouterOutputs } from "@/utils/api";

type Overview = RouterOutputs["olympe"]["operator"]["scan"];
type Finding = Overview["findings"][number];
type Mode = Overview["mode"];

const MODES: { value: Mode; label: string; description: string }[] = [
	{
		value: "warn",
		label: "Avertissement",
		description:
			"Les failles critiques sont signalées dans le journal du déploiement, qui continue.",
	},
	{
		value: "block",
		label: "Blocage",
		description:
			"Un déploiement avec une faille critique corrigeable est refusé ; la version en ligne reste en place.",
	},
	{
		value: "off",
		label: "Désactivée",
		description: "Aucune analyse n'est faite.",
	},
];

const DURATIONS = [7, 30, 90];

const dateFormat = new Intl.DateTimeFormat("fr-FR", {
	day: "numeric",
	month: "short",
	hour: "2-digit",
	minute: "2-digit",
});

export const ScanCard = () => {
	const utils = api.useUtils();
	const { data } = api.olympe.operator.scan.useQuery();
	const refresh = () => utils.olympe.operator.scan.invalidate();
	const setMode = api.olympe.operator.setScanMode.useMutation({
		onSuccess: () => {
			toast.success("Mode d'analyse enregistré");
			refresh();
		},
		onError: (error) => toast.error(error.message),
	});
	const remove = api.olympe.operator.removeScanException.useMutation({
		onSuccess: () => {
			toast.success("Exception retirée");
			refresh();
		},
		onError: (error) => toast.error(error.message),
	});
	const [excepting, setExcepting] = useState<Finding | null>(null);

	const mode = data?.mode ?? "warn";
	const current = MODES.find((item) => item.value === mode);

	return (
		<Card data-no-translate>
			<CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4">
				<div className="flex max-w-2xl flex-col gap-1.5">
					<CardTitle>Analyse de sécurité des déploiements</CardTitle>
					<CardDescription>
						Chaque image d'un espace client est analysée par Trivy avant sa mise
						en ligne. Seules les failles critiques qui ont un correctif peuvent
						bloquer ; les autres sont seulement signalées au client.
					</CardDescription>
				</div>
				<div className="flex w-full flex-col gap-1.5 sm:w-56">
					<Label htmlFor="scan-mode">Mode</Label>
					<Select
						value={mode}
						onValueChange={(value) => setMode.mutate({ mode: value as Mode })}
						disabled={!data || setMode.isPending}
					>
						<SelectTrigger id="scan-mode">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{MODES.map((item) => (
								<SelectItem key={item.value} value={item.value}>
									{item.label}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
					<p className="text-xs text-muted-foreground">
						{current?.description}
					</p>
				</div>
			</CardHeader>
			<CardContent className="flex flex-col gap-6">
				{data && !data.scannerPinned && (
					<div className="flex gap-3 rounded-lg border border-orange-600/30 bg-orange-50 p-3 text-sm text-orange-800 dark:bg-orange-950/30 dark:text-orange-300">
						<ShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
						<p>
							L'image de Trivy (<code>{data.scanner}</code>) n'est pas épinglée
							par empreinte. Définissez <code>OLYMPE_TRIVY_IMAGE</code> avec une
							image de la forme <code>aquasec/trivy:…@sha256:…</code>.
						</p>
					</div>
				)}

				<div className="flex flex-wrap gap-2 text-sm">
					<Badge variant="outline">
						{data?.scannedServices ?? 0} service(s) analysé(s)
					</Badge>
					<Badge variant={data?.findings.length ? "red" : "green"}>
						{data?.findings.length ?? 0} image(s) avec faille corrigeable
					</Badge>
					{data?.errors ? (
						<Badge variant="yellow">{data.errors} analyse(s) en échec</Badge>
					) : null}
				</div>

				<section
					aria-labelledby="scan-findings"
					className="flex flex-col gap-2"
				>
					<h3 id="scan-findings" className="text-sm font-semibold">
						{mode === "block"
							? "Services bloqués"
							: "Services qui seraient bloqués en mode Blocage"}
					</h3>
					{data?.findings.length ? (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Espace client</TableHead>
									<TableHead>Service</TableHead>
									<TableHead>Failles corrigeables</TableHead>
									<TableHead>Dernière analyse</TableHead>
									<TableHead>
										<span className="sr-only">Actions</span>
									</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{data.findings.map((finding) => (
									<TableRow key={`${finding.serviceId}-${finding.image}`}>
										<TableCell>{finding.organizationName}</TableCell>
										<TableCell>
											<div className="font-medium">{finding.serviceName}</div>
											<div className="max-w-64 truncate font-mono text-xs text-muted-foreground">
												{finding.image}
											</div>
										</TableCell>
										<TableCell>
											<div className="flex max-w-80 flex-wrap gap-1">
												{finding.vulnerabilityIds.slice(0, 4).map((id) => (
													<Badge key={id} variant="red" className="font-mono">
														{id}
													</Badge>
												))}
												{finding.vulnerabilityIds.length > 4 && (
													<span className="text-xs text-muted-foreground">
														+{finding.vulnerabilityIds.length - 4}
													</span>
												)}
											</div>
										</TableCell>
										<TableCell className="whitespace-nowrap">
											{dateFormat.format(new Date(finding.scannedAt))}
											{finding.blocked && (
												<Badge variant="red" className="ml-2">
													Bloqué
												</Badge>
											)}
										</TableCell>
										<TableCell className="text-right">
											<Button
												variant="outline"
												size="sm"
												onClick={() => setExcepting(finding)}
											>
												Ajouter une exception
											</Button>
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					) : (
						<p className="text-sm text-muted-foreground">
							Aucun service concerné pour l'instant.
						</p>
					)}
				</section>

				<section
					aria-labelledby="scan-exceptions"
					className="flex flex-col gap-2"
				>
					<h3 id="scan-exceptions" className="text-sm font-semibold">
						Exceptions en cours
					</h3>
					{data?.exceptions.length ? (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Espace client</TableHead>
									<TableHead>Service</TableHead>
									<TableHead>Faille</TableHead>
									<TableHead>Raison</TableHead>
									<TableHead>Expire le</TableHead>
									<TableHead>
										<span className="sr-only">Actions</span>
									</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{data.exceptions.map((exception) => (
									<TableRow key={exception.exceptionId}>
										<TableCell>{exception.organizationName}</TableCell>
										<TableCell>{exception.serviceName}</TableCell>
										<TableCell className="font-mono text-xs">
											{exception.vulnerabilityId}
										</TableCell>
										<TableCell className="max-w-72">
											{exception.reason}
										</TableCell>
										<TableCell className="whitespace-nowrap">
											{dateFormat.format(new Date(exception.expiresAt))}
										</TableCell>
										<TableCell className="text-right">
											<DialogAction
												title="Retirer cette exception ?"
												description={`${exception.vulnerabilityId} bloquera de nouveau les déploiements de ${exception.serviceName}.`}
												type="destructive"
												onClick={() =>
													remove.mutateAsync({
														exceptionId: exception.exceptionId,
													})
												}
											>
												<Button variant="ghost" size="sm">
													Retirer
												</Button>
											</DialogAction>
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					) : (
						<p className="text-sm text-muted-foreground">
							Aucune exception. Une exception autorise une faille précise pour
							un seul service, jusqu'à {DURATIONS[DURATIONS.length - 1]} jours.
						</p>
					)}
				</section>
			</CardContent>
			{excepting && (
				<ExceptionDialog
					finding={excepting}
					onClose={() => setExcepting(null)}
					onSaved={() => {
						setExcepting(null);
						refresh();
					}}
				/>
			)}
		</Card>
	);
};

const ExceptionDialog = ({
	finding,
	onClose,
	onSaved,
}: {
	finding: Finding;
	onClose: () => void;
	onSaved: () => void;
}) => {
	const [vulnerabilityId, setVulnerabilityId] = useState(
		finding.vulnerabilityIds[0] ?? "",
	);
	const [reason, setReason] = useState("");
	const [days, setDays] = useState("30");
	const add = api.olympe.operator.addScanException.useMutation({
		onSuccess: () => {
			toast.success("Exception ajoutée", {
				description: "Elle s'applique au prochain déploiement du service.",
			});
			onSaved();
		},
		onError: (error) => toast.error(error.message),
	});
	const valid = vulnerabilityId && reason.trim().length >= 3;

	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogContent data-no-translate>
				<DialogHeader>
					<DialogTitle>Autoriser une faille</DialogTitle>
					<DialogDescription>
						Pour {finding.serviceName} ({finding.organizationName}) uniquement.
						Le client ne peut pas créer ni modifier d'exception.
					</DialogDescription>
				</DialogHeader>
				<form
					id="scan-exception-form"
					className="flex flex-col gap-4"
					onSubmit={(event) => {
						event.preventDefault();
						if (!valid) return;
						add.mutate({
							serviceType: finding.serviceType,
							serviceId: finding.serviceId,
							vulnerabilityId,
							reason: reason.trim(),
							days: Number(days),
						});
					}}
				>
					<div className="flex flex-col gap-1.5">
						<Label htmlFor="scan-exception-id">Faille</Label>
						<Select value={vulnerabilityId} onValueChange={setVulnerabilityId}>
							<SelectTrigger id="scan-exception-id" className="font-mono">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{finding.vulnerabilityIds.map((id) => (
									<SelectItem key={id} value={id} className="font-mono">
										{id}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
					<div className="flex flex-col gap-1.5">
						<Label htmlFor="scan-exception-reason">Raison</Label>
						<Textarea
							id="scan-exception-reason"
							value={reason}
							onChange={(event) => setReason(event.target.value)}
							placeholder="Faux positif confirmé, correctif prévu le…"
							maxLength={300}
							required
						/>
					</div>
					<div className="flex flex-col gap-1.5">
						<Label htmlFor="scan-exception-days">Durée</Label>
						<Select value={days} onValueChange={setDays}>
							<SelectTrigger id="scan-exception-days">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{DURATIONS.map((value) => (
									<SelectItem key={value} value={String(value)}>
										{value} jours
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
				</form>
				<DialogFooter>
					<Button variant="outline" onClick={onClose}>
						Annuler
					</Button>
					<Button
						type="submit"
						form="scan-exception-form"
						disabled={!valid}
						isLoading={add.isPending}
					>
						Autoriser
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
};
