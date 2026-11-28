import {
	DEPLOYER_UNE_IMAGE,
	DEPLOYER_UNE_IMAGE_UPDATED_AT,
} from "@/components/olympe/aide/deployer-une-image";
import { LegalPage } from "@/components/olympe/legal/legal-page";

export default function DeployerUneImage() {
	return (
		<LegalPage
			title="Déployer une image déjà construite (GHCR)"
			updatedAt={DEPLOYER_UNE_IMAGE_UPDATED_AT}
			markdown={DEPLOYER_UNE_IMAGE}
		/>
	);
}
