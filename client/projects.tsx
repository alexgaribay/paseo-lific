import { useRpc, type PluginPopoverProps } from "@getpaseo/plugin/client";
import { ExternalLink, ScrollView } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { Pressable, Text, View } from "react-native";
import { linkedProjectsRpc } from "../shared/projects";

export function LinkedProjects({ theme, host }: PluginPopoverProps) {
  const list = useRpc(linkedProjectsRpc);
  const query = useQuery({
    queryKey: ["paseo-lific", "linked-projects", host.id],
    queryFn: () => list({}),
    retry: false,
  });
  const { links = [], unavailable = [] } = query.data ?? {};
  const { colors, fontSize } = theme;
  const failed = query.isError || unavailable.length > 0;
  const status = query.isPending ? "Checking repository bindings…"
    : query.isError ? "Could not load Lific projects. Check the Lific CLI and its authentication on this host."
    : unavailable.length ? `Could not resolve: ${unavailable.join(", ")}. Check the CLI and these repositories’ bindings.`
    : links.length === 0 ? "No Paseo projects are linked to Lific on this host."
    : null;

  return (
    <View style={{ padding: 16, gap: 12, flexShrink: 1 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
        <Text accessibilityRole="header" style={{ color: colors.foreground, fontSize: fontSize?.lg ?? 18, fontWeight: "600" }}>
          Linked Lific projects
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel={failed ? "Retry Lific lookup" : "Refresh Lific projects"}
          disabled={query.isFetching} onPress={() => { void query.refetch(); }}>
          <Text style={{ color: query.isFetching ? colors.foregroundMuted : colors.foreground, fontSize: fontSize?.sm ?? 13 }}>
            {failed ? "Retry" : "Refresh"}
          </Text>
        </Pressable>
      </View>
      <ScrollView style={{ flexGrow: 0, flexShrink: 1, minHeight: 0 }}>
        {status && <Text accessibilityLiveRegion="polite" style={{ color: colors.foregroundMuted, marginBottom: links.length ? 8 : 0 }}>{status}</Text>}
        {links.map((link) => (
          <View key={link.projectId} style={{ paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: colors.border }}>
            <ExternalLink href={link.url} accessibilityLabel={`Open ${link.paseoName} in Lific (${link.identifier})`}>
              <Text style={{ color: colors.foreground, fontSize: fontSize?.base ?? 14 }}>
                <Text style={{ fontWeight: "500" }}>{link.paseoName}</Text>
                {"\n"}
                <Text style={{ color: colors.foregroundMuted, fontSize: fontSize?.sm ?? 13 }}>
                  {link.identifier} · {link.lificName}
                </Text>
              </Text>
            </ExternalLink>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
