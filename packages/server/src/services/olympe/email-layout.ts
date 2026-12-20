export const escapeHtml = (value: string) =>
	value
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#39;");

const NAVY = "#071329";
const ORANGE = "#FF7A00";
const TEXT = "#334155";
const MUTED = "#64748b";
const PAGE = "#f2f5f9";

export type OlympeEmailAction = { label: string; url: string };

// Mail clients ignore <style> blocks and SVG unevenly: everything is inline,
// laid out with tables, and the logo is the hosted PNG of the panel.
export const renderOlympeEmail = ({
	baseUrl,
	title,
	body,
	action,
	note,
	preheader,
}: {
	baseUrl: string;
	title: string;
	/** Trusted HTML: callers escape anything a user typed. */
	body: string;
	action?: OlympeEmailAction;
	note?: string;
	preheader?: string;
}) => {
	const origin = baseUrl.replace(/\/+$/, "");
	const button = action
		? `<tr><td style="padding:8px 0 4px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td bgcolor="${ORANGE}" style="border-radius:10px;">
<a href="${escapeHtml(action.url)}" target="_blank" style="display:inline-block;padding:13px 26px;font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif;font-size:15px;font-weight:700;color:${NAVY};text-decoration:none;border-radius:10px;">${escapeHtml(action.label)}</a>
</td></tr></table>
</td></tr>
<tr><td style="padding:14px 0 0;font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif;font-size:12px;line-height:18px;color:${MUTED};">
Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :<br>
<a href="${escapeHtml(action.url)}" style="color:${MUTED};word-break:break-all;">${escapeHtml(action.url)}</a>
</td></tr>`
		: "";
	return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background:${PAGE};">
${preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</div>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${PAGE}" style="background:${PAGE};">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
<tr><td style="padding:0 4px 18px;">
<a href="${escapeHtml(origin)}" target="_blank" style="text-decoration:none;"><img src="${escapeHtml(origin)}/olympe-logo.png" width="132" height="40" alt="Olympe" style="display:block;border:0;width:132px;height:auto;font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif;font-size:24px;font-weight:700;line-height:40px;color:${NAVY};"></a>
</td></tr>
<tr><td bgcolor="#ffffff" style="background:#ffffff;border-radius:16px;border-top:4px solid ${ORANGE};padding:32px 32px 28px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td style="padding:0 0 14px;font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif;font-size:22px;line-height:30px;font-weight:700;color:${NAVY};">${escapeHtml(title)}</td></tr>
<tr><td style="padding:0 0 18px;font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif;font-size:15px;line-height:24px;color:${TEXT};">${body}</td></tr>
${button}
${note ? `<tr><td style="padding:16px 0 0;font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif;font-size:13px;line-height:20px;color:${MUTED};">${escapeHtml(note)}</td></tr>` : ""}
</table>
</td></tr>
<tr><td style="padding:20px 8px 0;font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif;font-size:12px;line-height:18px;color:${MUTED};text-align:center;">
Olympe · déployez vos applications sans gérer de serveur<br>
<a href="${escapeHtml(origin)}" style="color:${MUTED};">${escapeHtml(origin.replace(/^https?:\/\//, ""))}</a>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
};

export const originOf = (url: string) => {
	try {
		return new URL(url).origin;
	} catch {
		return url;
	}
};
