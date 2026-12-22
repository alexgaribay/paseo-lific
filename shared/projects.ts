import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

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
