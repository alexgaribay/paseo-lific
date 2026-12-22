import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const projectOrderSettings = defineSettings({
  id: "project-order",
  scope: "host",
  version: 1,
  schema: z.object({
    projectIds: z.array(z.string()).refine((ids) => new Set(ids).size === ids.length, "Duplicate project IDs").default([]),
    hiddenProjectIds: z.array(z.string()).default([]),
  }),
});

export function orderProjects<T extends { projectId: string }>(links: T[] | undefined, order: readonly string[] | undefined) {
  if (!links?.length || !order?.length) return links;
  const remaining = new Map(links.map((link) => [link.projectId, link]));
  const ordered: T[] = [];
  for (const id of order) {
    const link = remaining.get(id);
    if (link) {
      ordered.push(link);
      remaining.delete(id);
    }
  }
  ordered.push(...remaining.values());
  return ordered;
}

export function visibleProjects<T extends { projectId: string }>(links: T[] | undefined, hiddenIds: readonly string[] = []) {
  if (!links?.length || !hiddenIds.length) return links;
  const hidden = new Set(hiddenIds);
  return links.filter((link) => !hidden.has(link.projectId));
}
