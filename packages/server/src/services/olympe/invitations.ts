import { sendEmail } from "@dokploy/server/verification/send-verification-email";
import { escapeHtml, originOf, renderOlympeEmail } from "./email-layout";

const ROLE_LABELS: Record<string, string> = {
	admin: "administrateur",
	member: "membre",
};

// The space name, the inviter's name and project names are typed by clients:
// they are escaped before going into the HTML.
export const invitationEmail = ({
	organizationName,
	inviterName,
	role,
	link,
	projectNames = [],
}: {
	organizationName: string;
	inviterName: string;
	role: string;
	link: string;
	projectNames?: string[];
}) => {
	const space = escapeHtml(organizationName);
	const inviter = escapeHtml(inviterName);
	const roleLabel = ROLE_LABELS[role] ?? "membre";
	const projects =
		projectNames.length > 0
			? `<p style="margin:0 0 12px;">Vous aurez accès ${projectNames.length > 1 ? "aux projets" : "au projet"} : ${projectNames.map((name) => `<strong>${escapeHtml(name)}</strong>`).join(", ")}.</p>`
			: "";
	return {
		subject: `Olympe — invitation à rejoindre ${organizationName}`,
		html: renderOlympeEmail({
			baseUrl: originOf(link),
			title: "Vous êtes invité sur Olympe",
			preheader: `${inviterName} vous invite à rejoindre ${organizationName}.`,
			body: `<p style="margin:0 0 12px;">Bonjour,</p>
<p style="margin:0 0 12px;">${inviter} vous invite à rejoindre l'espace <strong>${space}</strong> sur Olympe, en tant que ${roleLabel}.</p>
${projects}<p style="margin:0;">Si vous avez déjà un compte Olympe, connectez-vous avec cette adresse e-mail pour accepter ; sinon, vous pourrez créer votre compte depuis le lien.</p>`,
			action: { label: "Accepter l'invitation", url: link },
			note: "Ce lien est valable 48 heures. Si vous ne connaissez pas cette personne, ignorez ce message.",
		}),
	};
};

export const sendOlympeInvitationEmail = async (input: {
	email: string;
	organizationName: string;
	inviterName: string;
	role: string;
	link: string;
	projectNames?: string[];
}) => {
	const { subject, html } = invitationEmail(input);
	await sendEmail({ email: input.email, subject, text: html });
};
