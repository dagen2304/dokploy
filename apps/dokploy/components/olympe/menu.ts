import {
	Building2,
	CreditCard,
	type LucideIcon,
	SlidersHorizontal,
} from "lucide-react";

// Pages that act on the shared server: clients of a multi-tenant Olympe never
// see them (the API refuses them anyway).
export const CLIENT_HIDDEN_URLS = new Set([
	"/dashboard/monitoring",
	"/dashboard/sandboxes",
	"/dashboard/traefik",
	"/dashboard/docker",
	"/dashboard/requests",
	"/dashboard/settings/server",
	"/dashboard/settings/deployments",
	"/dashboard/settings/audit-logs",
	"/dashboard/settings/dns",
	"/dashboard/settings/certificates",
	"/dashboard/settings/billing",
	"/dashboard/settings/license",
	"/dashboard/settings/sso",
	"/dashboard/settings/whitelabeling",
	"/dashboard/settings/cluster",
]);

// What a client looks for most; every other client setting is folded into
// a collapsed "Advanced" group so the menu fits on one screen.
export const CLIENT_ESSENTIAL_URLS = new Set([
	"/dashboard/settings/profile",
	"/dashboard/settings/users",
	"/dashboard/settings/notifications",
]);

type MenuItem = {
	url?: string;
	title?: string;
	isSingle?: boolean;
	items?: { url: string }[];
};

type OlympeMe =
	| { multiTenant: boolean; isOperator: boolean; tenant: unknown }
	| undefined;

export const OLYMPE_BILLING_ITEM = {
	isSingle: true as const,
	title: "Billing",
	url: "/dashboard/billing",
	icon: CreditCard as LucideIcon,
};

export const OLYMPE_OPERATOR_ITEM = {
	isSingle: true as const,
	title: "Olympe clients",
	url: "/dashboard/olympe",
	icon: Building2 as LucideIcon,
};

export const applyOlympeMenu = <T extends MenuItem>(
	items: T[],
	me: OlympeMe,
	extra: T[] = [],
): T[] => {
	if (!me?.multiTenant) return items;
	if (!me.tenant) return [...extra, ...items];
	const visible = items
		.filter((item) => !item.url || !CLIENT_HIDDEN_URLS.has(item.url))
		.map((item) =>
			item.items
				? {
						...item,
						items: item.items.filter((sub) => !CLIENT_HIDDEN_URLS.has(sub.url)),
					}
				: item,
		);
	return [...extra, ...groupClientSettings(visible)];
};

const groupClientSettings = <T extends MenuItem>(items: T[]): T[] => {
	const isSetting = (item: T) => item.url?.startsWith("/dashboard/settings/");
	if (!items.some(isSetting)) return items;
	const essential = items.filter(
		(item) => !isSetting(item) || CLIENT_ESSENTIAL_URLS.has(item.url ?? ""),
	);
	const advanced = items.filter(
		(item) => isSetting(item) && !CLIENT_ESSENTIAL_URLS.has(item.url ?? ""),
	);
	if (advanced.length === 0) return essential;
	const group = {
		isSingle: false,
		title: "Advanced",
		icon: SlidersHorizontal,
		items: advanced,
	} as unknown as T;
	return [...essential, group];
};

// Support goes to KTC, not to Dokploy's community Discord: by e-mail when
// OLYMPE_CONTACT_EMAIL is set, otherwise the entry is hidden.
export const withOlympeSupport = <T extends { name: string; url: string }>(
	items: T[],
	contactEmail?: string | null,
): T[] =>
	items.flatMap((item) => {
		if (item.name !== "Support") return [item];
		return contactEmail ? [{ ...item, url: `mailto:${contactEmail}` }] : [];
	});
