import { getWebServerSettings } from "@dokploy/server";
import { getOlympeConfig } from "@dokploy/server/services/olympe/config";
import { listPlans } from "@dokploy/server/services/olympe/tenants";
import type { GetServerSidePropsContext } from "next";
import {
	LandingPage,
	type LandingPlan,
	type LandingProps,
} from "@/components/olympe/landing-page";

export default function Vitrine(props: LandingProps) {
	return <LandingPage {...props} />;
}

Vitrine.theme = "dark";

const hostOnly = (host: string | undefined) =>
	(host ?? "").toLowerCase().replace(/:\d+$/, "");

export async function getServerSideProps(context: GetServerSidePropsContext) {
	const config = getOlympeConfig();
	const panelHost = await getWebServerSettings()
		.then((settings) => settings?.host ?? null)
		.catch(() => null);
	// On the presentation domain, links must lead to the panel where the
	// session cookies live; on the panel itself they stay relative.
	const onLandingHost =
		Boolean(config.landingHost) &&
		hostOnly(context.req.headers.host) === config.landingHost;
	const panelUrl = onLandingHost && panelHost ? `https://${panelHost}` : "";

	const plans: LandingPlan[] = config.multiTenant
		? (await listPlans().catch(() => [])).map((plan) => ({
				slug: plan.slug,
				name: plan.name,
				description: plan.description,
				priceMonthly: plan.priceMonthly,
				currency: plan.currency,
				cpu: plan.cpu,
				memoryMb: plan.memoryMb,
				diskGb: plan.diskGb,
				maxServices: plan.maxServices,
				maxDatabases: plan.maxDatabases,
				maxDomains: plan.maxDomains,
				maxMembers: plan.maxMembers,
				isTrial: plan.isTrial,
				trialDays: plan.trialDays,
			}))
		: [];

	context.res.setHeader(
		"Cache-Control",
		"public, s-maxage=300, stale-while-revalidate=600",
	);

	const props: LandingProps = {
		panelUrl,
		publicSignup: config.publicSignup,
		appsDomain: config.tenantAppsDomain,
		plans,
		annualFreeMonths: config.annualFreeMonths,
		contactEmail: config.contactEmail,
		termsUrl: config.termsUrl,
		privacyUrl: config.privacyUrl,
	};
	return { props };
}
