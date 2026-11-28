import type { DeploymentJob } from "./queue-types";

export const commitOf = (data: DeploymentJob) => {
	const hash = /Hash:\s*([0-9a-f]{7,40})/i.exec(data.descriptionLog ?? "")?.[1];
	return { message: data.titleLog || null, hash: hash?.slice(0, 7) ?? null };
};
