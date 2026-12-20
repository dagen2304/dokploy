import { db } from "@dokploy/server/db";
import { member, olympeSignup, organization } from "@dokploy/server/db/schema";
import { sendEmail } from "@dokploy/server/verification/send-verification-email";
import { and, count, eq, gte } from "drizzle-orm";
import { getOlympeConfig } from "./config";
import { escapeHtml, originOf, renderOlympeEmail } from "./email-layout";
import { ensureTenantNetwork } from "./network";
import { SIGNUP_REFUSALS } from "./signup-messages";
import { getTenant } from "./tenants";

const DISPOSABLE_DOMAINS = [
	"mailinator.com",
	"yopmail.com",
	"yopmail.fr",
	"guerrillamail.com",
	"sharklasers.com",
	"10minutemail.com",
	"temp-mail.org",
	"tempmail.com",
	"tempmail.net",
	"trashmail.com",
	"getnada.com",
	"dispostable.com",
	"maildrop.cc",
	"mohmal.com",
	"throwawaymail.com",
	"fakeinbox.com",
	"mintemail.com",
	"emailondeck.com",
];

// Traefik overwrites X-Real-Ip and X-Forwarded-For with the socket address of
// untrusted clients, so these are the headers a visitor cannot choose.
export const clientIpFrom = (
	headers?: Headers | null,
	trustCloudflare = getOlympeConfig().trustCloudflareIp,
) => {
	if (!headers) return "unknown";
	const cloudflare = trustCloudflare ? headers.get("cf-connecting-ip") : null;
	return (
		cloudflare ??
		headers.get("x-real-ip") ??
		headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
		"unknown"
	);
};

export const isDisposableEmail = (email: string, extra: string[] = []) => {
	const domain = email.split("@")[1]?.trim().toLowerCase() ?? "";
	return [...DISPOSABLE_DOMAINS, ...extra].some(
		(blocked) => domain === blocked || domain.endsWith(`.${blocked}`),
	);
};

const verifyTurnstile = async (token: string | null, ip: string) => {
	const { turnstileSecretKey } = getOlympeConfig();
	if (!turnstileSecretKey) return true;
	if (!token) return false;
	try {
		const response = await fetch(
			"https://challenges.cloudflare.com/turnstile/v0/siteverify",
			{
				method: "POST",
				headers: { "content-type": "application/x-www-form-urlencoded" },
				body: new URLSearchParams({
					secret: turnstileSecretKey,
					response: token,
					...(ip !== "unknown" ? { remoteip: ip } : {}),
				}),
			},
		);
		const result = (await response.json()) as { success?: boolean };
		return result.success === true;
	} catch (error) {
		console.error("[olympe] turnstile", error);
		return false;
	}
};

// Returns the refusal message, or null when the self-service sign-up may go on.
export const checkSelfSignup = async (
	email: string,
	headers?: Headers | null,
	// The Google redirect cannot carry a Turnstile token; Google's own
	// account checks stand in for it.
	options: { viaOAuth?: boolean } = {},
): Promise<string | null> => {
	const config = getOlympeConfig();
	if (!config.publicSignup) return SIGNUP_REFUSALS.closed;
	if (isDisposableEmail(email, config.blockedEmailDomains)) {
		return SIGNUP_REFUSALS.disposable;
	}
	const ip = clientIpFrom(headers);
	if (
		!options.viaOAuth &&
		!(await verifyTurnstile(headers?.get("x-turnstile-token") ?? null, ip))
	) {
		return SIGNUP_REFUSALS.captcha;
	}
	if (ip !== "unknown" && config.signupsPerIpPerDay > 0) {
		const [row] = await db
			.select({ value: count() })
			.from(olympeSignup)
			.where(
				and(
					eq(olympeSignup.ip, ip),
					gte(
						olympeSignup.createdAt,
						new Date(Date.now() - 24 * 60 * 60 * 1000),
					),
				),
			);
		if (Number(row?.value ?? 0) >= config.signupsPerIpPerDay) {
			return SIGNUP_REFUSALS.tooMany;
		}
	}
	return null;
};

export const isSelfSignupRequest = (
	context:
		| {
				path?: string;
				request?: { headers?: Headers } | null;
		  }
		| null
		| undefined,
) =>
	getOlympeConfig().publicSignup &&
	!context?.path?.includes("/sso") &&
	!context?.path?.includes("/scim") &&
	!context?.request?.headers?.get("x-dokploy-token");

// Creates the client's own organization, plan and network right after sign-up.
export const createClientSpace = async (
	user: { id: string; name?: string | null; email: string },
	headers?: Headers | null,
) => {
	const firstName = user.name?.trim() || user.email.split("@")[0] || "client";
	const created = await db.transaction(async (tx) => {
		const [org] = await tx
			.insert(organization)
			.values({
				name: `Espace de ${firstName}`,
				ownerId: user.id,
				createdAt: new Date(),
			})
			.returning();
		if (!org) throw new Error("Organisation non créée");
		await tx.insert(member).values({
			userId: user.id,
			organizationId: org.id,
			role: "owner",
			createdAt: new Date(),
			isDefault: true,
		});
		await tx.insert(olympeSignup).values({
			email: user.email,
			ip: clientIpFrom(headers),
		});
		return org;
	});

	await getTenant(created.id);
	ensureTenantNetwork(created.id).catch((error) =>
		console.error("[olympe] tenant network", error),
	);
	return created;
};

export const sendOlympeVerificationEmail = async (
	user: { name?: string | null; email: string },
	url: string,
) => {
	const name = escapeHtml(user.name?.trim() || "");
	await sendEmail({
		email: user.email,
		subject: "Olympe — confirmez votre adresse e-mail",
		text: renderOlympeEmail({
			baseUrl: originOf(url),
			title: "Confirmez votre adresse e-mail",
			preheader: "Une dernière étape avant de déployer vos applications.",
			body: `<p style="margin:0 0 12px;">Bonjour ${name},</p>
<p style="margin:0;">Bienvenue sur Olympe ! Confirmez votre adresse e-mail pour pouvoir déployer vos applications.</p>`,
			action: { label: "Confirmer mon adresse", url },
			note: "Si vous n'avez pas créé de compte, ignorez ce message.",
		}),
	});
};

export const sendOlympePasswordResetEmail = async (
	user: { name?: string | null; email: string },
	url: string,
) => {
	const name = escapeHtml(user.name?.trim() || "");
	await sendEmail({
		email: user.email,
		subject: "Olympe — réinitialisation de votre mot de passe",
		text: renderOlympeEmail({
			baseUrl: originOf(url),
			title: "Choisissez un nouveau mot de passe",
			body: `<p style="margin:0 0 12px;">Bonjour ${name},</p>
<p style="margin:0;">Vous avez demandé à réinitialiser le mot de passe de votre compte Olympe.</p>`,
			action: { label: "Choisir un nouveau mot de passe", url },
			note: "Ce lien est valable une heure. Si vous n'êtes pas à l'origine de cette demande, ignorez ce message : votre mot de passe actuel reste valable.",
		}),
	});
};

export const hasSelfSignedUp = async (email: string) =>
	Boolean(
		await db.query.olympeSignup.findFirst({
			where: eq(olympeSignup.email, email),
		}),
	);
