import { db } from "@dokploy/server/db";
import { server } from "@dokploy/server/db/schema";
import { tenantServerId } from "@dokploy/server/services/olympe/placement";
import { isClientOrganization } from "@dokploy/server/services/olympe/tenancy";
import { eq } from "drizzle-orm";
import { resolveBuildsConcurrency } from "./concurrency";
import { getPartition, LOCAL_PARTITION } from "./in-memory-queue";
import type { DeploymentJob } from "./queue-types";
import { myQueue } from "./queueSetup";

export { commitOf } from "./queue-format";

const MAIN_SERVER_LABEL = "Serveur principal";

const serverNames = async (partitions: string[]) => {
	const names = new Map<string, string>([[LOCAL_PARTITION, MAIN_SERVER_LABEL]]);
	for (const partition of partitions) {
		if (names.has(partition)) continue;
		const row = await db.query.server.findFirst({
			where: eq(server.serverId, partition),
			columns: { name: true },
		});
		names.set(partition, row?.name ?? partition);
	}
	return names;
};

export type JobPlacement = {
	serverName: string;
	position: number | null;
	waitingAhead: number | null;
};

// Where each job stands: its server, and for a waiting job, its rank among
// every job waiting on that server (other clients' included, by count only).
export const describeJobs = async (
	jobs: { id: string; data: DeploymentJob }[],
) => {
	const state = myQueue.state();
	const rank = new Map<string, number>();
	for (const partition of state) {
		for (const [index, id] of partition.waiting.entries()) {
			rank.set(id, index + 1);
		}
	}
	const names = await serverNames(jobs.map((job) => getPartition(job.data)));
	return new Map<string, JobPlacement | null>(
		jobs.map((job) => {
			const position = rank.get(job.id) ?? null;
			return [
				job.id,
				{
					serverName: names.get(getPartition(job.data)) ?? MAIN_SERVER_LABEL,
					position,
					waitingAhead: position === null ? null : position - 1,
				},
			];
		}),
	);
};

// Build servers this organization's deployments run on, with their load.
export const queueStatusFor = async (organizationId: string) => {
	let partitions: string[];
	if (isClientOrganization(organizationId)) {
		partitions = [tenantServerId() ?? LOCAL_PARTITION];
	} else {
		const own = await db.query.server.findMany({
			where: eq(server.organizationId, organizationId),
			columns: { serverId: true, serverType: true },
		});
		partitions = [LOCAL_PARTITION, ...own.map((row) => row.serverId)];
	}
	const state = myQueue.state();
	const names = await serverNames(partitions);
	return Promise.all(
		partitions.map(async (partition) => {
			const current = state.find((item) => item.partition === partition);
			return {
				serverName: names.get(partition) ?? partition,
				running: current?.active ?? 0,
				slots: await resolveBuildsConcurrency(partition),
				waiting: current?.waiting.length ?? 0,
			};
		}),
	);
};
