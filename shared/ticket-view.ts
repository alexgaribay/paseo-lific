import { defineSettings, type RpcOutput } from "@getpaseo/plugin";
import { z } from "zod";
import { issuePriorities, openIssueStatus, openStatuses, type openIssuesRpc } from "./projects";

export const ticketViewSettings = defineSettings({
  id: "ticket-view",
  scope: "device",
  version: 1,
  schema: z.object({
    query: z.string().default(""),
    status: z.union([z.literal("all"), openIssueStatus]).default("all"),
    sort: z.enum(["lific", "priority", "id-desc", "id-asc", "title"]).default("lific"),
  }),
});

export type TicketView = z.output<typeof ticketViewSettings.schema>;
export const defaultTicketView = ticketViewSettings.schema.parse({});

type Issue = RpcOutput<typeof openIssuesRpc>["issues"][number];
type TicketRow = Issue | { status: Issue["status"]; count: number };
const alphabetic = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

export function groupTickets(issues: readonly Issue[] | undefined, { query, status, sort }: TicketView) {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const byStatus: Record<Issue["status"], Issue[]> = { active: [], todo: [], backlog: [] };
  for (const issue of issues ?? []) {
    if (status !== "all" && status !== issue.status) continue;
    if (words.length) {
      const haystack = `${issue.identifier} ${issue.title}`.toLowerCase();
      if (!words.every((word) => haystack.includes(word))) continue;
    }
    byStatus[issue.status].push(issue);
  }
  const rows: TicketRow[] = [];
  const headers: number[] = [];
  let count = 0;
  for (const groupStatus of openStatuses) {
    const group = byStatus[groupStatus];
    if (!group.length) continue;
    if (sort !== "lific") group.sort((a, b) => {
      if (sort === "priority") return issuePriorities.indexOf(a.priority ?? "none") - issuePriorities.indexOf(b.priority ?? "none");
      const ids = alphabetic.compare(a.identifier, b.identifier);
      if (sort === "title") return alphabetic.compare(a.title, b.title) || ids;
      return sort === "id-desc" ? -ids : ids;
    });
    headers.push(rows.length);
    rows.push({ status: groupStatus, count: group.length }, ...group);
    count += group.length;
  }
  return { rows, headers, count };
}
