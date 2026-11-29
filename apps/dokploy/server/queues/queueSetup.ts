import { IS_CLOUD } from "@dokploy/server";
import { setQueueProbe } from "@dokploy/server/services/olympe/alerts";
import {
	buildTimeoutMs,
	notifyClientOfTimeout,
	stopRunningDeployment,
} from "@dokploy/server/services/olympe/build-control";
import { tenantBuildSlot } from "@dokploy/server/services/olympe/quotas";
import {
	execAsync,
	execAsyncRemote,
} from "@dokploy/server/utils/process/execAsync";
import { resolveBuildsConcurrency } from "./concurrency";
import { processDeploymentJob } from "./deployments-queue";
import {
	type InMemoryJob,
	InMemoryQueue,
	type QueueState,
} from "./in-memory-queue";
import type { DeploymentJob } from "./queue-types";

/**
 * Deployment queue.
 *
 * Self-hosted uses an in-memory, per-group FIFO queue with configurable
 * concurrency per server. Cloud does not use the queue at all — deployments
 * run directly in the background — so we expose a no-op.
 */

interface DeploymentQueue {
	add: (
		name: string,
		data: DeploymentJob,
		opts?: Record<string, unknown>,
	) => Promise<{ id: string }>;
	getJobs: (states?: Array<"waiting" | "active">) => Promise<InMemoryJob[]>;
	close: () => Promise<void>;
	on: (...args: unknown[]) => void;
	run: () => Promise<void>;
	removeWaiting: (predicate: (data: DeploymentJob) => boolean) => number;
	clearWaiting: () => number;
	remove: (id: string) => Promise<void>;
	state: () => QueueState[];
}

const createNoopQueue = (): DeploymentQueue => ({
	add: () => Promise.resolve({ id: "noop" }),
	getJobs: () => Promise.resolve([]),
	close: () => Promise.resolve(),
	on: () => {},
	run: () => Promise.resolve(),
	removeWaiting: () => 0,
	clearWaiting: () => 0,
	remove: () => Promise.resolve(),
	state: () => [],
});

const createInMemoryQueue = (): DeploymentQueue => {
	const queue = new InMemoryQueue({
		resolveConcurrency: resolveBuildsConcurrency,
		dedupeWaiting: true,
		timeoutMs: buildTimeoutMs(process.env),
		onTimeout: async (data) => {
			const minutes = Math.round(buildTimeoutMs(process.env) / 60_000);
			await stopRunningDeployment(
				deploymentRefOf(data),
				`⏱ Délai maximum dépassé (${minutes} min) : déploiement arrêté.`,
			);
			await notifyClientOfTimeout(deploymentRefOf(data), minutes);
		},
		resolveTenantSlot: (data) =>
			tenantBuildSlot({
				applicationId: (data as { applicationId?: string }).applicationId,
				composeId: (data as { composeId?: string }).composeId,
			}),
	});
	queue.process(processDeploymentJob);
	setQueueProbe(() =>
		queue.state().map((partition) => ({
			partition: partition.partition,
			oldestWaitingSince: partition.oldestWaitingSince,
			waiting: partition.waiting.length,
		})),
	);

	return {
		add: (_name, data) => queue.add(data),
		getJobs: (states) => queue.getJobs(states),
		close: () => queue.close(),
		on: () => {},
		run: () => queue.run(),
		removeWaiting: (predicate) => queue.removeWaiting(predicate),
		clearWaiting: () => queue.clearWaiting(),
		remove: (id) => queue.remove(id),
		state: () => queue.state(),
	};
};

// Use a global singleton so the deployment queue is shared across every module
// instance. In dev (tsx/Next) the same file can be evaluated more than once
// (relative import in server.ts vs `@/` alias in the routers); without this the
// worker and the `add()` calls would land on different queue instances.
const globalForQueue = globalThis as unknown as {
	__dokployDeploymentQueue?: DeploymentQueue;
};

if (!globalForQueue.__dokployDeploymentQueue) {
	globalForQueue.__dokployDeploymentQueue = !IS_CLOUD
		? createInMemoryQueue()
		: createNoopQueue();
}

const myQueue: DeploymentQueue = globalForQueue.__dokployDeploymentQueue;

/** Start processing jobs. Called once on server startup (self-hosted). */
export const startDeploymentWorker = () => myQueue.run();

export const getJobsByApplicationId = async (applicationId: string) => {
	const jobs = await myQueue.getJobs();
	return jobs.filter(
		(job) => (job.data as any)?.applicationId === applicationId,
	);
};

export const getJobsByComposeId = async (composeId: string) => {
	const jobs = await myQueue.getJobs();
	return jobs.filter((job) => (job.data as any)?.composeId === composeId);
};

if (!IS_CLOUD) {
	process.on("SIGTERM", () => {
		myQueue.close();
		process.exit(0);
	});
}

export const cleanQueuesByApplication = async (applicationId: string) => {
	const removed = myQueue.removeWaiting(
		(data) => (data as any)?.applicationId === applicationId,
	);
	if (removed > 0) {
		console.log(
			`Removed ${removed} waiting job(s) for application ${applicationId}`,
		);
	}
};

export const cleanQueuesByCompose = async (composeId: string) => {
	const removed = myQueue.removeWaiting(
		(data) => (data as any)?.composeId === composeId,
	);
	if (removed > 0) {
		console.log(`Removed ${removed} waiting job(s) for compose ${composeId}`);
	}
};

export const cleanAllDeploymentQueue = async () => {
	myQueue.clearWaiting();
	return true;
};

export const deploymentRefOf = (data: DeploymentJob) => {
	const job = data as {
		applicationId?: string;
		composeId?: string;
		previewDeploymentId?: string;
	};
	if (data.applicationType === "application-preview") {
		return { previewDeploymentId: job.previewDeploymentId };
	}
	if (data.applicationType === "compose") return { composeId: job.composeId };
	return { applicationId: job.applicationId };
};

export const killDockerBuild = async (
	type: "application" | "compose",
	serverId: string | null,
) => {
	try {
		if (type === "application") {
			const command = `pkill -2 -f "docker build"`;

			if (serverId) {
				await execAsyncRemote(serverId, command);
			} else {
				await execAsync(command);
			}
		} else if (type === "compose") {
			const command = `pkill -2 -f "docker compose"`;

			if (serverId) {
				await execAsyncRemote(serverId, command);
			} else {
				await execAsync(command);
			}
		}
	} catch (error) {
		console.error(error);
	}
};

export { myQueue };
