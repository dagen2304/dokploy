// Olympe (KTC fork): many Dokploy controls are icon-only or have a visual
// label that is not tied to the field. Like the translation, the fix is
// applied to the rendered DOM so upstream components stay untouched.

const ICON_LABELS: Record<string, string> = {
	bell: "Notifications",
	"square-pen": "Modifier",
	pencil: "Modifier",
	"pen-line": "Modifier",
	"arrow-right-left": "Transférer vers un autre serveur",
	trash: "Supprimer",
	trash2: "Supprimer",
	"trash-2": "Supprimer",
	eye: "Afficher le mot de passe",
	"eye-off": "Masquer le mot de passe",
	"square-terminal": "Ouvrir le terminal",
	terminal: "Ouvrir le terminal",
	x: "Fermer",
	ellipsis: "Plus d'actions",
	"more-horizontal": "Plus d'actions",
	"ellipsis-vertical": "Plus d'actions",
	"more-vertical": "Plus d'actions",
	"chevrons-up-down": "Changer d'espace",
	"panel-left": "Afficher ou masquer le menu",
	copy: "Copier",
	clipboard: "Copier",
	"refresh-cw": "Actualiser",
	"rotate-cw": "Actualiser",
	"external-link": "Ouvrir dans un nouvel onglet",
	settings: "Réglages",
	search: "Rechercher",
	plus: "Ajouter",
	download: "Télécharger",
	"log-out": "Se déconnecter",
	info: "Informations",
	"circle-help": "Aide",
	"help-circle": "Aide",
};

const CONTROLS = "button, [role='button'], a[href]";
const FIELDS =
	"input:not([type='hidden']):not([type='radio']), textarea, select, [role='combobox'], [role='checkbox'], [role='radio']";

const hasName = (element: Element) =>
	!!(
		element.getAttribute("aria-label")?.trim() ||
		element.getAttribute("aria-labelledby") ||
		element.getAttribute("title")?.trim() ||
		element.textContent?.trim() ||
		element.querySelector("img[alt]:not([alt=''])")
	);

const iconName = (element: Element) => {
	const svg = element.querySelector("svg");
	if (!svg) return null;
	for (const name of svg.classList) {
		if (name.startsWith("lucide-")) return name.slice("lucide-".length);
	}
	return null;
};

// A <label> written next to a field without htmlFor: the closest one that
// comes before the field within a few levels of nesting.
const nearbyLabel = (field: Element) => {
	let node: Element | null = field;
	for (let depth = 0; node && depth < 4; depth++) {
		let sibling = node.previousElementSibling;
		while (sibling) {
			const label =
				sibling.tagName === "LABEL" ? sibling : sibling.querySelector("label");
			const text = label?.textContent?.trim();
			if (label && text && !label.getAttribute("for")) return text;
			sibling = sibling.previousElementSibling;
		}
		node = node.parentElement;
	}
	return null;
};

const forLabel = (field: Element) =>
	field.id
		? document
				.querySelector(`label[for="${CSS.escape(field.id)}"]`)
				?.textContent?.trim() || null
		: null;

const isLabelled = (field: Element) => {
	if (field.getAttribute("aria-label") || field.getAttribute("aria-labelledby"))
		return true;
	if (field.closest("label")?.textContent?.trim()) return true;
	// Buttons acting as fields (select, checkbox, radio) are not named by
	// <label for>: they get an aria-label below.
	return field.tagName !== "BUTTON" && !!forLabel(field);
};

const labelControl = (element: Element) => {
	if (hasName(element)) return;
	const label = ICON_LABELS[iconName(element) ?? ""];
	if (label) element.setAttribute("aria-label", label);
};

const RADIO_VALUES: Record<string, string> = {
	upload: "Téléverser une image",
	color: "Couleur personnalisée",
};

const labelField = (field: Element) => {
	if (isLabelled(field)) return;
	if (field.getAttribute("role") === "radio") {
		const label =
			forLabel(field) ?? RADIO_VALUES[field.getAttribute("value") ?? ""];
		if (label) field.setAttribute("aria-label", label);
		return;
	}
	if (field.getAttribute("type") === "color") {
		field.setAttribute("aria-label", "Couleur");
		return;
	}
	if (field.getAttribute("role") === "checkbox" && !forLabel(field)) {
		const text = field.parentElement?.textContent?.trim();
		field.setAttribute(
			"aria-label",
			text && text.length <= 40 ? text : "Sélectionner",
		);
		return;
	}
	const label =
		forLabel(field) ??
		nearbyLabel(field) ??
		(field.getAttribute("role") === "combobox"
			? field.textContent?.trim() || null
			: null);
	if (label) field.setAttribute("aria-label", label);
};

export const labelUnnamedControls = (root: Element) => {
	try {
		labelTree(root);
	} catch {
		// Labelling is a best effort: it must never stop the translation.
	}
};

const labelTree = (root: Element) => {
	if (root.matches(CONTROLS)) labelControl(root);
	if (root.matches(FIELDS)) labelField(root);
	for (const element of root.querySelectorAll(CONTROLS)) labelControl(element);
	for (const field of root.querySelectorAll(FIELDS)) labelField(field);
};

const HEADING_ID = "olympe-page-title";

const TITLE_KINDS: Record<string, string> = {
	Application: "Application",
	Compose: "Compose",
	Database: "Base de données",
	Environment: "Environnement",
	Project: "Projet",
};

// Dokploy pages title their cards with <div>s: screen-reader users get no
// level-one heading. The document title (set on every page) fills the gap
// until the page renders a real <h1>.
const updatePageHeading = () => {
	const own = document.getElementById(HEADING_ID);
	if (document.querySelector(`h1:not(#${HEADING_ID})`)) {
		own?.remove();
		return;
	}
	const title = document.title
		.replace(/\s*\|[^|]*$/, "")
		.replace(/^(\w+): /, (prefix, kind: string) =>
			TITLE_KINDS[kind] ? `${TITLE_KINDS[kind]} : ` : prefix,
		)
		.trim();
	const host = document.querySelector("main") ?? document.body;
	if (!title) return;
	const heading = own ?? document.createElement("h1");
	heading.id = HEADING_ID;
	heading.className = "sr-only";
	if (heading.textContent !== title) heading.textContent = title;
	if (heading.parentElement !== host) host.prepend(heading);
};

export const keepPageHeading = () => {
	let scheduled = false;
	const schedule = () => {
		if (scheduled) return;
		scheduled = true;
		requestAnimationFrame(() => {
			scheduled = false;
			updatePageHeading();
		});
	};
	updatePageHeading();
	new MutationObserver(schedule).observe(document.documentElement, {
		childList: true,
		subtree: true,
		characterData: true,
	});
};
