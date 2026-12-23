import { defineAttachmentSource, defineRpc, PluginAttachmentSearchPayloadSchema, type PluginAttachmentItem } from "@getpaseo/plugin";
import { z } from "zod";

export const searchTicketAttachmentsRpc = defineRpc({
  name: "issues.search-attachments",
  input: z.object({ query: z.string() }),
  output: PluginAttachmentSearchPayloadSchema,
});

export const ticketAttachments = defineAttachmentSource({
  id: "lific-tickets",
  title: "Lific ticket",
  icon: "Ticket",
  pickerTitle: "Attach Lific ticket",
  searchPlaceholder: "Search by ticket ID or title",
  search: searchTicketAttachmentsRpc,
});

export function ticketAttachment({ identifier, title, url }: Pick<PluginAttachmentItem, "identifier" | "title" | "url">, description: string): PluginAttachmentItem {
  return {
    id: url, identifier, title, url, resourceType: "issue",
    text: [`${identifier}: ${title}`, url, description].filter(Boolean).join("\n\n"),
  };
}
