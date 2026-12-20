import { sendEmail } from "@dokploy/server/verification/send-verification-email";

const escapeHtml = (value: string) =>
	value
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#39;");

const ROLE_LABELS: Record<string, string> = {
	admin: "administrateur",
	member: "membre",
};

// The space name and the inviter's name are typed by clients: they are
// escaped before going into the HTML body sent from the platform address.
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
	return {
		subject: `Olympe — invitation à rejoindre ${organizationName}`,
		html: `<p>Bonjour,</p>
<p>${inviter} vous invite à rejoindre l'espace <strong>${space}</strong> sur Olympe, en tant que ${roleLabel}.</p>
${
	projectNames.length > 0
		? `<p>Vous aurez accès ${projectNames.length > 1 ? "aux projets" : "au projet"} : ${projectNames.map((name) => `<strong>${escapeHtml(name)}</strong>`).join(", ")}.</p>`
		: ""
}
<p><a href="${escapeHtml(link)}">Accepter l'invitation</a></p>
<p>Ce lien est valable 48 heures. Si vous avez déjà un compte Olympe, connectez-vous avec la même adresse e-mail pour accepter ; sinon, vous pourrez créer votre compte depuis ce lien.</p>
<p>Si vous ne connaissez pas cette personne, ignorez ce message.</p>`,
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
