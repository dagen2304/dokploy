import { renderOlympeEmail } from "@dokploy/server/services/olympe/email-layout";
import { evaluateTenantRequest } from "@dokploy/server/services/olympe/guard";
import { invitationEmail } from "@dokploy/server/services/olympe/invitations";
import { needsProjectMemberSync } from "@dokploy/server/services/olympe/project-members";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("invitation email", () => {
	it("names the space, the inviter and the role in French", () => {
		const { subject, html } = invitationEmail({
			organizationName: "Espace de Awa",
			inviterName: "Awa",
			role: "admin",
			link: "https://panel.ktc-org.com/invitation?token=abc",
		});
		expect(subject).toBe("Olympe — invitation à rejoindre Espace de Awa");
		expect(html).toContain(
			"Awa vous invite à rejoindre l'espace <strong>Espace de Awa</strong> sur Olympe, en tant que administrateur.",
		);
		expect(html).toMatch(
			/<a href="https:\/\/panel\.ktc-org\.com\/invitation\?token=abc"[^>]*>Accepter l&#39;invitation<\/a>/,
		);
		expect(html).toContain('src="https://panel.ktc-org.com/olympe-logo.png"');
		expect(html).toContain("valable 48 heures");
		expect(html).not.toContain("Dokploy");
	});

	it("escapes what the client typed", () => {
		const { html } = invitationEmail({
			organizationName: '<img src=x onerror="alert(1)">',
			inviterName: "<script>bad()</script>",
			role: "member",
			link: "https://panel.ktc-org.com/invitation?token=abc",
		});
		expect(html).not.toContain("<img src=x");
		expect(html).not.toContain("<script>");
		expect(html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
		expect(html).toContain("en tant que membre");
	});
});

describe("member creation by clients", () => {
	beforeEach(() => {
		vi.stubEnv("OLYMPE_OPERATOR_ORG_ID", "operator-org");
	});
	afterEach(() => {
		vi.unstubAllEnvs();
	});

	it("refuses accounts created with a password chosen by the client", async () => {
		await expect(
			evaluateTenantRequest({
				organizationId: "client-org",
				path: "user.createUserWithCredentials",
				type: "mutation",
				input: {
					email: "someone@example.com",
					password: "chosen-by-client",
					role: "member",
				},
			}),
		).rejects.toMatchObject({ code: "FORBIDDEN" });
	});

	it("still lets the operator use it", async () => {
		await expect(
			evaluateTenantRequest({
				organizationId: "operator-org",
				path: "user.createUserWithCredentials",
				type: "mutation",
				input: {},
			}),
		).resolves.toBeUndefined();
	});
});

describe("project-scoped invitations", () => {
	it("lists the invited projects in the email", () => {
		const { html } = invitationEmail({
			organizationName: "Espace de Awa",
			inviterName: "Awa",
			role: "member",
			link: "https://panel.ktc-org.com/invitation?token=abc",
			projectNames: ["Boutique", "<Blog>"],
		});
		expect(html).toContain(
			"Vous aurez accès aux projets : <strong>Boutique</strong>, <strong>&lt;Blog&gt;</strong>.",
		);
	});

	it("resyncs project members after anything that adds content or changes grants", () => {
		for (const path of [
			"application.create",
			"compose.create",
			"compose.deployTemplate",
			"postgres.create",
			"environment.create",
			"environment.duplicate",
			"project.duplicate",
			"projectExportImport.import",
			"user.assignPermissions",
		]) {
			expect(needsProjectMemberSync(path)).toBe(true);
		}
		for (const path of [
			"application.deploy",
			"application.update",
			"domain.create",
			"user.update",
		]) {
			expect(needsProjectMemberSync(path)).toBe(false);
		}
	});
});

describe("Olympe email layout", () => {
	it("carries the brand and escapes the title, note and link", () => {
		const html = renderOlympeEmail({
			baseUrl: "https://panel.ktc-org.com/",
			title: "Échéance <dépassée>",
			body: "<p>corps</p>",
			action: { label: "Payer", url: 'https://panel.ktc-org.com/x?a="b"' },
			note: "<i>note</i>",
		});
		expect(html).toContain('<html lang="fr">');
		expect(html).toContain("https://panel.ktc-org.com/olympe-logo.png");
		expect(html).toContain("border-top:4px solid #FF7A00");
		expect(html).toContain("Échéance &lt;dépassée&gt;");
		expect(html).toContain("&lt;i&gt;note&lt;/i&gt;");
		expect(html).toContain(
			'href="https://panel.ktc-org.com/x?a=&quot;b&quot;"',
		);
		expect(html).toContain("<p>corps</p>");
		expect(html).not.toMatch(/dokploy/i);
	});
});
