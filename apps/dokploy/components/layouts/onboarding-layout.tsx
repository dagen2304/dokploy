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
		<div className="container relative min-h-svh flex-col items-center justify-center flex lg:max-w-none lg:grid lg:grid-cols-2 lg:px-0 w-full">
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
			<div className="flex min-h-svh w-full flex-col">
				<div className="flex w-full flex-1 flex-col justify-center space-y-6 max-w-lg mx-auto py-8">
					{children}
				</div>
			</div>
		</div>
	);
};
