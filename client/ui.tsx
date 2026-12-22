import type { RpcOutput } from "@getpaseo/plugin";
import type { PluginScreenProps } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { openIssuesRpc } from "../shared/projects";

export type Issue = RpcOutput<typeof openIssuesRpc>["issues"][number];
type Theme = PluginScreenProps["theme"];

/** Smallest comfortable tap size on a phone. */
export const touchTarget = 44;
export const statusLabel = { active: "In progress", todo: "To do", backlog: "Backlog" };
const statusIcon = { active: "CircleDot", todo: "Circle", backlog: "CircleDashed" };

export function StatusIcon({ status, theme: { colors } }: { status: Issue["status"]; theme: Theme }) {
  const color = { active: colors.accent, todo: colors.statusWarning, backlog: colors.foregroundMuted };
  return <Icon name={statusIcon[status]} size={16} color={color[status]} />;
}

export function IconButton({ icon, label, theme: { colors }, compact, disabled = false, raised = false, onPress }: {
  icon: string; label: string; theme: Theme; compact: boolean; disabled?: boolean; onPress(): void;
  /** Sits on a card, whose fill would hide the page's hover color. */
  raised?: boolean;
}) {
  const size = compact ? touchTarget : 32;
  const [hovered, setHovered] = useState(false);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled}
      onPress={onPress} onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)}
      style={({ pressed }) => ({
        width: size, height: size, alignItems: "center", justifyContent: "center", borderRadius: 6,
        opacity: disabled ? 0.5 : 1,
        backgroundColor: disabled ? "transparent"
          : raised ? (pressed || hovered ? colors.border : "transparent")
          : pressed ? colors.surface2 : hovered ? colors.surface1 : "transparent",
      })}>
      <Icon name={icon} size={compact ? 20 : 16} color={colors.foregroundMuted} />
    </Pressable>
  );
}

export function Notice({ children, theme: { colors, fontSize } }: { children: string; theme: Theme }) {
  return (
    <View accessibilityLiveRegion="polite" style={{ flexDirection: "row", gap: 8, padding: 12, borderRadius: 8,
      backgroundColor: colors.surface1 }}>
      <Icon name="TriangleAlert" size={16} color={colors.statusWarning} />
      <Text style={{ flex: 1, color: colors.foreground, fontSize: fontSize?.sm ?? 13 }}>{children}</Text>
    </View>
  );
}

export function freshness(fetching: boolean, updatedAt: number | undefined) {
  if (fetching) return "Updating…";
  if (!updatedAt) return "";
  const date = new Date(updatedAt);
  const time = date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return date.toDateString() === new Date().toDateString()
    ? `Updated ${time}`
    : `Updated ${date.toLocaleDateString([], { month: "short", day: "numeric" })}, ${time}`;
}
