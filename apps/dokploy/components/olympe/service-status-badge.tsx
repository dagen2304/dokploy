import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type Status = "running" | "error" | "done" | "idle" | "cancelled" | null;

const STATUS: Record<string, { label: string; className: string }> = {
	done: {
		label: "Déployé",
		className:
			"bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
	},
	error: {
		label: "En échec",
		className:
			"bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300",
	},
	running: {
		label: "Déploiement en cours",
		className:
			"bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-300",
	},
	cancelled: { label: "Annulé", className: "text-muted-foreground" },
	idle: { label: "Inactif", className: "text-muted-foreground" },
};

// The coloured dot alone tells the state by colour only; this badge says it
// in words, next to the service name.
export const ServiceStatusBadge = ({
	status,
	className,
}: {
	status: Status | undefined;
	className?: string;
}) => {
	const state = STATUS[status ?? ""];
	if (!state) return null;
	return (
		<Badge
			data-no-translate
			variant="outline"
			className={cn(
				"shrink-0 border-transparent text-xs font-medium",
				state.className,
				className,
			)}
		>
			{state.label}
		</Badge>
	);
};
