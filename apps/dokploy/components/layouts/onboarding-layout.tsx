import Link from "next/link";
import type React from "react";
import { BRAND_DESCRIPTION, BRAND_NAME } from "@/lib/brand";
import { useWhitelabelingPublic } from "@/utils/hooks/use-whitelabeling";
import { BrandPanel } from "../olympe/brand-panel";
import { Logo } from "../shared/logo";

interface Props {
	children: React.ReactNode;
	/** Replaces the Olympe brand panel with a custom one (desktop only). */
	leftPanel?: React.ReactNode;
}
export const OnboardingLayout = ({ children, leftPanel }: Props) => {
	const { config: whitelabeling } = useWhitelabelingPublic();
	const appName = whitelabeling?.appName || BRAND_NAME;
	const appDescription = whitelabeling?.appDescription || BRAND_DESCRIPTION;
	const logoUrl =
		whitelabeling?.loginLogoUrl || whitelabeling?.logoUrl || undefined;
	const logoLightUrl =
		whitelabeling?.loginLogoLightUrl ||
		whitelabeling?.logoLightUrl ||
		undefined;

	return (
		<div className="olympe-auth relative flex min-h-svh w-full flex-col items-center justify-center bg-background lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
			{leftPanel ? (
				<div className="relative hidden h-full flex-col  p-10 text-primary dark:border-r lg:flex">
					<div className="absolute inset-0 bg-muted" />
					<Link
						href="/"
						className="relative z-20 flex items-center text-lg font-medium gap-4  text-primary"
					>
						<Logo
							className="size-10"
							logoUrl={logoUrl}
							logoLightUrl={logoLightUrl}
						/>
						{appName}
					</Link>
					<div className="relative z-20 mt-auto">{leftPanel}</div>
				</div>
			) : (
				<BrandPanel
					appName={appName}
					headline={appDescription}
					logoUrl={logoUrl}
				/>
			)}
			<div className="relative z-10 flex min-h-svh w-full flex-col bg-background px-6 lg:-ml-8 lg:w-[calc(100%+2rem)] lg:rounded-l-[2rem] lg:shadow-[-24px_0_60px_-20px_rgba(7,19,41,0.45)]">
				<main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center space-y-6 py-10">
					{children}
				</main>
			</div>
		</div>
	);
};
