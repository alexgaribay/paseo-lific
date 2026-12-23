import { usePaseo, useProjects, useRpc, type PluginScreenProps } from "@getpaseo/plugin/client";
import { ExternalLink, Icon, Markdown, ScrollView } from "@getpaseo/plugin/client/ui";
import { skipToken, useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { cachedIssueDetailRpc, issueDetailRpc, lificFreshForMs } from "../shared/projects";
import { ticketAttachment } from "../shared/ticket-attachments";
import { useOpenIssues } from "./issues";
import { openTicketChat } from "./ticket-chat";
import { freshness, IconButton, Notice, StatusIcon, statusLabel, touchTarget, type Issue } from "./ui";

export const ticketScreenId = "ticket";

/** A ticket as its own screen, for phones. Paseo's header supplies the ticket ID and the back button. */
export function TicketScreen({ theme, host, layout, params }: PluginScreenProps) {
  const { projectId, project: identifier, ticket } = params;
  const { live, data } = useOpenIssues(host.id, projectId && identifier ? { projectId, identifier } : undefined);
  const found = data?.issues.find((issue) => issue.identifier === ticket);
  // Keeps the ticket on screen if a refresh finds it was closed while it is being read.
  const [lastFound, setLastFound] = useState(found);
  if (found && found !== lastFound) setLastFound(found);
  const issue = found ?? (lastFound?.identifier === ticket ? lastFound : undefined);
  if (issue) {
    return <TicketDetail key={issue.identifier} theme={theme} host={host} layout={layout} projectId={projectId}
      identifier={identifier} issue={issue} placement="screen" />;
  }
  return (
    <View style={{ flex: 1, padding: 16, backgroundColor: theme.colors.surface0 }}>
      {live.isError
        ? <Notice theme={theme}>{live.error.message}</Notice>
        : <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.foregroundMuted }}>
            {live.isFetching ? "Loading ticket…" : "This ticket is no longer open."}
          </Text>}
    </View>
  );
}

type TicketDetailProps = Pick<PluginScreenProps, "theme" | "host" | "layout"> & {
  projectId: string;
  identifier: string;
  issue: Issue;
} & ({
  /** Beside the list, or over it in a narrow window. */
  placement: "beside" | "over";
  onClose(): void;
} | { placement: "screen"; onClose?: never });

export function TicketDetail({ theme, host, layout, projectId, identifier, issue, placement, onClose }: TicketDetailProps) {
  const fetchDetail = useRpc(issueDetailRpc);
  const readDetail = useRpc(cachedIssueDetailRpc);
  const input = { projectId, identifier, issueIdentifier: issue.identifier };
  const live = useQuery({
    queryKey: ["paseo-lific", "issue-description", host.id, input],
    queryFn: () => fetchDetail(input),
    staleTime: lificFreshForMs,
    retry: false,
  });
  const cached = useQuery({
    queryKey: ["paseo-lific", "cached-issue-description", host.id, input],
    queryFn: live.data ? skipToken : () => readDetail(input),
    retry: false,
  });
  const detail = live.data ?? cached.data?.data;
  const paseo = usePaseo();
  const project = useProjects({ hosts: [host.id] }).find((ref) => ref.id === projectId);
  const chat = useMutation({
    mutationFn: async () => {
      if (!project) throw new Error("The linked Paseo project is no longer available.");
      const attachmentDetail = detail ?? (await live.refetch({ throwOnError: true, cancelRefetch: false })).data;
      if (!attachmentDetail) throw new Error("The ticket description could not be loaded.");
      openTicketChat({
        hostId: host.id, projectId, item: ticketAttachment(issue, attachmentDetail.description),
      }, () => paseo.projects.ref(project).open());
    },
  });
  const updatedAt = live.data ? live.dataUpdatedAt : cached.data?.savedAt;
  const { colors, fontSize } = theme;
  const muted = { color: colors.foregroundMuted, fontSize: fontSize?.sm ?? 13 };
  const { compact } = layout;
  const padding = compact ? 16 : 24;
  const beside = placement === "beside";
  const actions = (
    <>
      <ExternalLink href={issue.url} accessibilityLabel={`Open ${issue.identifier} in Lific`}>Open in Lific</ExternalLink>
      <IconButton icon="RefreshCw" label="Refresh ticket description" theme={theme} compact={compact} disabled={live.isFetching}
        onPress={() => { void live.refetch(); }} />
    </>
  );

  return (
    <View style={{ flex: 1, minHeight: 0, backgroundColor: colors.surface0 }}>
      {onClose && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8, paddingHorizontal: padding - 8,
          borderBottomWidth: 1, borderBottomColor: colors.border }}>
          {!beside && <IconButton icon="ArrowLeft" label="Back to tickets" theme={theme} compact={compact} onPress={onClose} />}
          <Text numberOfLines={1} style={[muted, { flex: 1, paddingStart: beside ? 8 : 0 }]}>{issue.identifier}</Text>
          {actions}
          {beside && <IconButton icon="X" label="Close ticket" theme={theme} compact={compact} onPress={onClose} />}
        </View>
      )}
      <ScrollView style={{ flex: 1 }} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding }}>
        <View style={{ width: "100%", maxWidth: 720, gap: 16 }}>
          <View style={{ gap: 8 }}>
            <Text accessibilityRole="header" selectable
              style={{ color: colors.foreground, fontSize: fontSize?.["2xl"] ?? 24, fontWeight: "600" }}>
              {issue.title}
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
              <StatusIcon status={issue.status} theme={theme} />
              <Text style={[muted, { color: colors.foreground }]}>{statusLabel[issue.status]}</Text>
              <Text style={[muted, { marginStart: 6 }]}>{freshness(live.isFetching, updatedAt)}</Text>
            </View>
            {!onClose && (
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between",
                borderBottomWidth: 1, borderBottomColor: colors.border }}>
                {actions}
              </View>
            )}
          </View>
          <View style={{ gap: 4 }}>
            <Pressable accessibilityRole="button" disabled={chat.isPending} onPress={() => chat.mutate()}
              style={({ pressed }) => ({
                alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 8,
                minHeight: compact ? touchTarget : 32, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 6,
                backgroundColor: pressed ? colors.surface2 : colors.surface1,
              })}>
              <Icon name="MessageSquarePlus" size={16} color={colors.accent} />
              <Text accessibilityLiveRegion="polite" style={{ color: colors.foreground, fontSize: fontSize?.base ?? 14 }}>
                {chat.isPending ? "Opening chat…" : "New chat"}
              </Text>
            </Pressable>
            {chat.isError && <Notice theme={theme}>{`Could not open a chat: ${chat.error.message}`}</Notice>}
          </View>
          {live.isError && <Notice theme={theme}>
            {detail ? "Could not refresh this description. Showing the saved copy." : live.error.message}
          </Notice>}
          {!detail && !live.isError && <Text accessibilityLiveRegion="polite" style={muted}>Loading description…</Text>}
          {detail && (detail.description.trim()
            ? <Markdown>{detail.description}</Markdown>
            : <Text style={muted}>No description on this ticket.</Text>)}
        </View>
      </ScrollView>
    </View>
  );
}
