import type { PluginServerContext } from "@getpaseo/plugin/server";
import { hostCache, issueDetailKey, issueKey, projectKey, readCachedProjects } from "./server/cache";
import { projectOrderSettings } from "./shared/project-order";
import { getIssueDetail, listLinkedProjects, listOpenIssues, refreshTicketCache, searchTicketAttachments } from "./server/projects";
import { cachedIssueDetailRpc, cachedIssuesRpc, cachedProjectsRpc, issueDetailRpc, lificBackgroundRefreshMs, linkedProjectsRpc, openIssuesRpc, refreshTicketCacheRpc } from "./shared/projects";
import { searchTicketAttachmentsRpc } from "./shared/ticket-attachments";

export default function contribute(server: PluginServerContext) {
  server.registerSettings(projectOrderSettings);
  server.handle(searchTicketAttachmentsRpc, searchTicketAttachments);
  let nextRefresh = 0;
  let refreshing: Promise<void> | undefined;
  server.handle(refreshTicketCacheRpc, async (_, context) => {
    if (!refreshing && Date.now() >= nextRefresh) {
      nextRefresh = Date.now() + lificBackgroundRefreshMs;
      refreshing = refreshTicketCache(context)
        .catch(() => { console.warn("Could not run the background Lific cache refresh."); })
        .finally(() => { refreshing = undefined; });
    }
    await refreshing;
    return {};
  });
  server.handle(cachedProjectsRpc, async (_, context) => {
    const cache = await hostCache(context);
    return cache ? readCachedProjects(cache, context) : null;
  });
  server.handle(cachedIssuesRpc, async (input, context) => {
    const cache = await hostCache(context);
    return await cache?.read(issueKey(input), openIssuesRpc.output) ?? null;
  });
  server.handle(linkedProjectsRpc, async (input, context) => {
    const result = await listLinkedProjects(input, context);
    const cache = await hostCache(context);
    await cache?.write(projectKey, result);
    return result;
  });
  server.handle(openIssuesRpc, async (input, context) => {
    const result = await listOpenIssues(input, context);
    const cache = await hostCache(context);
    await cache?.write(issueKey(input), result);
    return result;
  });
  server.handle(cachedIssueDetailRpc, async (input, context) => {
    const { projects } = await context.paseo.projects.list();
    if (!projects.some((project) => project.projectKind === "git" && project.projectId === input.projectId)) {
      return null;
    }
    const cache = await hostCache(context);
    return await cache?.read(issueDetailKey(input), issueDetailRpc.output) ?? null;
  });
  server.handle(issueDetailRpc, async (input, context) => {
    const result = await getIssueDetail(input, context);
    const cache = await hostCache(context);
    await cache?.write(issueDetailKey(input), result);
    return result;
  });
  return () => {};
}
