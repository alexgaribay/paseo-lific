import { homedir } from "node:os";
import type { RpcInput } from "@getpaseo/plugin";
import { execCommand, type PluginHandlerContext } from "@getpaseo/plugin/server";
import { z } from "zod";
import { openIssueStatus, openStatuses, type issueDetailRpc, type openIssuesRpc } from "../shared/projects";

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

export async function listOpenIssues(input: RpcInput<typeof openIssuesRpc>, context: PluginHandlerContext) {
  const project = await requireProjectBinding(input, context);
  const issues = await Promise.all(openStatuses.map(async (status) => {
    const rows = issueListSchema.parse(await lific([
      "issue", "list", `--project=${project.identifier}`, "--status", status, "--limit", String(issueLimit),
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
