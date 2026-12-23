import { homedir } from "node:os";
import type { RpcInput } from "@getpaseo/plugin";
import { execCommand, type PluginHandlerContext } from "@getpaseo/plugin/server";
import { z } from "zod";
import { issueDetailRpc, openIssueStatus, openIssuesRpc, openStatuses } from "../shared/projects";
import type { searchTicketAttachmentsRpc } from "../shared/ticket-attachments";
import { hostCache, issueDetailKey, issueKey, projectKey, readCachedProjects, type LocalCache } from "./cache";

const bindingSchema = z.discriminatedUnion("resolution", [
  z.object({ resolution: z.literal("one"), project: z.object({ id: z.number(), identifier: z.string() }) }),
  z.object({ resolution: z.literal("none") }),
  z.object({ resolution: z.literal("ambiguous") }),
]);
const catalogSchema = z.array(z.object({
  id: z.number(),
  identifier: z.string(),
  name: z.string(),
  web_url: z.httpUrl(),
}));

async function lific(args: string[], cwd = homedir()): Promise<unknown> {
  const flags = ["--backend", "http", "--json", ...args];
  const timeout = 8_000;
  const { stdout } = process.platform === "darwin" && !process.env.LIFIC_URL
    ? await execCommand("/bin/zsh", ["-lic", 'cd -- "$1" && shift && exec lific "$@"', "lific", cwd, ...flags], {
        cwd: homedir(), timeout,
      })
    : await execCommand("lific", flags, { cwd, timeout });
  return JSON.parse(stdout);
}

async function resolveBinding(path: string) {
  try {
    return bindingSchema.parse(await lific(["bind"], path));
  } catch (error) {
    if (error instanceof Error && "stderr" in error &&
        typeof error.stderr === "string" && error.stderr.includes("this repository presents no identity to bind")) {
      return { resolution: "none" } as const;
    }
    return { resolution: "unavailable" } as const;
  }
}

export async function listLinkedProjects(_: unknown, { paseo }: PluginHandlerContext) {
  const { projects } = await paseo.projects.list();
  const repos = projects.filter((project) => project.projectKind === "git");
  const links = [];
  const unavailable: string[] = [];
  let catalog: Map<number, z.infer<typeof catalogSchema>[number]> | undefined;

  for (let start = 0; start < repos.length; start += 8) {
    const batch = repos.slice(start, start + 8);
    const bindings = await Promise.all(batch.map((repo) => resolveBinding(repo.projectRootPath)));
    for (const [index, repo] of batch.entries()) {
      const binding = bindings[index];
      if (binding.resolution === "none") continue;
      if (binding.resolution !== "one") {
        unavailable.push(repo.projectDisplayName);
        continue;
      }
      if (!catalog) {
        try {
          const items = catalogSchema.parse(await lific(["project", "list"]));
          catalog = new Map(items.map((item) => [item.id, item]));
        } catch {
          throw new Error("Could not load Lific projects. Check the Lific CLI and its authentication on this Paseo host.");
        }
      }
      const project = catalog.get(binding.project.id);
      if (!project) {
        unavailable.push(repo.projectDisplayName);
        continue;
      }
      links.push({
        projectId: repo.projectId,
        paseoName: repo.projectDisplayName,
        lificName: project.name,
        identifier: project.identifier,
        url: project.web_url,
      });
    }
  }

  if (!links.length && unavailable.length) {
    throw new Error("Could not resolve Lific projects. Check the Lific CLI and its authentication on this host.");
  }
  links.sort((a, b) => a.paseoName.localeCompare(b.paseoName));
  return { links, unavailable };
}

const issueListSchema = z.array(z.object({
  identifier: z.string(),
  title: z.string(),
  status: openIssueStatus,
  web_url: z.httpUrl(),
}));
const issueLimit = 500;

async function requireProjectBinding(
  { projectId, identifier }: RpcInput<typeof openIssuesRpc>,
  { paseo }: PluginHandlerContext,
) {
  const { projects } = await paseo.projects.list();
  const repo = projects.find((project) => project.projectId === projectId && project.projectKind === "git");
  if (!repo) throw new Error("This Paseo repository is no longer registered.");
  const binding = await resolveBinding(repo.projectRootPath);
  if (binding.resolution !== "one" || binding.project.identifier !== identifier) {
    throw new Error("Could not resolve this repository’s Lific binding. Refresh the project list and try again.");
  }
  return binding.project;
}

async function loadOpenIssues(identifier: string) {
  const issues = await Promise.all(openStatuses.map(async (status) => {
    const rows = issueListSchema.parse(await lific([
      "issue", "list", `--project=${identifier}`, "--status", status, "--limit", String(issueLimit),
    ]));
    return rows.map(({ web_url, ...row }) => ({ ...row, url: web_url }));
  })).catch(() => {
    throw new Error("Could not load tickets from Lific. Check the CLI and its authentication on this host.");
  });

  return {
    issues: issues.flat(),
    limited: openStatuses.filter((_, index) => issues[index].length >= issueLimit),
    limit: issueLimit,
  };
}

export async function listOpenIssues(input: RpcInput<typeof openIssuesRpc>, context: PluginHandlerContext) {
  const project = await requireProjectBinding(input, context);
  return loadOpenIssues(project.identifier);
}

