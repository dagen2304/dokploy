// No imports on purpose: the login page reads these on the client to show
// why a Google sign-up was refused.
export const SIGNUP_REFUSALS = {
	closed: "Les inscriptions sont fermées.",
	disposable: "Les adresses e-mail jetables ne sont pas acceptées.",
	captcha: "La vérification anti-robot a échoué, réessayez.",
	tooMany:
		"Trop d'inscriptions depuis cette connexion aujourd'hui, réessayez demain.",
} as const;

// better-auth sends a refused OAuth sign-up back as `?error=<message>` with
// spaces turned into underscores.
export const signupRefusalFromQuery = (raw: string): string | null => {
	const restored = raw.replace(/[+_]/g, " ").trim();
	return (
		Object.values(SIGNUP_REFUSALS).find((message) => message === restored) ??
		null
	);
};

export const isOAuthCallbackPath = (path: string | undefined | null) =>
	Boolean(
		path &&
			(path.startsWith("/callback/") || path.startsWith("/oauth2/callback/")),
	);
