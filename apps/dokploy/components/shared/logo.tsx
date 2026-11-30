import { useTheme } from "next-themes";
import { useId } from "react";
import { cn } from "@/lib/utils";

interface Props {
	className?: string;
	logoUrl?: string;
	logoLightUrl?: string;
	/** Single colour (currentColor), for places where orange would clash. */
	mono?: boolean;
}

// The "O" of Olympe, with the summit breaking through its top. Ring and back
// peak follow currentColor, so the mark works on light and dark surfaces.
export const LogoMark = ({
	className,
	mono = false,
}: {
	className?: string;
	mono?: boolean;
}) => {
	const clipId = `olympe-o-${useId().replace(/:/g, "")}`;
	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			viewBox="0 0 64 64"
			className={cn("text-foreground", className)}
			role="img"
			aria-label="Olympe"
		>
			<defs>
				<clipPath id={clipId}>
					<circle cx="32" cy="32" r="19" />
					<rect x="25" y="0" width="14" height="20" />
				</clipPath>
			</defs>
			<g clipPath={`url(#${clipId})`}>
				<path
					d="M8 52 L32 7 L56 52 Z"
					fill={mono ? "currentColor" : "#FF7A00"}
				/>
				<path
					d="M24 52 L40 24 L60 52 Z"
					fill="currentColor"
					opacity={mono ? 0.55 : 1}
				/>
			</g>
			<path
				d="M25.2 11.1 A22 22 0 1 0 38.8 11.1"
				fill="none"
				stroke="currentColor"
				strokeWidth="6"
				strokeLinecap="round"
			/>
		</svg>
	);
};

export const Logo = ({
	className = "size-14",
	logoUrl,
	logoLightUrl,
	mono,
}: Props) => {
	const { resolvedTheme } = useTheme();
	const effectiveUrl =
		resolvedTheme === "light" && logoLightUrl ? logoLightUrl : logoUrl;

	if (effectiveUrl) {
		return (
			<img
				src={effectiveUrl}
				alt="Organization Logo"
				className={cn(className, "object-contain rounded-sm")}
			/>
		);
	}

	return <LogoMark className={className} mono={mono} />;
};
