import type { RpcInput } from "@getpaseo/plugin";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { hostCache } from "./server/cache";
import { listLinkedProjects, listOpenIssues } from "./server/projects";
import { cachedIssuesRpc, cachedProjectsRpc, linkedProjectsRpc, openIssuesRpc } from "./shared/projects";

const projectKey = "linked-projects";
const issueKey = ({ projectId, identifier }: RpcInput<typeof openIssuesRpc>) =>
  JSON.stringify([projectId, identifier]);

export default function contribute(server: PluginServerContext) {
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
  return () => {};
}
