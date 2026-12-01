import { getOlympeConfig } from "@dokploy/server/services/olympe/config";
import {
	landingRouteFor,
	landingTraefikConfig,
} from "@dokploy/server/services/olympe/landing";
import {
	isOAuthCallbackPath,
	SIGNUP_REFUSALS,
	signupRefusalFromQuery,
} from "@dokploy/server/services/olympe/signup-messages";
import { describe, expect, it } from "vitest";

const LANDING = "olympe.ktc-org.com";

describe("landingRouteFor", () => {
	it("ignores every other host", () => {
		expect(landingRouteFor("panel.ktc-org.com", "/", LANDING)).toBeNull();
		expect(landingRouteFor(LANDING, "/", null)).toBeNull();
	});

	it("serves the landing page on the root, with or without query or port", () => {
		expect(landingRouteFor(LANDING, "/", LANDING)).toBe("landing");
		expect(landingRouteFor("Olympe.KTC-org.com:443", "/?utm=x", LANDING)).toBe(
			"landing",
		);
	});

	it("lets the page's own assets through", () => {
		for (const url of [
			"/_next/static/chunks/main.js",
			"/api/trpc/settings.isCloud?batch=1",
			"/og.png",
			"/icon.svg",
			"/favicon.ico",
		]) {
			expect(landingRouteFor(LANDING, url, LANDING)).toBe("asset");
		}
	});

	it("sends the panel's pages and auth endpoints back to the panel", () => {
		for (const url of [
			"/dashboard/home",
			"/signup",
			"/api/auth/sign-in/email",
			"/api/auth/callback/google",
			"/vitrine",
			"/static/../secret.png",
		]) {
			expect(landingRouteFor(LANDING, url, LANDING)).toBe("redirect");
		}
	});
});

describe("landingTraefikConfig", () => {
	it("routes the domain to the panel with HTTPS", () => {
		const config = landingTraefikConfig(LANDING);
		const secure = config.http?.routers?.["olympe-landing-router-secure"];
		expect(secure?.rule).toBe("Host(`olympe.ktc-org.com`)");
		expect(secure?.tls).toEqual({ certResolver: "letsencrypt" });
		expect(
			config.http?.routers?.["olympe-landing-router"]?.middlewares,
		).toEqual(["redirect-to-https"]);
	});
});

describe("Olympe config", () => {
	it("normalises the landing host and protects it from client domains", () => {
		const config = getOlympeConfig({
			OLYMPE_OPERATOR_ORG_ID: "org",
			OLYMPE_PROTECTED_DOMAINS: "panel.example.com",
			OLYMPE_LANDING_HOST: "https://Olympe.Example.com/",
		});
		expect(config.landingHost).toBe("olympe.example.com");
		expect(config.protectedDomains).toContain("olympe.example.com");
	});

	it("only offers Google when both credentials are set", () => {
		expect(getOlympeConfig({ GOOGLE_CLIENT_ID: "id" }).googleSignIn).toBe(
			false,
		);
		expect(
			getOlympeConfig({ GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "s" })
				.googleSignIn,
		).toBe(true);
	});
});

describe("Google sign-up", () => {
	it("recognises the OAuth callback paths only", () => {
		expect(isOAuthCallbackPath("/callback/:id")).toBe(true);
		expect(isOAuthCallbackPath("/callback/google")).toBe(true);
		expect(isOAuthCallbackPath("/sign-up/email")).toBe(false);
		expect(isOAuthCallbackPath("/sso/callback/x")).toBe(false);
		expect(isOAuthCallbackPath(undefined)).toBe(false);
	});

	it("restores a refusal sent back in the error query", () => {
		const query = SIGNUP_REFUSALS.tooMany.split(" ").join("_");
		expect(signupRefusalFromQuery(query)).toBe(SIGNUP_REFUSALS.tooMany);
		expect(signupRefusalFromQuery("invalid_code")).toBeNull();
	});
});
