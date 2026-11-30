import Link from "next/link";
import { displayFont } from "@/components/dashboard/onboarding/font";
import { Logo } from "@/components/shared/logo";
import { api } from "@/utils/api";
import { formatXaf } from "./format";

interface Props {
	appName: string;
	headline: string;
	logoUrl?: string;
}

type Point = { title: string; text: string };

// The default logo follows the page theme; this panel is dark in both themes.
export const LOGO_ON_DARK =
	"[&_rect]:!fill-white [&_circle]:!stroke-zinc-950 [&_path]:!fill-zinc-950";

export const BrandPanel = ({ appName, headline, logoUrl }: Props) => {
	const { data: info } = api.olympe.publicInfo.useQuery(undefined, {
		staleTime: 5 * 60_000,
	});
	const trial = info?.plans.find((plan) => plan.isTrial && plan.trialDays > 0);
	const cheapest = info?.plans
		.filter((plan) => !plan.isTrial && plan.priceMonthly > 0)
		.sort((a, b) => a.priceMonthly - b.priceMonthly)[0];

	const points: Point[] = [];
	if (info?.publicSignup && trial) {
		points.push({
			title: `Essai gratuit de ${trial.trialDays} jours`,
			text: "Sans carte bancaire. Vous ne payez que si vous continuez.",
		});
	}
	if (info?.multiTenant && cheapest) {
		points.push({
			title: "Paiement par Mobile Money",
			text: `MTN Mobile Money, Orange Money ou carte bancaire, à partir de ${formatXaf(cheapest.priceMonthly, cheapest.currency)} par mois.`,
		});
	}
	points.push({
		title: "Depuis Git ou Docker",
		text: "Un dépôt, un fichier Compose ou une image de conteneur : c'est en ligne en quelques minutes.",
	});

	return (
		<div
			data-translate-mono
			className="relative hidden h-full flex-col overflow-hidden bg-zinc-950 p-10 text-zinc-400 dark:border-r dark:border-zinc-800 lg:flex"
		>
			<div
				aria-hidden
				className="pointer-events-none absolute inset-0 opacity-[0.07]"
				style={{
					backgroundImage:
						"linear-gradient(to right, white 1px, transparent 1px), linear-gradient(to bottom, white 1px, transparent 1px)",
					backgroundSize: "28px 28px",
				}}
			/>
			<div
				aria-hidden
				className="pointer-events-none absolute -top-24 -left-24 size-72 rounded-full bg-white/10 blur-[100px]"
			/>

			<Link
				href="/"
				className={`relative flex items-center gap-3 text-lg font-semibold tracking-tight text-zinc-50 ${logoUrl ? "" : LOGO_ON_DARK}`}
			>
				<Logo className="size-9" logoUrl={logoUrl} />
				{appName}
			</Link>

			<div className="relative mt-auto flex max-w-md flex-col gap-10">
				<h2
					className={`${displayFont.className} text-4xl leading-[1.1] tracking-tight text-zinc-50`}
				>
					{headline}
				</h2>
				<ol className="flex flex-col">
					{points.map((point, index) => (
						<li
							key={point.title}
							className="flex gap-4 border-t border-zinc-800 py-4 last:border-b"
						>
							<span className="pt-0.5 font-mono text-[11px] tabular-nums text-zinc-400">
								{String(index + 1).padStart(2, "0")}
							</span>
							<div className="flex flex-col gap-1">
								<span className="text-sm font-medium text-zinc-100">
									{point.title}
								</span>
								<span className="text-sm leading-relaxed text-zinc-400">
									{point.text}
								</span>
							</div>
						</li>
					))}
				</ol>
			</div>
		</div>
	);
};
