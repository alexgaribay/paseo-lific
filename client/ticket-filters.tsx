import type { PluginScreenProps } from "@getpaseo/plugin/client";
import { Icon, Modal, ScrollView, TextInput } from "@getpaseo/plugin/client/ui";
import { useCallback, useRef, useState, type Ref } from "react";
import { Pressable, Text, useWindowDimensions, View, type TextInput as NativeTextInput } from "react-native";
import { defaultTicketView, type TicketView } from "../shared/ticket-view";
import { IconButton, Notice, StatusIcon, statusLabel, touchTarget } from "./ui";

type Theme = PluginScreenProps["theme"];
type Layout = PluginScreenProps["layout"];
const statuses = { all: "All statuses", ...statusLabel };
const sorts = { lific: "Lific order", priority: "Priority high to low", "id-desc": "ID high to low", "id-asc": "ID low to high", title: "Title A–Z" };
/** Below this window height the wide dialog has to scroll, so its actions are pinned. */
const shortWindow = 720;

export function TicketFilterButton({ ref, value, expanded, theme, compact, onPress }: {
  ref: Ref<View>; value: TicketView; expanded: boolean; theme: Theme; compact: boolean; onPress(): void;
}) {
  const { colors, fontSize } = theme;
  const summary = [value.status !== "all" && statuses[value.status], value.query && "Search active",
    value.sort !== "lific" && sorts[value.sort]].filter(Boolean).join(" · ");
  return (
    <Pressable ref={ref} accessibilityRole="button" accessibilityLabel={`Filter and sort tickets${summary ? `, ${summary}` : ""}`}
      aria-expanded={expanded} onPress={onPress}
      style={{ flexDirection: "row", alignItems: "center", alignSelf: "flex-start", maxWidth: "100%", gap: 8,
        minHeight: compact ? touchTarget : 32, paddingHorizontal: 10, borderRadius: 6,
        backgroundColor: expanded || summary ? colors.surface2 : colors.surface1 }}>
      <Icon name="ListFilter" size={16} color={summary ? colors.foreground : colors.foregroundMuted} />
      <Text numberOfLines={1} style={{ flexShrink: 1, color: colors.foreground, fontSize: fontSize?.sm ?? 13 }}>
        Filter &amp; sort{summary ? ` · ${summary}` : ""}
      </Text>
    </Pressable>
  );
}

function SectionLabel({ children, hint, theme: { colors, fontSize } }: { children: string; hint?: string; theme: Theme }) {
  const size = fontSize?.sm ?? 13;
  return (
    <Text style={{ color: colors.foreground, fontSize: size, fontWeight: "600" }}>
      {children}
      {hint && <Text style={{ color: colors.foregroundMuted, fontWeight: "400" }}>{`  ${hint}`}</Text>}
    </Text>
  );
}

