import { defineAttachmentSource, defineRpc, PluginAttachmentSearchPayloadSchema } from "@getpaseo/plugin";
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
