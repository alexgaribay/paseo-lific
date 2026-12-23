import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import type { RpcInput } from "@getpaseo/plugin";
import type { PluginHandlerContext } from "@getpaseo/plugin/server";
import { z } from "zod";
import { linkedProjectsRpc, snapshotSchema, type issueDetailRpc, type openIssuesRpc } from "../shared/projects";

export const projectKey = "linked-projects";
export const issueKey = ({ projectId, identifier }: RpcInput<typeof openIssuesRpc>) =>
  JSON.stringify([projectId, identifier]);
export const issueDetailKey = ({ projectId, identifier, issueIdentifier }: RpcInput<typeof issueDetailRpc>) =>
  JSON.stringify([projectId, identifier, issueIdentifier]);

const maxAgeMs = 24 * 60 * 60 * 1000;
const cacheHome = process.env.XDG_CACHE_HOME || (process.platform === "darwin"
  ? join(homedir(), "Library", "Caches")
  : process.env.LOCALAPPDATA || join(homedir(), ".cache"));

export class LocalCache {
  constructor(private readonly directory: string) {}

  async read<T extends z.ZodType>(key: string, schema: T) {
    try {
      const contents = await readFile(this.path(key), "utf8");
      const snapshot = snapshotSchema(schema).parse(JSON.parse(contents));
      return Date.now() - snapshot.savedAt < maxAgeMs ? snapshot : null;
    } catch {
      return null;
    }
  }

  async write(key: string, data: unknown) {
    const path = this.path(key);
    const temp = `${path}.${randomUUID()}.tmp`;
    try {
      await mkdir(this.directory, { recursive: true, mode: 0o700 });
      await writeFile(temp, JSON.stringify({ savedAt: Date.now(), data }), { mode: 0o600 });
      await rename(temp, path);
    } catch {
      await unlink(temp).catch(() => {});
      console.warn("Could not save the local Lific cache.");
    }
  }

  private path(key: string) {
    return join(this.directory, `snapshot-${encodeURIComponent(key)}.json`);
  }
}

export async function readCachedProjects(cache: LocalCache, { paseo }: PluginHandlerContext) {
  const snapshot = await cache.read(projectKey, linkedProjectsRpc.output);
  if (!snapshot) return null;
  const { projects } = await paseo.projects.list();
  const registered = new Set(projects.filter((project) => project.projectKind === "git").map((project) => project.projectId));
  snapshot.data.links = snapshot.data.links.filter((link) => registered.has(link.projectId));
  return snapshot;
}

export async function hostCache({ paseo }: PluginHandlerContext) {
  try {
    const { self } = await paseo.hosts.list();
    return new LocalCache(join(cacheHome, "paseo-lific", `host-${encodeURIComponent(self.serverId)}`, "v1"));
  } catch {
    return null;
  }
}
