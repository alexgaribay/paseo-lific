import type { RpcOutput } from "@getpaseo/plugin";
import { useRpc, type PluginScreenProps } from "@getpaseo/plugin/client";
import { ExternalLink, FlatList, ScrollView } from "@getpaseo/plugin/client/ui";
import { skipToken, useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { cachedIssuesRpc, cachedProjectsRpc, linkedProjectsRpc, openIssuesRpc, openStatuses } from "../shared/projects";

const statusLabel = { active: "In progress", todo: "To do", backlog: "Backlog" };
const freshForMs = 60_000;
type Issue = RpcOutput<typeof openIssuesRpc>["issues"][number];
type TicketRow = Issue | { status: Issue["status"]; count: number };

export function LinkedProjects({ theme, host, layout }: PluginScreenProps) {
  const list = useRpc(linkedProjectsRpc);
  const listIssues = useRpc(openIssuesRpc);
  const readProjects = useRpc(cachedProjectsRpc);
  const readIssues = useRpc(cachedIssuesRpc);
  const [selectedId, setSelectedId] = useState<string>();
  const projects = useQuery({
    queryKey: ["paseo-lific", "linked-projects", host.id],
    queryFn: () => list({}),
    staleTime: freshForMs,
    retry: false,
  });
  const cachedProjects = useQuery({
    queryKey: ["paseo-lific", "cached-projects", host.id],
    queryFn: projects.data ? skipToken : () => readProjects({}),
    retry: false,
  });
  const projectData = projects.data ?? cachedProjects.data?.data;
  const links = projectData?.links;
  const unavailable = projectData?.unavailable;
  const selected = links?.find((link) => link.projectId === selectedId) ?? links?.[0];
  const selection = selected && { projectId: selected.projectId, identifier: selected.identifier };
  const tickets = useQuery({
    queryKey: ["paseo-lific", "open-issues", host.id, selection],
    queryFn: selection ? () => listIssues(selection) : skipToken,
    staleTime: freshForMs,
    retry: false,
  });
  const cachedTickets = useQuery({
    queryKey: ["paseo-lific", "cached-issues", host.id, selection],
    queryFn: selection && !tickets.data ? () => readIssues(selection) : skipToken,
    retry: false,
  });
  const ticketData = tickets.data ?? cachedTickets.data?.data;
  const savedAt = tickets.data ? tickets.dataUpdatedAt : cachedTickets.data?.savedAt;
  const { colors, fontSize } = theme;
  const loading = projects.isFetching || tickets.isFetching;
  const muted = { color: colors.foregroundMuted, fontSize: fontSize?.sm ?? 13 };
  const padding = layout.compact ? 16 : 24;
  const issues = ticketData?.issues;
  const count = issues?.length;
  const limited = ticketData?.limited;
  const statusColor = { active: colors.accent, todo: colors.statusWarning, backlog: colors.foregroundMuted };
  const rows = useMemo(() => {
    if (!issues?.length) return [];
    const byStatus: Record<Issue["status"], Issue[]> = { active: [], todo: [], backlog: [] };
    for (const issue of issues) byStatus[issue.status].push(issue);
    const grouped: TicketRow[] = [];
    for (const status of openStatuses) {
      const group = byStatus[status];
      if (group.length) grouped.push({ status, count: group.length }, ...group);
    }
    return grouped;
  }, [issues]);

  return (
    <View style={{ flex: 1, minHeight: 0, backgroundColor: colors.surface0, padding, gap: 12 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 16 }}>
        <Text accessibilityRole="header" style={{ color: colors.foreground, fontSize: fontSize?.xl ?? 20, fontWeight: "600" }}>
          Open tickets
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Refresh Lific projects and tickets"
          disabled={loading} onPress={() => {
            void projects.refetch();
            if (selected) void tickets.refetch();
          }}>
          <Text style={{ color: loading ? colors.foregroundMuted : colors.foreground }}>Refresh</Text>
        </Pressable>
      </View>
      {!projectData && projects.isPending && <Text style={muted}>Checking repository bindings…</Text>}
      {projects.isError && <Text style={muted}>{projectData
        ? "Could not refresh linked projects. Showing the last saved list."
        : "Could not load linked projects. Check Lific CLI authentication on this host."}</Text>}
      {!!unavailable?.length && <Text style={muted}>Could not resolve: {unavailable.join(", ")}.</Text>}
      {links?.length === 0 && !unavailable?.length && <Text style={muted}>No Paseo projects are linked to Lific on this host.</Text>}
      {selected && (
        <>
          <ScrollView horizontal accessibilityLabel="Linked Lific projects" style={{ flexGrow: 0 }}
            contentContainerStyle={{ gap: 8, paddingBottom: 6 }}>
            {links?.map((link) => {
              const active = link.projectId === selected.projectId;
              return (
                <Pressable key={link.projectId} accessibilityRole="button" accessibilityState={{ selected: active }}
                  onPress={() => setSelectedId(link.projectId)}
                  style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: colors.border,
                    backgroundColor: active ? colors.surface2 : colors.surface0 }}>
                  <Text style={{ color: colors.foreground, fontWeight: active ? "600" : "400" }}>{link.paseoName}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <Text accessibilityRole="header" style={{ color: colors.foreground, fontSize: fontSize?.lg ?? 18, fontWeight: "600" }}>
              {selected.lificName}{count === undefined ? "" : ` · ${count}${limited?.length ? "+" : ""} open`}
            </Text>
            <ExternalLink href={selected.url}>Project overview</ExternalLink>
          </View>
          {ticketData && (!tickets.data || tickets.isError) && <Text style={muted}>
            Showing saved tickets{savedAt ? ` · ${new Date(savedAt).toLocaleString()}` : ""}
          </Text>}
          {!!limited?.length && <Text style={muted}>Showing up to {ticketData?.limit} tickets each for {limited.map((status) => statusLabel[status]).join(", ")}. See the project overview for the rest.</Text>}
          {tickets.isError && <Text accessibilityLiveRegion="polite" style={muted}>{tickets.error.message}</Text>}
          <FlatList key={selected.projectId} style={{ flex: 1 }} data={rows}
            keyExtractor={(row) => "count" in row ? `status:${row.status}` : row.identifier}
            ListEmptyComponent={ticketData || !tickets.isError ? (
              <Text accessibilityLiveRegion="polite" style={muted}>
                {ticketData ? "No open tickets in this project." : "Loading open tickets…"}
              </Text>
            ) : null}
            renderItem={({ item }) => "count" in item ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8, paddingHorizontal: 12,
                backgroundColor: colors.surface1, borderStartWidth: 4, borderStartColor: statusColor[item.status] }}>
                <Text accessibilityRole="header" style={{ color: colors.foreground, fontSize: fontSize?.base ?? 14, fontWeight: "600" }}>
                  {statusLabel[item.status]} <Text style={muted}>· {item.count}</Text>
                </Text>
              </View>
            ) : (
              <View style={{ flexDirection: "row", gap: 12, paddingVertical: 10, paddingHorizontal: 12,
                borderBottomWidth: 1, borderBottomColor: colors.border }}>
                <Text style={[muted, { width: layout.compact ? 78 : 96 }]}>{item.identifier}</Text>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <ExternalLink href={item.url} accessibilityLabel={`${item.identifier}: ${item.title}, ${statusLabel[item.status]}`}>
                    <Text style={{ color: colors.foreground, fontSize: fontSize?.base ?? 14 }}>{item.title}</Text>
                  </ExternalLink>
                </View>
              </View>
            )} />
        </>
      )}
    </View>
  );
}
