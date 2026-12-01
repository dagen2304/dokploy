import {
	Activity,
	ArrowRight,
	Check,
	Database,
	GitBranch,
	Globe,
	LockKeyhole,
	type LucideIcon,
	Network,
	RefreshCw,
	Users,
} from "lucide-react";
import Head from "next/head";
import { LogoMark } from "@/components/shared/logo";

export type LandingPlan = {
	slug: string;
	name: string;
	description: string;
	priceMonthly: number;
	currency: string;
	cpu: number;
	memoryMb: number;
	diskGb: number;
	maxServices: number;
	maxDatabases: number;
	maxDomains: number;
	maxMembers: number;
	isTrial: boolean;
	trialDays: number;
};

export type LandingProps = {
	panelUrl: string;
	publicSignup: boolean;
	appsDomain: string | null;
	plans: LandingPlan[];
	annualFreeMonths: number;
	contactEmail: string | null;
	termsUrl: string;
	privacyUrl: string;
};

const NAVY = "#071329";

const formatPrice = (amount: number, currency: string) => {
	const value = new Intl.NumberFormat("fr-FR").format(amount);
	return currency === "XAF" ? `${value} FCFA` : `${value} ${currency}`;
};

const formatMemory = (mb: number) =>
	mb >= 1024
		? `${new Intl.NumberFormat("fr-FR").format(mb / 1024)} Go`
		: `${mb} Mo`;

const plural = (count: number, one: string, many: string) =>
	`${count} ${count > 1 ? many : one}`;

type Feature = { icon: LucideIcon; title: string; text: string };

const FEATURES: Feature[] = [
	{
		icon: GitBranch,
		title: "Déploiement depuis Git",
		text: "Branchez votre dépôt ou une image Docker. Chaque mise en ligne est construite et publiée pour vous, avec les journaux en direct.",
	},
	{
		icon: Database,
		title: "Bases de données en un clic",
		text: "PostgreSQL, MySQL, MariaDB, MongoDB et Redis, prêtes en quelques secondes et reliées à vos applications par le réseau privé.",
	},
	{
		icon: LockKeyhole,
		title: "Domaines et HTTPS",
		text: "Une adresse fournie dès le premier déploiement, ou votre propre domaine. Le certificat HTTPS est obtenu et renouvelé automatiquement.",
	},
	{
		icon: RefreshCw,
		title: "Mises à jour sans coupure",
		text: "La nouvelle version démarre avant que l'ancienne ne s'arrête : vos visiteurs ne voient pas la mise à jour.",
	},
	{
		icon: Network,
		title: "Espace isolé",
		text: "Chaque espace a son propre réseau privé et ses propres quotas. Vos services ne voient pas ceux des autres clients.",
	},
	{
		icon: Users,
		title: "Travail en équipe",
		text: "Invitez vos collaborateurs dans votre espace et suivez ensemble l'état de chaque service et de chaque déploiement.",
	},
];

const STACKS = [
	"Node.js",
	"Python",
	"PHP",
	"Go",
	"Ruby",
	"Java",
	"Dockerfile",
	"Docker Compose",
	"PostgreSQL",
	"MySQL",
	"MongoDB",
	"Redis",
];

const LOG_LINES = [
	{ time: "12:04:01", text: "Récupération du dépôt", tone: "muted" },
	{ time: "12:04:09", text: "Construction de l'image", tone: "muted" },
	{ time: "12:04:52", text: "Démarrage de la nouvelle version", tone: "muted" },
	{ time: "12:04:58", text: "Contrôle de santé réussi", tone: "ok" },
	{ time: "12:04:59", text: "En ligne — ancienne version arrêtée", tone: "ok" },
] as const;

