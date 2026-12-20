import { and, eq, inArray } from "drizzle-orm";
import { db } from "../../db";
import { member } from "../../db/schema/account";
import { applications } from "../../db/schema/application";
import { compose } from "../../db/schema/compose";
import { environments } from "../../db/schema/environment";
import { libsql } from "../../db/schema/libsql";
import { mariadb } from "../../db/schema/mariadb";
import { mongo } from "../../db/schema/mongo";
import { mysql } from "../../db/schema/mysql";
import {
	olympeInvitationProject,
	olympeMemberProject,
} from "../../db/schema/olympe";
import { postgres } from "../../db/schema/postgres";
import { projects } from "../../db/schema/project";
import { redis } from "../../db/schema/redis";

// A member invited on a few projects gets them whole: every environment and
// service they hold now, and those added later (see syncProjectMembers).
// Upstream permissions are per service, so the grant is kept in step here.

export const projectsInOrganization = async (
	organizationId: string,
	projectIds: string[],
) => {
	if (projectIds.length === 0) return [];
	const rows = await db
		.select({ projectId: projects.projectId, name: projects.name })
		.from(projects)
		.where(
			and(
				eq(projects.organizationId, organizationId),
				inArray(projects.projectId, projectIds),
			),
		);
	return rows;
};

export const saveInvitationProjects = async (
	invitationId: string,
	projectIds: string[],
) => {
	if (projectIds.length === 0) return;
	await db
		.insert(olympeInvitationProject)
		.values(projectIds.map((projectId) => ({ invitationId, projectId })))
		.onConflictDoNothing();
};

export const invitationProjectNames = async (invitationIds: string[]) => {
	if (invitationIds.length === 0) return new Map<string, string[]>();
	const rows = await db
		.select({
			invitationId: olympeInvitationProject.invitationId,
			name: projects.name,
		})
		.from(olympeInvitationProject)
		.innerJoin(
			projects,
			eq(projects.projectId, olympeInvitationProject.projectId),
		)
		.where(inArray(olympeInvitationProject.invitationId, invitationIds));
	const names = new Map<string, string[]>();
	for (const row of rows) {
		names.set(row.invitationId, [
			...(names.get(row.invitationId) ?? []),
			row.name,
		]);
	}
	return names;
};

const SERVICE_TABLES = [
	{ table: applications, id: applications.applicationId },
	{ table: compose, id: compose.composeId },
	{ table: postgres, id: postgres.postgresId },
	{ table: mysql, id: mysql.mysqlId },
	{ table: mariadb, id: mariadb.mariadbId },
	{ table: mongo, id: mongo.mongoId },
	{ table: redis, id: redis.redisId },
	{ table: libsql, id: libsql.libsqlId },
] as const;

const contentOfProjects = async (projectIds: string[]) => {
	if (projectIds.length === 0) return { environmentIds: [], serviceIds: [] };
	const environmentIds = (
		await db
			.select({ id: environments.environmentId })
			.from(environments)
			.where(inArray(environments.projectId, projectIds))
	).map((row) => row.id);
	const serviceIds: string[] = [];
	if (environmentIds.length > 0) {
		for (const { table, id } of SERVICE_TABLES) {
			const rows = await db
				.select({ id })
				.from(table)
				.where(inArray(table.environmentId, environmentIds));
			serviceIds.push(...rows.map((row) => row.id as string));
		}
	}
	return { environmentIds, serviceIds };
};

const union = (current: string[] | null | undefined, added: string[]) => [
	...new Set([...(current ?? []), ...added]),
];

// Projects the owner has since taken away in "Permissions" are dropped here,
// otherwise the next sync would hand them back.
export const syncProjectMembers = async (organizationId: string) => {
	const scopes = await db
		.select()
		.from(olympeMemberProject)
		.where(eq(olympeMemberProject.organizationId, organizationId));
	if (scopes.length === 0) return;

	const byMember = new Map<string, string[]>();
	for (const scope of scopes) {
		byMember.set(scope.memberId, [
			...(byMember.get(scope.memberId) ?? []),
			scope.projectId,
		]);
	}

	for (const [memberId, projectIds] of byMember) {
		const record = await db.query.member.findFirst({
			where: and(
				eq(member.id, memberId),
				eq(member.organizationId, organizationId),
			),
		});
		if (!record) continue;
		const kept = projectIds.filter((projectId) =>
			record.accessedProjects.includes(projectId),
		);
		const dropped = projectIds.filter((projectId) => !kept.includes(projectId));
		if (dropped.length > 0) {
			await db
				.delete(olympeMemberProject)
				.where(
					and(
						eq(olympeMemberProject.memberId, memberId),
						inArray(olympeMemberProject.projectId, dropped),
					),
				);
		}
		if (kept.length === 0) continue;
		const { environmentIds, serviceIds } = await contentOfProjects(kept);
		const accessedEnvironments = union(
			record.accessedEnvironments,
			environmentIds,
		);
		const accessedServices = union(record.accessedServices, serviceIds);
		if (
			accessedEnvironments.length === record.accessedEnvironments.length &&
			accessedServices.length === record.accessedServices.length
		) {
			continue;
		}
		await db
			.update(member)
			.set({ accessedEnvironments, accessedServices })
			.where(eq(member.id, memberId));
	}
};

export const applyInvitationProjects = async ({
	invitationId,
	memberId,
	organizationId,
}: {
	invitationId: string;
	memberId: string;
	organizationId: string;
}) => {
	const invited = await db
		.select({ projectId: olympeInvitationProject.projectId })
		.from(olympeInvitationProject)
		.where(eq(olympeInvitationProject.invitationId, invitationId));
	const valid = await projectsInOrganization(
		organizationId,
		invited.map((row) => row.projectId),
	);
	if (valid.length > 0) {
		const record = await db.query.member.findFirst({
			where: eq(member.id, memberId),
		});
		if (record && record.role === "member") {
			const projectIds = valid.map((row) => row.projectId);
			await db
				.update(member)
				.set({
					accessedProjects: union(record.accessedProjects, projectIds),
					canCreateServices: true,
				})
				.where(eq(member.id, memberId));
			await db
				.insert(olympeMemberProject)
				.values(
					projectIds.map((projectId) => ({
						memberId,
						projectId,
						organizationId,
					})),
				)
				.onConflictDoNothing();
			await syncProjectMembers(organizationId);
		}
	}
	await db
		.delete(olympeInvitationProject)
		.where(eq(olympeInvitationProject.invitationId, invitationId));
};

// Mutations after which a project may hold environments or services the
// project members cannot see yet, or after which their grants changed.
const CREATING_ROUTERS = new Set([
	"application",
	"compose",
	"postgres",
	"mysql",
	"mariadb",
	"mongo",
	"redis",
	"libsql",
	"environment",
	"project",
	"projectExportImport",
]);

export const needsProjectMemberSync = (path: string) => {
	const [router = "", procedure = ""] = path.split(".");
	if (path === "user.assignPermissions") return true;
	return (
		CREATING_ROUTERS.has(router) &&
		/^(create|duplicate|deployTemplate|import)/.test(procedure)
	);
};
