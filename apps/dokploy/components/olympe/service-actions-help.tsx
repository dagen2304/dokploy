const HELP = {
	application: [
		["Déployer", "récupère le dernier code et reconstruit tout."],
		["Reconstruire", "reconstruit sans récupérer de nouveau code."],
		["Recharger", "redémarre l'application sans la reconstruire."],
		["Démarrer / Arrêter", "lance ou coupe la version déjà construite."],
	],
	compose: [
		["Déployer", "récupère le dernier code et reconstruit tout."],
		["Reconstruire", "reconstruit sans retélécharger le code."],
		["Démarrer / Arrêter", "lance ou coupe la version déjà construite."],
	],
} as const;

// The same explanations exist as tooltips, which touch screens never show.
export const ServiceActionsHelp = ({ kind }: { kind: keyof typeof HELP }) => (
	<dl
		data-no-translate
		className="grid gap-x-4 gap-y-1 text-sm text-muted-foreground sm:grid-cols-[auto_1fr]"
	>
		{HELP[kind].map(([action, text]) => (
			<div key={action} className="contents">
				<dt className="font-medium text-foreground">{action}</dt>
				<dd className="mb-1 sm:mb-0">{text}</dd>
			</div>
		))}
	</dl>
);
