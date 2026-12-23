import { useSettings, type PluginScreenProps } from "@getpaseo/plugin/client";
import { ExternalLink, FlatList, Icon, Modal, ScrollView } from "@getpaseo/plugin/client/ui";
import { useMemo, useRef, useState } from "react";
import { Pressable, Text, View, type ViewStyle } from "react-native";
import { orderProjects, projectOrderSettings, visibleProjects } from "../shared/project-order";
import { defaultTicketView, groupTickets, ticketViewSettings, type TicketView } from "../shared/ticket-view";
import { useOpenIssues } from "./issues";
import { useLinkedProjects } from "./linked-projects";
import { TicketDetail, ticketScreenId } from "./ticket";
import { TicketFilterButton, TicketFilterEditor } from "./ticket-filters";
import { freshness, IconButton, Notice, StatusIcon, statusLabel, touchTarget, type Issue } from "./ui";

type Theme = PluginScreenProps["theme"];
/** Narrowest screen that fits a ticket beside the list. */
const splitWidth = 900;
/** Web only: takes the covered list out of the tab order without losing its layout or scroll position. */
const unfocusable = { visibility: "hidden" } as ViewStyle;

function ProjectTab({ name, active, compact, theme: { colors, fontSize }, onPress }: {
  name: string; active: boolean; compact: boolean; theme: Theme; onPress(): void;
}) {
  const [hovered, setHovered] = useState(false);
  return (
    <Pressable accessibilityRole="tab" aria-selected={active} onPress={onPress}
      onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)}
      style={{ minHeight: compact ? touchTarget : undefined, justifyContent: "center",
        paddingVertical: 6, paddingHorizontal: 12, borderRadius: 6,
        backgroundColor: active ? colors.surface2 : hovered ? colors.surface1 : "transparent" }}>
      <Text style={{ color: active ? colors.foreground : colors.foregroundMuted, fontSize: fontSize?.base ?? 14, fontWeight: "500" }}>
        {name}
      </Text>
    </Pressable>
  );
}

/** Names the action where there is room; on a phone the tabs need the width. */
function ManageProjectsButton({ compact, theme, onPress }: { compact: boolean; theme: Theme; onPress(): void }) {
  const [hovered, setHovered] = useState(false);
  if (compact) return <IconButton icon="SlidersHorizontal" label="Manage projects" theme={theme} compact onPress={onPress} />;
  const { colors, fontSize } = theme;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Manage projects" onPress={onPress}
      onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)}
      style={({ pressed }) => ({
        flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 6, paddingHorizontal: 8, borderRadius: 6,
        backgroundColor: pressed ? colors.surface2 : hovered ? colors.surface1 : "transparent",
      })}>
      <Icon name="SlidersHorizontal" size={16} color={colors.foregroundMuted} />
      <Text style={{ color: colors.foregroundMuted, fontSize: fontSize?.base ?? 14 }}>Manage</Text>
    </Pressable>
  );
}

function TicketItem({ issue, active, singleLine, compact, theme, onPress }: {
  issue: Issue; active: boolean; singleLine: boolean; compact: boolean; theme: Theme; onPress(): void;
}) {
  const [hovered, setHovered] = useState(false);
  const { colors, fontSize } = theme;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: active }}
      accessibilityLabel={`View ${issue.identifier}: ${issue.title}, ${statusLabel[issue.status]}`}
      onPress={onPress} onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)}
      style={({ pressed }) => ({
        flexDirection: "row", alignItems: "baseline", gap: 10,
        minHeight: compact ? touchTarget : undefined, paddingVertical: compact ? 13 : 10, paddingHorizontal: 12, borderRadius: 6,
        backgroundColor: active || pressed ? colors.surface2 : hovered ? colors.surface1 : "transparent",
      })}>
      <Text numberOfLines={1} style={{ minWidth: 72, color: colors.foregroundMuted, fontSize: fontSize?.sm ?? 13 }}>
        {issue.identifier}
      </Text>
      <Text numberOfLines={singleLine ? 1 : undefined}
        style={{ flex: 1, color: colors.foreground, fontSize: fontSize?.base ?? 14 }}>
        {issue.title}
      </Text>
    </Pressable>
  );
}

