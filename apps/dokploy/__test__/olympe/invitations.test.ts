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
		expect(html).toContain(
			'<a href="https://panel.ktc-org.com/invitation?token=abc">Accepter l\'invitation</a>',
		);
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
		expect(html).not.toContain("<img");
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
