import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface Props {
	status:
		| "running"
		| "error"
		| "done"
		| "idle"
		| "cancelled"
		| undefined
		| null;
	className?: string;
}

const STATUS_LABELS: Record<string, string> = {
	idle: "Idle",
	error: "Error",
	done: "Done",
	running: "Running",
	cancelled: "Cancelled",
};

export const StatusTooltip = ({ status, className }: Props) => {
	return (
		<TooltipProvider delayDuration={0}>
			<Tooltip>
				<TooltipTrigger
					aria-label={`Status: ${STATUS_LABELS[status ?? ""] ?? "Unknown"}`}
					className="-m-[5px] p-[5px]"
				>
					{status === "idle" && (
						<div
							className={cn(
								"size-3.5 rounded-full bg-muted-foreground dark:bg-card",
								className,
							)}
						/>
					)}
					{status === "error" && (
						<div
							className={cn("size-3.5 rounded-full bg-destructive", className)}
						/>
					)}
					{status === "done" && (
						<div
							className={cn("size-3.5 rounded-full bg-green-500", className)}
						/>
					)}
					{status === "cancelled" && (
						<div
							className={cn(
								"size-3.5 rounded-full bg-muted-foreground",
								className,
							)}
						/>
					)}
					{status === "running" && (
						<div
							className={cn("size-3.5 rounded-full bg-yellow-500", className)}
						/>
					)}
				</TooltipTrigger>
				<TooltipContent align="center">
					<span>
						{status === "idle" && "Idle"}
						{status === "error" && "Error"}
						{status === "done" && "Done"}
						{status === "running" && "Running"}
						{status === "cancelled" && "Cancelled"}
					</span>
				</TooltipContent>
			</Tooltip>
		</TooltipProvider>
	);
};