export async function refreshTicketCache(context: PluginHandlerContext) {
  const cache = await hostCache(context);
  if (!cache) throw new Error("Could not open the Lific cache for this host.");

  const projects = await listLinkedProjects({}, context);
  await cache.write(projectKey, projects);

  const byLificProject = new Map<string, typeof projects.links>();
  for (const link of projects.links) {
    const links = byLificProject.get(link.identifier);
    if (links) links.push(link);
    else byLificProject.set(link.identifier, [link]);
  }
  const groups = Array.from(byLificProject.entries());
  let failed = 0;
  for (let start = 0; start < groups.length; start += 2) {
    await Promise.all(groups.slice(start, start + 2).map(async ([identifier, links]) => {
      try {
        const issues = await loadOpenIssues(identifier);
        await Promise.all(links.map((link) => cache.write(issueKey(link), issues)));
      } catch {
        // Leave this project's last successful snapshot available.
        failed++;
      }
    }));
  }
  if (failed) console.warn(`Could not refresh open Lific tickets for ${failed} project(s).`);
}

const issueDetailSchema = z.object({
  identifier: z.string(),
  project_id: z.number(),
  description: z.string().nullable(),
});

export async function getIssueDetail(input: RpcInput<typeof issueDetailRpc>, context: PluginHandlerContext) {
  const project = await requireProjectBinding(input, context);
  if (!input.issueIdentifier.startsWith(`${project.identifier}-`)) {
    throw new Error("This ticket is not in the linked Lific project.");
  }
  let issue;
  try {
    issue = issueDetailSchema.parse(await lific(["issue", "get", "--", input.issueIdentifier]));
  } catch {
    throw new Error("Could not load the ticket description from Lific.");
  }
  if (issue.project_id !== project.id || issue.identifier !== input.issueIdentifier) {
    throw new Error("This ticket is not in the linked Lific project.");
  }
  return { description: issue.description ?? "" };
}

const searchResultsSchema = z.array(z.object({
  result_type: z.string(),
  identifier: z.string().nullish(),
}));
const attachmentIssueSchema = issueDetailSchema.extend({
  title: z.string(),
  web_url: z.httpUrl(),
});

const attachmentLimit = 8;

function ticketAttachment({ identifier, title, url }: { identifier: string; title: string; url: string }, description: string) {
  return {
    id: url, identifier, title, url, resourceType: "issue",
    text: [`${identifier}: ${title}`, url, description].filter(Boolean).join("\n\n"),
  };
}

async function readAttachmentIssue(identifier: string) {
  try {
    const { web_url, description, title, identifier: issueIdentifier } =
      attachmentIssueSchema.parse(await lific(["issue", "get", "--", identifier]));
    return { url: web_url, description: description ?? "", title, identifier: issueIdentifier };
  } catch (error) {
    if (error instanceof Error && "stderr" in error && typeof error.stderr === "string"
      && error.stderr.includes("(404 Not Found)")) return null;
    throw error;
  }
}

async function searchCachedAttachments(cache: LocalCache, context: PluginHandlerContext, term: string, exact: boolean) {
  const projects = (await readCachedProjects(cache, context))?.data.links ?? [];
  const query = term.toLowerCase();
  const words = query.split(/\s+/);
  const links = exact ? projects.filter(({ identifier }) => identifier.toLowerCase() === query.slice(0, query.lastIndexOf("-"))) : projects;
  const lists = await Promise.all(links.map(async (link) => ({
    link,
    issues: (await cache.read(issueKey(link), openIssuesRpc.output))?.data.issues ?? [],
  })));
  const matches = new Map<string, { link: typeof links[number]; issue: typeof lists[number]["issues"][number] }>();
  for (const { link, issues } of lists) {
    for (const issue of issues) {
      if (matches.size === attachmentLimit) break;
      if (matches.has(issue.url)) continue;
      const identifier = issue.identifier.toLowerCase();
      const title = issue.title.toLowerCase();
      if (exact ? identifier !== query : !words.every((word) => identifier.includes(word) || title.includes(word))) continue;
      matches.set(issue.url, { link, issue });
    }
  }
  const resolved = await Promise.allSettled(Array.from(matches.values(), async ({ link, issue }) => {
    const key = issueDetailKey({ ...link, issueIdentifier: issue.identifier });
    const cached = await cache.read(key, issueDetailRpc.output);
    if (cached) return ticketAttachment(issue, cached.data.description);
    const fetched = await readAttachmentIssue(issue.identifier);
    if (!fetched || fetched.url !== issue.url || fetched.identifier !== issue.identifier) return null;
    await cache.write(key, { description: fetched.description });
    return ticketAttachment(fetched, fetched.description);
  }));
  return resolved.flatMap((result) => result.status === "fulfilled" && result.value ? [result.value] : []);
}

export async function searchTicketAttachments({ query }: RpcInput<typeof searchTicketAttachmentsRpc>, context: PluginHandlerContext) {
  const term = query.trim();
  if (!term) return { items: [] };
  const exact = /^[a-z][a-z0-9_-]*-\d+$/i.test(term);
  try {
    const cache = await hostCache(context);
    if (cache) {
      const items = await searchCachedAttachments(cache, context, term, exact);
      if (items.length) return { items };
    }
    if (exact) {
      const issue = await readAttachmentIssue(term);
      return { items: issue ? [ticketAttachment(issue, issue.description)] : [] };
    }
    const results = searchResultsSchema.parse(await lific(["search", "--limit", "40", "--", term]));
    const ids = new Set<string>();
    for (const result of results) {
      if (result.result_type !== "issue" || !result.identifier) continue;
      ids.add(result.identifier);
      if (ids.size === attachmentLimit) break;
    }
    const issues = await Promise.all(Array.from(ids, readAttachmentIssue));
    return { items: issues.flatMap((issue) => issue ? [ticketAttachment(issue, issue.description)] : []) };
  } catch {
    throw new Error("Could not search Lific tickets. Check Lific CLI authentication on this host.");
  }
}