function Choices<T extends string>({ label, hint, choices, value, onChange, theme, layout, disabled, grid = false }: {
  label: string; hint?: string; choices: Record<T, string>; value: T; onChange(value: T): void;
  theme: Theme; layout: Layout; disabled: boolean;
  /** Two columns of separate tiles instead of one list. */
  grid?: boolean;
}) {
  const [hovered, setHovered] = useState<T>();
  const options = useRef<Partial<Record<T, View | null>>>({});
  const { colors, fontSize } = theme;
  const keys = Object.keys(choices) as T[];
  const web = layout.platform === "web";

  // React Native Web gives radios a role but no radio keys: arrows move the selection, and Space must not scroll.
  function onKeyDown(event: { key: string; preventDefault(): void }) {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1, " ": 0 }[event.key];
    if (step === undefined) return;
    event.preventDefault();
    if (disabled || !step) return;
    const next = keys[(keys.indexOf(value) + step + keys.length) % keys.length];
    onChange(next);
    options.current[next]?.focus();
  }

  return (
    <View style={{ gap: 8 }}>
      <SectionLabel hint={hint} theme={theme}>{label}</SectionLabel>
      <View accessibilityRole="radiogroup" accessibilityLabel={hint ? `${label}, ${hint}` : label} {...(web ? { onKeyDown } : undefined)}
        style={grid ? { flexDirection: "row", flexWrap: "wrap", gap: 8 }
          : { padding: 4, gap: 2, borderWidth: 1, borderColor: colors.border, borderRadius: 8 }}>
        {keys.map((key) => {
          const checked = value === key;
          return (
            <Pressable key={key} ref={(node) => { options.current[key] = node; }}
              accessibilityRole="radio" accessibilityLabel={choices[key]} aria-checked={checked} disabled={disabled}
              tabIndex={web ? (checked ? 0 : -1) : undefined} onPress={() => onChange(key)}
              onHoverIn={() => setHovered(key)} onHoverOut={() => setHovered((prev) => prev === key ? undefined : prev)}
              style={({ pressed }) => [
                { flexDirection: "row", alignItems: "center", gap: 8, minHeight: layout.compact ? touchTarget : 36,
                  paddingVertical: 6, paddingHorizontal: 12, borderRadius: 6,
                  backgroundColor: checked || pressed ? colors.surface2 : hovered === key ? colors.surface1 : "transparent" },
                grid ? { flexGrow: 1, flexBasis: "45%", borderWidth: 1, borderColor: checked ? colors.accent : colors.border }
                  // Neighbouring rows would cover a ring drawn outside this one.
                  : { outlineOffset: -2 },
              ]}>
              {key in statusLabel && <StatusIcon status={key as keyof typeof statusLabel} theme={theme} />}
              <Text style={{ flex: 1, color: colors.foreground, fontSize: fontSize?.base ?? 14, fontWeight: checked ? "500" : "400" }}>
                {choices[key]}
              </Text>
              {/* No empty circles on the rest: beside a status they read as a second status icon. */}
              {checked && (
                <View style={{ width: 18, height: 18, alignItems: "center", justifyContent: "center", borderRadius: 9, backgroundColor: colors.accent }}>
                  <Icon name="Check" size={12} color={colors.accentForeground} />
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function DialogButton({ label, primary = false, busy = false, disabled, compact, theme: { colors, fontSize }, onPress }: {
  label: string; primary?: boolean; busy?: boolean; disabled: boolean; compact: boolean; theme: Theme; onPress(): void;
}) {
  const [hovered, setHovered] = useState(false);
  return (
    <Pressable accessibilityRole="button" aria-busy={busy} disabled={disabled} onPress={onPress}
      onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)}
      style={({ pressed }) => ({
        alignItems: "center", justifyContent: "center", minHeight: compact ? touchTarget : 36, borderRadius: 6,
        flexGrow: compact ? (primary ? 2 : 1) : 0, flexBasis: compact ? 0 : "auto", minWidth: compact ? 0 : primary ? 96 : 72,
        paddingHorizontal: 16, borderWidth: 1, borderColor: primary ? colors.accent : colors.border,
        opacity: disabled ? 0.6 : primary && (pressed || hovered) ? 0.88 : 1,
        backgroundColor: primary ? colors.accent : pressed ? colors.surface2 : hovered ? colors.surface1 : "transparent",
      })}>
      <Text style={{ color: primary ? colors.accentForeground : colors.foreground, fontSize: fontSize?.base ?? 14,
        fontWeight: primary ? "600" : "500" }}>{label}</Text>
    </Pressable>
  );
}

/** Renders the modal body itself, so the draft outlives the host replacing its sheet with a dialog when the window widens. */
export function TicketFilterEditor({ initial, theme, layout, saving, error, onApply }: {
  initial: TicketView; theme: Theme; layout: Layout; saving: boolean; error: string | null; onApply(value: TicketView): void;
}) {
  const [draft, setDraft] = useState(initial);
  const search = useRef<NativeTextInput>(null);
  const { height } = useWindowDimensions();
  const { colors, fontSize } = theme;
  const { compact } = layout;
  const pinned = compact || height < shortWindow;
  const controlHeight = compact ? touchTarget : 36;
  const apply = () => onApply({ ...draft, query: draft.query.trim() });
  // The host focuses its wide dialog but not its sheet, which leaves Tab in the covered list. The search field would raise
  // the phone keyboard, so the body takes focus. Scrolling to it would break the sheet's opening animation.
  const focusSheet = useCallback((node: View | null) => {
    if (compact && layout.platform === "web") (node as { focus(options: object): void } | null)?.focus({ preventScroll: true });
  }, [compact, layout.platform]);

  const fields = (
    <View ref={focusSheet} tabIndex={layout.platform === "web" ? -1 : undefined}
      style={{ gap: 20, paddingVertical: 20, paddingHorizontal: 24, outlineWidth: 0 }}>
      <View style={{ gap: 8 }}>
        <SectionLabel theme={theme}>Search</SectionLabel>
        <View style={{ justifyContent: "center" }}>
          <TextInput ref={search} accessibilityLabel="Search tickets" placeholder="Ticket ID or title" placeholderTextColor={colors.foregroundMuted}
            autoCapitalize="none" autoCorrect={false} returnKeyType="done" value={draft.query} editable={!saving}
            onChangeText={(query) => setDraft((prev) => ({ ...prev, query }))} onSubmitEditing={apply}
            style={{ color: colors.foreground, fontSize: fontSize?.base ?? 14, backgroundColor: colors.surface1, borderWidth: 1,
              borderColor: colors.border, borderRadius: 6, minHeight: controlHeight, paddingStart: 36, paddingEnd: controlHeight }} />
          <View pointerEvents="none" style={{ position: "absolute", start: 12 }}>
            <Icon name="Search" size={16} color={colors.foregroundMuted} />
          </View>
          {!!draft.query && (
            <View style={{ position: "absolute", end: compact ? 0 : 2 }}>
              <IconButton icon="X" label="Clear search" theme={theme} compact={compact} raised disabled={saving} onPress={() => {
                setDraft((prev) => ({ ...prev, query: "" }));
                search.current?.focus();
              }} />
            </View>
          )}
        </View>
      </View>
      <Choices label="Status" choices={statuses} value={draft.status} onChange={(status) => setDraft((prev) => ({ ...prev, status }))}
        theme={theme} layout={layout} disabled={saving} grid />
      <Choices label="Sort" hint="within each status" choices={sorts} value={draft.sort} onChange={(sort) => setDraft((prev) => ({ ...prev, sort }))}
        theme={theme} layout={layout} disabled={saving} />
    </View>
  );

  return (
    <Modal.Content scrollable={!pinned} contentContainerStyle={{ padding: 0, gap: 0 }}>
      {pinned
        ? <ScrollView style={{ flex: 1, minHeight: 0 }} keyboardShouldPersistTaps="handled">{fields}</ScrollView>
        : fields}
      <View style={{ gap: 12, paddingVertical: 12, paddingHorizontal: 24, borderTopWidth: 1, borderTopColor: colors.border }}>
        {error && <Notice theme={theme}>{error}</Notice>}
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
          <DialogButton label="Reset" disabled={saving} compact={compact} theme={theme} onPress={() => onApply(defaultTicketView)} />
          <DialogButton label={saving ? "Saving…" : "Apply"} primary busy={saving} disabled={saving} compact={compact} theme={theme} onPress={apply} />
        </View>
      </View>
    </Modal.Content>
  );
}
