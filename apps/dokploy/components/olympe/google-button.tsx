import { useState } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

const GoogleMark = () => (
	<svg aria-hidden viewBox="0 0 24 24" className="size-4">
		<path
			fill="#4285F4"
			d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.81Z"
		/>
		<path
			fill="#34A853"
			d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.88-3.01c-1.07.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.72-4.95H1.27v3.11A11.99 11.99 0 0 0 12 24Z"
		/>
		<path
			fill="#FBBC05"
			d="M5.28 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.28V6.61H1.27A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.27 5.39l4.01-3.11Z"
		/>
		<path
			fill="#EA4335"
			d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.69 1.27 6.61l4.01 3.11C6.22 6.88 8.87 4.77 12 4.77Z"
		/>
	</svg>
);

export const GoogleButton = ({
	termsUrl,
	privacyUrl,
	showConsent,
}: {
	termsUrl?: string | null;
	privacyUrl?: string | null;
	showConsent: boolean;
}) => {
	const [loading, setLoading] = useState(false);
	const [failed, setFailed] = useState(false);

	const start = async () => {
		setFailed(false);
		setLoading(true);
		const { error } = await authClient.signIn.social({
			provider: "google",
			callbackURL: "/dashboard/home",
			newUserCallbackURL: "/dashboard/home",
			errorCallbackURL: "/",
		});
		if (error) {
			setLoading(false);
			setFailed(true);
		}
	};

	return (
		<div className="flex flex-col gap-2" data-no-translate>
			<Button
				type="button"
				variant="outline"
				className="w-full gap-2"
				onClick={start}
				isLoading={loading}
			>
				{!loading && <GoogleMark />}
				Continuer avec Google
			</Button>
			{failed && (
				<p className="text-sm text-destructive" role="alert">
					Impossible de joindre Google pour le moment, réessayez.
				</p>
			)}
			{showConsent && (
				<p className="text-center text-xs text-muted-foreground">
					Si vous n'avez pas encore de compte, continuer avec Google crée votre
					espace et vaut acceptation des{" "}
					<Consent href={termsUrl}>conditions d'utilisation</Consent> et de la{" "}
					<Consent href={privacyUrl}>politique de confidentialité</Consent>.
				</p>
			)}
		</div>
	);
};

const Consent = ({
	href,
	children,
}: {
	href?: string | null;
	children: string;
}) =>
	href ? (
		<a href={href} target="_blank" rel="noreferrer" className="underline">
			{children}
		</a>
	) : (
		<>{children}</>
	);

export const OrDivider = ({ label }: { label: string }) => (
	<div
		className="flex items-center gap-3 text-xs text-muted-foreground"
		data-no-translate
	>
		<span className="h-px flex-1 bg-border" />
		{label}
		<span className="h-px flex-1 bg-border" />
	</div>
);
