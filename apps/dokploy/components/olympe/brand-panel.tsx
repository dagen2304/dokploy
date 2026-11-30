import {
	LockKeyhole,
	type LucideIcon,
	RefreshCw,
	Rocket,
	Smartphone,
} from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/shared/logo";
import { api } from "@/utils/api";

interface Props {
	appName: string;
	headline: string;
	logoUrl?: string;
}

type Advantage = { icon: LucideIcon; label: string };

// Only promises the platform keeps today: no autoscaling, no multi-server
// high availability, and default backups only cover the operator's space.
const ADVANTAGES: Advantage[] = [
	{ icon: Rocket, label: "Déploiement en un clic" },
	{ icon: RefreshCw, label: "Déploiement sans coupure" },
	{ icon: LockKeyhole, label: "HTTPS automatique" },
];

const splitLastWord = (text: string) => {
	const index = text.trimEnd().lastIndexOf(" ");
	return index < 0
		? { start: "", last: text }
		: { start: text.slice(0, index + 1), last: text.slice(index + 1) };
};

export const BrandPanel = ({ appName, headline, logoUrl }: Props) => {
	const { data: info } = api.olympe.publicInfo.useQuery(undefined, {
		staleTime: 5 * 60_000,
	});
	const advantages =
		info?.multiTenant && info.plans.length > 0
			? [...ADVANTAGES, { icon: Smartphone, label: "Paiement Mobile Money" }]
			: ADVANTAGES;
	const { start, last } = splitLastWord(headline);

	return (
		<aside
			aria-label={appName}
			className="relative hidden h-full flex-col overflow-hidden bg-[#071329] p-10 text-[#b7c2d0] lg:flex xl:p-14"
		>
			<div
				aria-hidden
				className="pointer-events-none absolute inset-0 opacity-[0.06]"
				style={{
					backgroundImage:
						"linear-gradient(to right, white 1px, transparent 1px), linear-gradient(to bottom, white 1px, transparent 1px)",
					backgroundSize: "32px 32px",
					maskImage:
						"radial-gradient(ellipse at 30% 20%, black 20%, transparent 75%)",
				}}
			/>
			<div
				aria-hidden
				className="pointer-events-none absolute -top-40 -left-32 size-[28rem] rounded-full bg-[#2b6cb0]/25 blur-[120px]"
			/>
			<div
				aria-hidden
				className="pointer-events-none absolute -bottom-40 right-0 size-[30rem] rounded-full bg-[#ff7a00]/20 blur-[140px]"
			/>

			<Link
				href="/"
				className="relative flex w-fit items-center gap-3 text-2xl font-bold tracking-tight text-white"
			>
				<Logo className="size-10 text-white" logoUrl={logoUrl} />
				{appName}
			</Link>

			<div className="relative my-auto flex max-w-xl flex-col gap-6 py-10">
				<h2 className="text-4xl font-bold leading-[1.1] tracking-tight text-white xl:text-5xl">
					{start}
					<span className="text-[#ff7a00]">{last}</span>
				</h2>
				<p className="max-w-md text-lg leading-relaxed">
					Une plateforme PaaS pour mettre vos projets en ligne et les y garder,
					en toute confiance.
				</p>
				<ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-5 xl:flex xl:gap-0 xl:divide-x xl:divide-[#24344f]">
					{advantages.map(({ icon: Icon, label }) => (
						<li
							key={label}
							className="flex items-center gap-3 xl:flex-1 xl:flex-col xl:gap-2.5 xl:px-3 xl:text-center"
						>
							<Icon
								aria-hidden
								className="size-7 shrink-0 text-[#ff9d2f]"
								strokeWidth={1.5}
							/>
							<span className="text-sm font-medium text-white">{label}</span>
						</li>
					))}
				</ul>
			</div>

			<StackIllustration />

			<p className="relative mt-auto text-sm">
				<span className="font-semibold text-white">{appName},</span>
				<br />
				votre allié pour une innovation sans limites.
			</p>
		</aside>
	);
};

const StackIllustration = () => (
	<svg
		aria-hidden
		viewBox="0 0 420 300"
		className="pointer-events-none absolute -right-10 bottom-6 w-[min(420px,55%)] opacity-90"
	>
		<defs>
			<linearGradient id="olympe-layer" x1="0" y1="0" x2="1" y2="1">
				<stop offset="0" stopColor="#1f4f8f" />
				<stop offset="1" stopColor="#11284d" />
			</linearGradient>
			<linearGradient id="olympe-peak" x1="0" y1="0" x2="0" y2="1">
				<stop offset="0" stopColor="#ff9d2f" />
				<stop offset="1" stopColor="#ff7a00" stopOpacity="0.6" />
			</linearGradient>
			<linearGradient id="olympe-edge" x1="0" y1="0" x2="1" y2="0">
				<stop offset="0" stopColor="#ff9d2f" />
				<stop offset="1" stopColor="#ff7a00" stopOpacity="0.2" />
			</linearGradient>
		</defs>
		<ellipse
			cx="210"
			cy="200"
			rx="200"
			ry="62"
			fill="none"
			stroke="#ff7a00"
			strokeOpacity="0.35"
		/>
		<circle cx="22" cy="212" r="4" fill="#ff9d2f" />
		<circle cx="372" cy="160" r="3" fill="#ff9d2f" />
		{[0, 1, 2].map((level) => {
			const y = 210 - level * 46;
			return (
				<g key={level}>
					<path
						d={`M210 ${y - 44} L330 ${y} L210 ${y + 44} L90 ${y} Z`}
						fill="url(#olympe-layer)"
						fillOpacity={0.55 + level * 0.15}
						stroke="url(#olympe-edge)"
						strokeWidth="1.5"
					/>
				</g>
			);
		})}
		<path
			d="M184 116 L208 82 L221 98 L231 88 L250 116 L210 134 Z"
			fill="url(#olympe-peak)"
		/>
	</svg>
);
