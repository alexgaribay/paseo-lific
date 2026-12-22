import type { RpcInput } from "@getpaseo/plugin";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { hostCache } from "./server/cache";
import { projectOrderSettings } from "./shared/project-order";
import { getIssueDetail, listLinkedProjects, listOpenIssues } from "./server/projects";
import { cachedIssueDetailRpc, cachedIssuesRpc, cachedProjectsRpc, issueDetailRpc, linkedProjectsRpc, openIssuesRpc } from "./shared/projects";

const projectKey = "linked-projects";
const issueKey = ({ projectId, identifier }: RpcInput<typeof openIssuesRpc>) =>
  JSON.stringify([projectId, identifier]);
const issueDetailKey = ({ projectId, identifier, issueIdentifier }: RpcInput<typeof issueDetailRpc>) =>
  JSON.stringify([projectId, identifier, issueIdentifier]);

export default function contribute(server: PluginServerContext) {
  server.registerSettings(projectOrderSettings);
  server.handle(cachedProjectsRpc, async (_, context) => {
    const cache = await hostCache(context);
    const snapshot = await cache?.read(projectKey, linkedProjectsRpc.output);
    if (!snapshot) return null;
    const { projects } = await context.paseo.projects.list();
    const registered = new Set(projects.filter((project) => project.projectKind === "git").map((project) => project.projectId));
    snapshot.data.links = snapshot.data.links.filter((link) => registered.has(link.projectId));
    return snapshot;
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
