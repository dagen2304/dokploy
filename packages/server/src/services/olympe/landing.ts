import {
	removeTraefikConfig,
	writeTraefikConfig,
} from "../../utils/traefik/application";
import type { FileConfig } from "../../utils/traefik/file-types";
import { getOlympeConfig } from "./config";

const LANDING_TRAEFIK_FILE = "olympe-landing";
const STATIC_FILE =
	/^\/[\w.-]+\.(?:svg|png|ico|jpe?g|webp|txt|xml|webmanifest)$/;

export type LandingRoute = "landing" | "asset" | "redirect";

const hostOnly = (host: string | undefined) =>
	(host ?? "").trim().toLowerCase().replace(/:\d+$/, "");

// The presentation domain only shows the landing page. Everything the page
// itself needs passes through; any other path belongs to the panel, where
// the session cookies live.
export const landingRouteFor = (
	host: string | undefined,
	url: string | undefined,
	landingHost: string | null,
): LandingRoute | null => {
	if (!landingHost || hostOnly(host) !== landingHost) return null;
	const pathname = (url ?? "/").split("?")[0] || "/";
	if (pathname === "/") return "landing";
	if (
		pathname.startsWith("/_next/") ||
		pathname.startsWith("/api/trpc/") ||
		STATIC_FILE.test(pathname)
	) {
		return "asset";
	}
	return "redirect";
};

export const landingTraefikConfig = (landingHost: string): FileConfig => {
	const rule = `Host(\`${landingHost}\`)`;
	return {
		http: {
			routers: {
				"olympe-landing-router": {
					rule,
					service: "olympe-landing-service",
					entryPoints: ["web"],
					middlewares: ["redirect-to-https"],
				},
				"olympe-landing-router-secure": {
					rule,
					service: "olympe-landing-service",
					entryPoints: ["websecure"],
					tls: { certResolver: "letsencrypt" },
				},
			},
			services: {
				"olympe-landing-service": {
					loadBalancer: {
						servers: [{ url: `http://dokploy:${process.env.PORT || 3000}` }],
						passHostHeader: true,
					},
				},
			},
		},
	};
};

export const syncLandingRouter = async () => {
	const { landingHost } = getOlympeConfig();
	if (landingHost) {
		writeTraefikConfig(landingTraefikConfig(landingHost), LANDING_TRAEFIK_FILE);
	} else {
		await removeTraefikConfig(LANDING_TRAEFIK_FILE);
	}
};
