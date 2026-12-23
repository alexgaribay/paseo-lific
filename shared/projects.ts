import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export function snapshotSchema<T extends z.ZodType>(data: T) {
  return z.object({ data, savedAt: z.number().int().positive() });
}

export const linkedProjectsRpc = defineRpc({
  name: "projects.linked",
  input: z.object({}),
  output: z.object({
    links: z.array(z.object({
      projectId: z.string(),
      paseoName: z.string(),
      lificName: z.string(),
      identifier: z.string(),
      url: z.httpUrl(),
    })),
    unavailable: z.array(z.string()),
  }),
});

export const lificFreshForMs = 60_000;
export const lificBackgroundRefreshMs = 5 * 60_000;
export const refreshTicketCacheRpc = defineRpc({
  name: "projects.refresh-ticket-cache",
  input: z.object({}),
  output: z.object({}),
});
export const openStatuses = ["active", "todo", "backlog"] as const;
export const openIssueStatus = z.enum(openStatuses);
export const issuePriorities = ["urgent", "high", "medium", "low", "none"] as const;
export const issuePriority = z.enum(issuePriorities);

export const openIssuesRpc = defineRpc({
  name: "projects.open-issues",
  input: z.object({ projectId: z.string(), identifier: z.string() }),
  output: z.object({
    issues: z.array(z.object({
      identifier: z.string(),
      title: z.string(),
      status: openIssueStatus,
      priority: issuePriority.optional(),
      url: z.httpUrl(),
    })),
    limited: z.array(openIssueStatus),
    limit: z.number().int().positive(),
  }),
});

export const cachedProjectsRpc = defineRpc({
  name: "projects.cached-links",
  input: linkedProjectsRpc.input,
  output: snapshotSchema(linkedProjectsRpc.output).nullable(),
});

export const cachedIssuesRpc = defineRpc({
  name: "projects.cached-issues",
  input: openIssuesRpc.input,
  output: snapshotSchema(openIssuesRpc.output).nullable(),
});

export const issueDetailRpc = defineRpc({
  name: "issues.description",
  input: openIssuesRpc.input.extend({ issueIdentifier: z.string() }),
  output: z.object({ description: z.string() }),
});

export const cachedIssueDetailRpc = defineRpc({
  name: "issues.cached-description",
  input: issueDetailRpc.input,
  output: snapshotSchema(issueDetailRpc.output).nullable(),
});