export const LandingPage = ({
	panelUrl,
	publicSignup,
	appsDomain,
	plans,
	annualFreeMonths,
	contactEmail,
	termsUrl,
	privacyUrl,
}: LandingProps) => {
	const loginUrl = `${panelUrl}/`;
	const startUrl = publicSignup ? `${panelUrl}/signup` : loginUrl;
	const startLabel = publicSignup ? "Créer mon espace" : "Se connecter";
	const trial = plans.find((plan) => plan.isTrial && plan.trialDays > 0);
	const sampleHost = `mon-app.${appsDomain ?? "exemple.com"}`;

	return (
		<div
			className="min-h-screen bg-[#071329] font-sans text-[#b7c2d0] antialiased selection:bg-[#ff7a00]/30 selection:text-white"
			data-no-translate
		>
			<Head>
				<title>Olympe — Déployez vos applications sans gérer de serveur</title>
				<meta
					name="description"
					content="Olympe construit, déploie et met en ligne vos applications et bases de données depuis Git, avec HTTPS automatique et des mises à jour sans coupure."
				/>
				<meta property="og:title" content="Olympe" />
				<meta
					property="og:description"
					content="Déployez vos applications sans gérer de serveur."
				/>
				<meta property="og:image" content="/og.png" />
			</Head>

			<a
				href="#contenu"
				className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:text-[#071329]"
			>
				Aller au contenu
			</a>

			<header className="sticky top-0 z-40 border-b border-white/5 bg-[#071329]/80 backdrop-blur-md">
				<nav
					aria-label="Navigation principale"
					className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5"
				>
					<a
						href="#contenu"
						className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-white"
					>
						<LogoMark className="size-8 text-white" />
						Olympe
					</a>
					<ul className="ml-4 hidden items-center gap-6 text-sm md:flex">
						<li>
							<a href="#fonctionnalites" className="hover:text-white">
								Fonctionnalités
							</a>
						</li>
						<li>
							<a href="#fonctionnement" className="hover:text-white">
								Fonctionnement
							</a>
						</li>
						{plans.length > 0 && (
							<li>
								<a href="#tarifs" className="hover:text-white">
									Tarifs
								</a>
							</li>
						)}
					</ul>
					<div className="ml-auto flex items-center gap-2">
						{publicSignup && (
							<a
								href={loginUrl}
								className="hidden rounded-lg px-3 py-2 text-sm font-medium text-white hover:bg-white/5 sm:block"
							>
								Se connecter
							</a>
						)}
						<a
							href={startUrl}
							className="inline-flex items-center gap-1.5 rounded-lg bg-[#ff7a00] px-4 py-2 text-sm font-semibold text-[#071329] transition-colors hover:bg-[#ff8f2b]"
						>
							{startLabel}
						</a>
					</div>
				</nav>
			</header>

			<main id="contenu">
				<section className="relative overflow-hidden">
					<div
						aria-hidden
						className="pointer-events-none absolute inset-0 opacity-[0.07]"
						style={{
							backgroundImage:
								"radial-gradient(circle, white 1px, transparent 1px)",
							backgroundSize: "28px 28px",
							maskImage:
								"radial-gradient(ellipse 70% 60% at 50% 0%, black 30%, transparent 80%)",
						}}
					/>
					<div
						aria-hidden
						className="pointer-events-none absolute -top-48 left-1/2 h-[32rem] w-[56rem] -translate-x-1/2 rounded-full bg-[#2b6cb0]/25 blur-[140px]"
					/>
					<div
						aria-hidden
						className="pointer-events-none absolute top-72 -right-40 size-[28rem] rounded-full bg-[#ff7a00]/15 blur-[140px]"
					/>

					<div className="relative mx-auto flex max-w-6xl flex-col items-center px-5 pt-20 pb-16 text-center sm:pt-28">
						{trial && (
							<p className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-white">
								<span className="size-1.5 rounded-full bg-[#ff7a00]" />
								{trial.trialDays} jours d'essai gratuit, sans carte bancaire
							</p>
						)}
						<h1 className="max-w-4xl text-4xl font-bold leading-[1.05] tracking-tight text-white sm:text-6xl lg:text-7xl">
							Poussez votre code.
							<br />
							Olympe le met <span className="text-[#ff7a00]">en ligne</span>.
						</h1>
						<p className="mt-6 max-w-2xl text-lg leading-relaxed sm:text-xl">
							Applications, bases de données, domaines et HTTPS : tout se
							déploie depuis votre dépôt Git, sans serveur à administrer.
						</p>
						<div className="mt-10 flex flex-col gap-3 sm:flex-row">
							<a
								href={startUrl}
								className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#ff7a00] px-6 py-3.5 text-base font-semibold text-[#071329] shadow-[0_10px_40px_-10px_rgba(255,122,0,0.6)] transition-colors hover:bg-[#ff8f2b]"
							>
								{startLabel}
								<ArrowRight aria-hidden className="size-4" />
							</a>
							<a
								href="#fonctionnement"
								className="inline-flex items-center justify-center rounded-xl border border-white/15 px-6 py-3.5 text-base font-semibold text-white transition-colors hover:bg-white/5"
							>
								Voir comment ça marche
							</a>
						</div>

						<ProjectCanvas sampleHost={sampleHost} />
					</div>
				</section>

				<section aria-labelledby="stacks" className="border-y border-white/5">
					<div className="mx-auto max-w-6xl px-5 py-10">
						<h2
							id="stacks"
							className="text-center text-xs font-semibold uppercase tracking-[0.2em] text-[#7f8ea3]"
						>
							Vos langages, vos bases de données
						</h2>
						<ul className="mt-6 flex flex-wrap justify-center gap-2.5">
							{STACKS.map((stack) => (
								<li
									key={stack}
									className="rounded-full border border-white/10 bg-white/[0.03] px-4 py-1.5 text-sm text-white/80"
								>
									{stack}
								</li>
							))}
						</ul>
					</div>
				</section>

				<section
					id="fonctionnement"
					aria-labelledby="fonctionnement-titre"
					className="mx-auto max-w-6xl scroll-mt-20 px-5 py-24"
				>
					<SectionTitle
						id="fonctionnement-titre"
						eyebrow="Fonctionnement"
						title="Du dépôt à l'adresse publique, en trois étapes"
					/>
					<ol className="mt-14 grid gap-5 md:grid-cols-3">
						{[
							{
								title: "Branchez votre code",
								text: "Indiquez votre dépôt Git ou une image Docker, puis les variables d'environnement de votre application.",
							},
							{
								title: "Olympe construit",
								text: "La construction et le déploiement se lancent seuls. Vous suivez chaque étape dans les journaux en direct.",
							},
							{
								title: "C'est en ligne",
								text: `Votre application répond sur ${sampleHost} en HTTPS, ou sur votre propre domaine.`,
							},
						].map((step, index) => (
							<li
								key={step.title}
								className="relative rounded-2xl border border-white/10 bg-white/[0.03] p-6"
							>
								<span className="flex size-9 items-center justify-center rounded-full bg-[#ff7a00]/15 text-sm font-bold text-[#ff7a00]">
									{index + 1}
								</span>
								<h3 className="mt-5 text-lg font-semibold text-white">
									{step.title}
								</h3>
								<p className="mt-2 leading-relaxed">{step.text}</p>
							</li>
						))}
					</ol>
				</section>

				<section
					id="fonctionnalites"
					aria-labelledby="fonctionnalites-titre"
					className="scroll-mt-20 border-t border-white/5 bg-[#0a1a35]/60"
				>
					<div className="mx-auto max-w-6xl px-5 py-24">
						<SectionTitle
							id="fonctionnalites-titre"
							eyebrow="Fonctionnalités"
							title="Tout ce qu'il faut pour faire tourner vos projets"
						/>
						<ul className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
							{FEATURES.map(({ icon: Icon, title, text }) => (
								<li
									key={title}
									className="group rounded-2xl border border-white/10 bg-[#071329] p-6 transition-colors hover:border-[#ff7a00]/40"
								>
									<span className="flex size-10 items-center justify-center rounded-xl bg-white/5 text-[#ff7a00]">
										<Icon aria-hidden className="size-5" />
									</span>
									<h3 className="mt-5 text-lg font-semibold text-white">
										{title}
									</h3>
									<p className="mt-2 leading-relaxed">{text}</p>
								</li>
							))}
						</ul>
					</div>
				</section>

				{plans.length > 0 && (
					<section
						id="tarifs"
						aria-labelledby="tarifs-titre"
						className="mx-auto max-w-7xl scroll-mt-20 px-5 py-24"
					>
						<SectionTitle
							id="tarifs-titre"
							eyebrow="Tarifs"
							title="Un forfait mensuel, sans surprise"
							text={[
								"Payez par Mobile Money.",
								annualFreeMonths > 0
									? `${plural(annualFreeMonths, "mois offert", "mois offerts")} en paiement annuel.`
									: null,
							]
								.filter(Boolean)
								.join(" ")}
						/>
						<ul className="mt-14 flex flex-wrap justify-center gap-5">
							{plans.map((plan) => (
								<PlanCard key={plan.slug} plan={plan} startUrl={startUrl} />
							))}
						</ul>
					</section>
				)}

				<section className="px-5 pb-24">
					<div className="relative mx-auto max-w-6xl overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#0f2447] to-[#071329] px-6 py-16 text-center sm:px-16">
						<div
							aria-hidden
							className="pointer-events-none absolute -bottom-32 left-1/2 h-64 w-[40rem] -translate-x-1/2 rounded-full bg-[#ff7a00]/20 blur-[100px]"
						/>
						<h2 className="relative text-3xl font-bold tracking-tight text-white sm:text-4xl">
							Votre prochaine mise en ligne commence ici.
						</h2>
						<p className="relative mx-auto mt-4 max-w-xl text-lg">
							Créez votre espace et déployez votre première application
							aujourd'hui.
						</p>
						<a
							href={startUrl}
							className="relative mt-8 inline-flex items-center gap-2 rounded-xl bg-[#ff7a00] px-6 py-3.5 text-base font-semibold text-[#071329] transition-colors hover:bg-[#ff8f2b]"
						>
							{startLabel}
							<ArrowRight aria-hidden className="size-4" />
						</a>
					</div>
				</section>
			</main>

			<footer className="border-t border-white/5">
				<div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 text-sm sm:flex-row sm:items-center">
					<span className="flex items-center gap-2 font-semibold text-white">
						<LogoMark className="size-6 text-white" />
						Olympe
					</span>
					<ul className="flex flex-wrap gap-x-6 gap-y-2 sm:ml-auto">
						<li>
							<a
								href={absolute(panelUrl, termsUrl)}
								className="hover:text-white"
							>
								Conditions d'utilisation
							</a>
						</li>
						<li>
							<a
								href={absolute(panelUrl, privacyUrl)}
								className="hover:text-white"
							>
								Confidentialité
							</a>
						</li>
						{contactEmail && (
							<li>
								<a href={`mailto:${contactEmail}`} className="hover:text-white">
									Contact
								</a>
							</li>
						)}
						<li>
							<a href={loginUrl} className="hover:text-white">
								Se connecter
							</a>
						</li>
					</ul>
					<p className="text-[#7f8ea3]">© {new Date().getFullYear()} Olympe</p>
				</div>
			</footer>
		</div>
	);
};

const absolute = (panelUrl: string, url: string) =>
	url.startsWith("/") ? `${panelUrl}${url}` : url;

const SectionTitle = ({
	id,
	eyebrow,
	title,
	text,
}: {
	id: string;
	eyebrow: string;
	title: string;
	text?: string;
}) => (
	<div className="mx-auto max-w-2xl text-center">
		<p className="text-sm font-semibold text-[#ff7a00]">{eyebrow}</p>
		<h2
			id={id}
			className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl"
		>
			{title}
		</h2>
		{text && <p className="mt-4 text-lg">{text}</p>}
	</div>
);

const PlanCard = ({
	plan,
	startUrl,
}: {
	plan: LandingPlan;
	startUrl: string;
}) => {
	const limits = [
		`${new Intl.NumberFormat("fr-FR").format(plan.cpu)} vCPU · ${formatMemory(plan.memoryMb)} de mémoire`,
		`${plan.diskGb} Go de disque`,
		plural(plan.maxServices, "application", "applications"),
		plural(plan.maxDatabases, "base de données", "bases de données"),
		plural(plan.maxDomains, "domaine", "domaines"),
		plural(plan.maxMembers, "membre", "membres"),
	];
	return (
		<li className="flex w-full flex-col rounded-2xl border border-white/10 bg-white/[0.03] p-6 sm:w-[calc(50%-0.625rem)] lg:w-[calc(33.333%-0.834rem)] xl:w-auto xl:min-w-0 xl:flex-1">
			<div className="flex items-center justify-between gap-2">
				<h3 className="text-lg font-semibold text-white">{plan.name}</h3>
				{plan.isTrial && plan.trialDays > 0 && (
					<span className="rounded-full bg-[#ff7a00]/15 px-2.5 py-1 text-xs font-semibold text-[#ff7a00]">
						{plan.trialDays} jours
					</span>
				)}
			</div>
			{plan.description && (
				<p className="mt-2 text-sm leading-relaxed">{plan.description}</p>
			)}
			<p className="mt-6 text-white">
				{plan.priceMonthly === 0 ? (
					<span className="text-2xl font-bold">Gratuit</span>
				) : (
					<>
						<span className="whitespace-nowrap text-2xl font-bold">
							{formatPrice(plan.priceMonthly, plan.currency)}
						</span>
						<span className="whitespace-nowrap text-sm text-[#7f8ea3]">
							{" "}
							/ mois
						</span>
					</>
				)}
			</p>
			<ul className="mt-6 flex flex-1 flex-col gap-2.5 text-sm">
				{limits.map((limit) => (
					<li key={limit} className="flex items-start gap-2">
						<Check
							aria-hidden
							className="mt-0.5 size-4 shrink-0 text-[#ff7a00]"
						/>
						{limit}
					</li>
				))}
			</ul>
			<a
				href={startUrl}
				className="mt-8 inline-flex items-center justify-center rounded-xl border border-white/15 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:border-[#ff7a00] hover:bg-[#ff7a00] hover:text-[#071329]"
			>
				Choisir {plan.name}
			</a>
		</li>
	);
};

const ServiceNode = ({
	icon: Icon,
	name,
	detail,
	className = "",
}: {
	icon: LucideIcon;
	name: string;
	detail: string;
	className?: string;
}) => (
	<div
		className={`relative z-10 flex items-center gap-3 rounded-xl border border-white/10 bg-[#0d1f3d] px-4 py-3 text-left shadow-[0_20px_50px_-20px_rgba(0,0,0,0.8)] ${className}`}
	>
		<span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/5 text-white">
			<Icon aria-hidden className="size-4" />
		</span>
		<span className="min-w-0">
			<span className="block text-sm font-semibold text-white">{name}</span>
			<span className="flex items-center gap-1.5 truncate text-xs">
				<span className="relative flex size-1.5">
					<span className="absolute inline-flex size-full rounded-full bg-emerald-400 opacity-75 motion-safe:animate-ping" />
					<span className="relative inline-flex size-1.5 rounded-full bg-emerald-400" />
				</span>
				{detail}
			</span>
		</span>
	</div>
);

const ProjectCanvas = ({ sampleHost }: { sampleHost: string }) => (
	<figure
		aria-label="Exemple de projet sur Olympe : une application web reliée à une base PostgreSQL et à un cache Redis"
		className="relative mt-16 w-full max-w-5xl overflow-hidden rounded-2xl border border-white/10 text-left shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9)]"
		style={{ backgroundColor: NAVY }}
	>
		<div className="flex items-center gap-2 border-b border-white/10 bg-white/[0.03] px-4 py-3">
			<span className="size-2.5 rounded-full bg-white/15" />
			<span className="size-2.5 rounded-full bg-white/15" />
			<span className="size-2.5 rounded-full bg-white/15" />
			<span className="ml-3 truncate text-xs text-[#7f8ea3]">
				Espace de Awa · boutique · production
			</span>
		</div>
		<div className="grid lg:grid-cols-[1.4fr_1fr]">
			<div
				className="relative flex flex-col gap-5 p-6 sm:p-10"
				style={{
					backgroundImage:
						"radial-gradient(circle, rgba(255,255,255,0.08) 1px, transparent 1px)",
					backgroundSize: "20px 20px",
				}}
			>
				<svg
					aria-hidden
					className="pointer-events-none absolute inset-0 hidden size-full sm:block"
					preserveAspectRatio="none"
					viewBox="0 0 100 100"
				>
					<path
						d="M30 26 C 30 50, 70 40, 70 60"
						fill="none"
						stroke="#ff7a00"
						strokeOpacity="0.45"
						strokeWidth="0.4"
						strokeDasharray="1.5 1.5"
						vectorEffect="non-scaling-stroke"
					/>
					<path
						d="M30 26 C 30 60, 30 70, 30 80"
						fill="none"
						stroke="#ff7a00"
						strokeOpacity="0.45"
						strokeWidth="0.4"
						strokeDasharray="1.5 1.5"
						vectorEffect="non-scaling-stroke"
					/>
				</svg>
				<ServiceNode
					icon={Globe}
					name="boutique-web"
					detail={`En ligne · ${sampleHost}`}
					className="w-full sm:w-72"
				/>
				<ServiceNode
					icon={Database}
					name="PostgreSQL"
					detail="En ligne · volume 10 Go"
					className="w-full sm:ml-auto sm:w-64"
				/>
				<ServiceNode
					icon={Activity}
					name="Redis"
					detail="En ligne · réseau privé"
					className="w-full sm:w-60"
				/>
			</div>
			<div className="border-t border-white/10 bg-black/20 p-5 font-mono text-xs lg:border-t-0 lg:border-l">
				<p className="mb-3 flex items-center gap-2 font-sans text-sm font-semibold text-white">
					Déploiement #42
					<span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
						Réussi
					</span>
				</p>
				<ul className="flex flex-col gap-2">
					{LOG_LINES.map((line) => (
						<li key={line.time} className="flex gap-3">
							<span className="text-[#8796ab]">{line.time}</span>
							<span
								className={
									line.tone === "ok" ? "text-emerald-300" : "text-[#b7c2d0]"
								}
							>
								{line.text}
							</span>
						</li>
					))}
				</ul>
			</div>
		</div>
	</figure>
);