export function LinkedProjects({ theme, host, layout, openScreen, onManageProjects }: PluginScreenProps & { onManageProjects(): void }) {
  const order = useSettings(projectOrderSettings);
  const viewSettings = useSettings(ticketViewSettings);
  const view = viewSettings.status === "ready" ? viewSettings.values : defaultTicketView;
  const [editing, setEditing] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const filterButton = useRef<View>(null);
  function closeEditor() {
    setEditing(false);
    // The host returns focus from its wide dialog, but not from its sheet.
    if (layout.compact && layout.platform === "web") filterButton.current?.focus();
  }
  async function applyView(value: TicketView) {
    if (viewSettings.status !== "ready" || viewSettings.saving) return;
    setSaveFailed(false);
    if (await viewSettings.save(value, viewSettings.revision)) closeEditor();
    else setSaveFailed(true);
  }
  const [width, setWidth] = useState(0);
  const [selectedId, setSelectedId] = useState<string>();
  const [selectedTicket, setSelectedTicket] = useState<{
    hostId: string; projectId: string; identifier: string; issue: Issue;
  }>();
  const { live: projects, data: projectData } = useLinkedProjects(host.id);
  const linked = projectData?.links;
  const preferences = order.status === "ready" ? order.values : undefined;
  const links = order.status === "loading" ? undefined
    : orderProjects(visibleProjects(linked, preferences?.hiddenProjectIds), preferences?.projectIds);
  const allHidden = links?.length === 0 && !!linked?.length;
  const unavailable = projectData?.unavailable;
  const selected = links?.find((link) => link.projectId === selectedId) ?? links?.[0];
  const selection = selected && { projectId: selected.projectId, identifier: selected.identifier };
  const { live: tickets, data: ticketData, updatedAt } = useOpenIssues(host.id, selection);
  const issues = ticketData?.issues;
  const limited = ticketData?.limited;
  const loading = projects.isFetching || tickets.isFetching;
  const { rows, headers, count } = useMemo(() => groupTickets(issues, view), [issues, view]);
  const filtered = view.status !== "all" || !!view.query;

  const opened = selectedTicket && selectedTicket.hostId === host.id && selectedTicket.projectId === selected?.projectId
    && selectedTicket.identifier === selected.identifier ? selectedTicket : undefined;
  const openIssue = opened && (issues?.find((issue) => issue.identifier === opened.issue.identifier) ?? opened.issue);
  const split = width >= splitWidth;
  const covered = !!opened && !split;
  const { colors, fontSize } = theme;
  const muted = { color: colors.foregroundMuted, fontSize: fontSize?.sm ?? 13 };
  const padding = layout.compact ? 16 : 24;
  const summary = [
    issues && `${filtered ? `${count} of ` : ""}${issues.length}${limited?.length ? "+" : ""} open`,
    freshness(loading, updatedAt),
  ].filter(Boolean).join(" · ");

  return (
    <View onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      style={{ flex: 1, minHeight: 0, flexDirection: "row", backgroundColor: colors.surface0 }}>
      {/* Stays mounted under an open ticket so the list keeps its scroll position. */}
      <View aria-hidden={covered} importantForAccessibility={covered ? "no-hide-descendants" : "auto"}
        style={[{ flex: 2, minWidth: split ? 400 : 0, minHeight: 0, paddingTop: 12 }, covered && layout.platform === "web" && unfocusable]}>
        {selected && (
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8, paddingEnd: padding }}>
            <ScrollView horizontal accessibilityRole="tablist" accessibilityLabel="Linked Lific projects"
              showsHorizontalScrollIndicator={layout.platform === "web"} style={{ flex: 1 }}
              contentContainerStyle={{ gap: 4, paddingHorizontal: padding - 12, paddingBottom: 4 }}>
              {links?.map((link) => (
                <ProjectTab key={link.projectId} name={link.paseoName} active={link.projectId === selected.projectId}
                  compact={layout.compact} theme={theme} onPress={() => {
                    setSelectedId(link.projectId);
                    if (link.projectId !== selected.projectId) setSelectedTicket(undefined);
                  }} />
              ))}
            </ScrollView>
            <ManageProjectsButton compact={layout.compact} theme={theme} onPress={() => {
              setSelectedId(selected.projectId);
              onManageProjects();
            }} />
          </View>
        )}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 12, paddingHorizontal: padding }}>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text accessibilityRole="header" numberOfLines={layout.compact ? undefined : 1}
              style={{ color: colors.foreground, fontSize: fontSize?.xl ?? 20, fontWeight: "600" }}>
              {selected?.lificName ?? "Open tickets"}
            </Text>
            <Text numberOfLines={layout.compact ? undefined : 1} style={muted}>{summary}</Text>
          </View>
          {selected && <ExternalLink href={selected.url} accessibilityLabel={`Open ${selected.lificName} in Lific`}>Open in Lific</ExternalLink>}
          {allHidden && <ManageProjectsButton compact={layout.compact} theme={theme} onPress={onManageProjects} />}
          <IconButton icon="RefreshCw" label="Refresh Lific projects and tickets" theme={theme} compact={layout.compact} disabled={loading}
            onPress={() => {
              void projects.refetch();
              if (selected) void tickets.refetch();
            }} />
        </View>
        <View style={{ paddingTop: 8, paddingHorizontal: padding, gap: 8 }}>
          {selected && viewSettings.status === "ready" && (
            <TicketFilterButton ref={filterButton} value={view} expanded={editing} compact={layout.compact} theme={theme} onPress={() => {
              setSaveFailed(false);
              setEditing(true);
            }} />
          )}
          {selected && (viewSettings.status === "error" || viewSettings.status === "invalid") && (
            <Notice theme={theme}>Could not load ticket filters. Showing the default list.</Notice>
          )}
          {order.status === "loading" && !!projectData?.links.length && <Text style={muted}>Loading project order…</Text>}
          {(order.status === "error" || order.status === "invalid") && !!links && links.length > 1 && (
            <Notice theme={theme}>Could not read the saved project order. Showing projects alphabetically.</Notice>
          )}
          {projects.isError && !(projectData && tickets.isError) && <Notice theme={theme}>{projectData
            ? "Could not refresh linked projects. Showing the last saved list."
            : "Could not load linked projects. Check Lific CLI authentication on this host."}</Notice>}
          {!!unavailable?.length && <Notice theme={theme}>{`Could not resolve: ${unavailable.join(", ")}.`}</Notice>}
          {tickets.isError && <Notice theme={theme}>{ticketData
            ? `${tickets.error.message} Showing saved tickets.` : tickets.error.message}</Notice>}
          {!!limited?.length && <Text style={muted}>{`Showing up to ${ticketData?.limit} tickets each for ${limited.map((status) => statusLabel[status]).join(", ")}. Open the project in Lific for the rest.`}</Text>}
          {allHidden && <Text style={muted}>All linked projects are hidden. Use Manage projects to show them again.</Text>}
          {!allHidden && links?.length === 0 && !unavailable?.length && (
            <Text style={muted}>No Paseo projects are linked to Lific on this host. Run lific bind in a repository to link it.</Text>
          )}
        </View>
        {selected && (
          <FlatList key={selected.projectId} style={{ flex: 1 }} data={rows} stickyHeaderIndices={headers}
            contentInsetAdjustmentBehavior="automatic"
            contentContainerStyle={{ paddingHorizontal: padding - 12, paddingBottom: padding }}
            extraData={[opened, split, theme]}
            keyExtractor={(row) => "count" in row ? `status:${row.status}` : row.identifier}
            ListEmptyComponent={ticketData || !tickets.isError ? (
              <Text accessibilityLiveRegion="polite" style={[muted, { paddingTop: 12, paddingHorizontal: 12 }]}>
                {issues?.length && filtered ? "No tickets match these filters."
                  : ticketData ? "No open tickets in this project." : "Loading open tickets…"}
              </Text>
            ) : null}
            renderItem={({ item }) => "count" in item ? (
              // Opaque edge to edge: rows scroll underneath while this header is stuck.
              // The 1px overlap hides a rounding seam above it on 1x displays.
              <View style={{ marginTop: -1, paddingTop: 13, paddingBottom: 4, backgroundColor: colors.surface0 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8, paddingHorizontal: 12,
                  borderRadius: 6, backgroundColor: colors.surface1 }}>
                  <StatusIcon status={item.status} theme={theme} />
                  <Text accessibilityRole="header" style={{ color: colors.foreground, fontSize: fontSize?.base ?? 14, fontWeight: "600" }}>
                    {statusLabel[item.status]}
                  </Text>
                  <Text style={muted}>{item.count}</Text>
                </View>
              </View>
            ) : (
              <TicketItem issue={item} active={item.identifier === opened?.issue.identifier} singleLine={split}
                compact={layout.compact} theme={theme} onPress={() => {
                  const { projectId, identifier } = selected;
                  // Phones get a real screen, so the header's back button and the back gesture return here.
                  if (layout.compact) {
                    openScreen({ screenId: ticketScreenId, params: { projectId, project: identifier, ticket: item.identifier } });
                  } else {
                    setSelectedTicket({ hostId: host.id, projectId, identifier, issue: item });
                  }
                }} />
            )} />
        )}
      </View>
      <Modal title="Filter & sort tickets" open={editing} onOpenChange={(open) => {
        if (!open && !viewSettings.saving) closeEditor();
      }}>
        {editing && (
          <TicketFilterEditor initial={view} theme={theme} layout={layout} saving={viewSettings.saving}
            error={saveFailed ? "Could not save ticket filters. Try again." : null} onApply={(value) => void applyView(value)} />
        )}
      </Modal>
      {opened && openIssue && (
        <View style={split
          ? { flex: 3, minWidth: 0, borderStartWidth: 1, borderStartColor: colors.border }
          : { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}>
          <TicketDetail key={openIssue.identifier} theme={theme} host={host} layout={layout} projectId={opened.projectId}
            identifier={opened.identifier} issue={openIssue} placement={split ? "beside" : "over"} onClose={() => setSelectedTicket(undefined)} />
        </View>
      )}
    </View>
  );
}
