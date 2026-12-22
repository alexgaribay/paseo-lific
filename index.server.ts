import type { PluginServerContext } from "@getpaseo/plugin/server";
import { listLinkedProjects } from "./server/projects";
import { linkedProjectsRpc } from "./shared/projects";

export default function contribute(server: PluginServerContext) {
  server.handle(linkedProjectsRpc, listLinkedProjects);
  return () => {};
}
