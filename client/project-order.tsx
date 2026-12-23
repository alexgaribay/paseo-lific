import { useSettings, type PluginSurfaceProps } from "@getpaseo/plugin/client";
import { Icon, SettingsAction, SettingsCard, SettingsSection, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Text, View, type ViewProps } from "react-native";
import { orderProjects, projectOrderSettings } from "../shared/project-order";
import { useLinkedProjects } from "./linked-projects";
import { IconButton, Notice } from "./ui";

interface Outcome {
  text: string;
  movedId?: string;
  reset?: boolean;
}

export function ProjectOrder({ host, theme, layout }: PluginSurfaceProps) {
  const settings = useSettings(projectOrderSettings);
  const { live, data } = useLinkedProjects(host.id);
  const [outcome, setOutcome] = useState<Outcome>();
  const [attemptedId, setAttemptedId] = useState<string>();
  const { colors, fontSize } = theme;
  const muted = { color: colors.foregroundMuted, fontSize: fontSize?.sm ?? 13 };
  const ready = settings.status === "ready";
  const links = ready ? orderProjects(data?.links, settings.values.projectIds) : undefined;
  const unavailable = data?.unavailable;
  const hidden = new Set(ready ? settings.values.hiddenProjectIds : []);
  const count = links?.length ?? 0;
  const tabs = links?.filter((link) => !hidden.has(link.projectId)).map((link) => link.projectId) ?? [];
  const customOrder = ready && settings.values.projectIds.length > 0;
  const movedIndex = outcome?.movedId ? links?.findIndex((link) => link.projectId === outcome.movedId) : undefined;
  const wasReset = outcome?.reset;

  // The button just pressed is disabled when a project reaches either end and after a reset, which drops keyboard focus
  // on web. Its row takes focus, not the opposite arrow, so one press too many does not move the project back.
  const landing = useRef<View>(null);
  const [ringed, setRinged] = useState(false);
  useEffect(() => {
    const node = landing.current as { focus(): void; matches(selector: string): boolean } | null;
    if (layout.platform !== "web" || !node || !(wasReset || movedIndex === 0 || movedIndex === count - 1)) return;
    node.focus();
    setRinged(node.matches(":focus-visible"));
  }, [movedIndex, count, wasReset, layout.platform]);
  // React Native Web hides Paseo's focus ring on a view that only code can focus. A row's ring is inset, because its card
  // clips; the reset ring goes around its card, which would cover it.
  const landingProps: ViewProps & { ref: typeof landing } = {
    ref: landing, tabIndex: -1, onBlur: () => setRinged(false),
    style: ringed && { outlineStyle: "solid", outlineWidth: 2, outlineOffset: wasReset ? 2 : -2, outlineColor: colors.accent, borderRadius: 8 },
  };

  async function report(saved: Promise<boolean>, result: Outcome, projectId?: string) {
    setOutcome(undefined);
    setAttemptedId(projectId);
    const ok = await saved;
    if (ok) setOutcome(result);
    // iOS has no live regions, so VoiceOver needs telling.
    if (layout.platform === "ios") AccessibilityInfo.announceForAccessibility(ok ? result.text : "Change not saved");
  }

  function move(from: number, to: number) {
    // Buttons stay enabled while saving, so the list does not flash on every move.
    if (settings.status !== "ready" || settings.saving || !links) return;
    const movedId = links[from].projectId;
    const ids = links.map((link) => link.projectId);
    const listed = new Set(ids);
    ids.splice(to, 0, ...ids.splice(from, 1));
    // Keep saved slots for projects missing from this lookup.
    let slot = 0;
    const projectIds = settings.values.projectIds.map((id) => listed.has(id) ? ids[slot++] : id);
    projectIds.push(...ids.slice(slot));
    // Passing a hidden project moves the row but not its tab.
    const tab = ids.filter((id) => !hidden.has(id)).indexOf(movedId);
    const text = tab < 0 ? "Moved, still hidden"
      : `${tab === tabs.indexOf(movedId) ? "Moved, still" : "Moved to"} tab ${tab + 1} of ${tabs.length}`;
    void report(settings.save({ ...settings.values, projectIds }, settings.revision), { movedId, text }, movedId);
  }

  function reset() {
    if (settings.saving) return;
    const saved = settings.status === "ready"
      ? settings.save({ ...settings.values, projectIds: [] }, settings.revision)
      : settings.reset();
    void report(saved, { text: "Alphabetical order restored", reset: true });
  }

  function setVisible(projectId: string, visible: boolean) {
    if (settings.status !== "ready" || settings.saving || hidden.has(projectId) !== visible) return;
    const hiddenProjectIds = visible
      ? settings.values.hiddenProjectIds.filter((id) => id !== projectId)
      : [...settings.values.hiddenProjectIds, projectId];
    void report(settings.save({ ...settings.values, hiddenProjectIds }, settings.revision), {
      text: `${visible ? "Project shown" : "Project hidden"}, ${tabs.length + (visible ? 1 : -1)} of ${count} shown`,
    }, projectId);
  }

  // React Native Web toggles a switch with Enter only, and Space must not scroll.
  function toggleWithSpace(event: { key: string; repeat?: boolean; preventDefault(): void }, projectId: string) {
    if (event.key !== " ") return;
    event.preventDefault();
    if (!event.repeat) setVisible(projectId, hidden.has(projectId));
  }

  const loading = settings.status === "loading" || (ready && !data && !live.isError);
  const failure = settings.saveError && (
    <SettingsAction label="Change not saved" error={settings.saveError} actionLabel="Reload"
      disabled={settings.saving} onPress={() => { void settings.reload(); }} />
  );
  const failedRow = failure && links?.some((link) => link.projectId === attemptedId) ? attemptedId : undefined;

  return (
    <SettingsSection title="Project tabs"
      info="Lific shows a tab for each project that is turned on, in this order, and opens the first one. A project you turn off stays linked and keeps its place. Newly linked projects join at the end. Applies to this host."
      trailing={(
        // Paseo's trailing slot has no height of its own, so text that can shrink disappears.
        <Text accessibilityLiveRegion="polite" numberOfLines={1} style={[muted, { flexShrink: 0, marginEnd: 4 }]}>
          {settings.saving ? "Saving…" : failure ? "Change not saved" : outcome?.text ?? (count ? `${tabs.length} of ${count} shown` : "")}
        </Text>
      )}>
      {settings.status === "error" && !failure && (
        <SettingsCard>
          <SettingsAction label="Could not load project settings" error={settings.error} actionLabel="Retry"
            onPress={() => { void settings.reload(); }} />
        </SettingsCard>
      )}
      {settings.status === "invalid" && (
        <SettingsCard>
          <SettingsAction label="Saved project settings are not valid" hint="Reset shows every project in alphabetical order"
            error={settings.error} actionLabel="Reset" disabled={settings.saving} onPress={reset} />
        </SettingsCard>
      )}
      {live.isError && (
        <SettingsCard>
          <SettingsAction label={data ? "Could not refresh linked projects" : "Could not load linked projects"}
            hint={data ? "Showing the last saved list" : "Check Lific CLI authentication on this host"}
            actionLabel={live.isFetching ? "Retrying…" : "Retry"} disabled={live.isFetching}
            onPress={() => { void live.refetch(); }} />
        </SettingsCard>
      )}
      {!!unavailable?.length && (
        <Notice theme={theme}>{`Could not resolve: ${unavailable.join(", ")}. Any saved position is kept.`}</Notice>
      )}
      {loading && (
        <SettingsCard>
          <Text accessibilityLiveRegion="polite" style={[muted, { padding: 16 }]}>Loading projects…</Text>
        </SettingsCard>
      )}
      {links?.length === 0 && !unavailable?.length && !live.isError && (
        <SettingsCard>
          <SettingsAction label="No linked projects" hint="Run lific bind in a project on this host, then check again"
            actionLabel={live.isFetching ? "Checking…" : "Check again"} disabled={live.isFetching}
            onPress={() => { void live.refetch(); }} />
        </SettingsCard>
      )}
      {!!links?.length && (
        <SettingsCard>
          {links.map((link, index) => {
            const { projectId, paseoName: name } = link;
            const tab = tabs.indexOf(projectId);
            const moved = index === movedIndex;
            const button = { theme, compact: layout.compact, raised: true };
            const arrows = count > 1 && (
              // Lines the last arrow up with the card's edge, not its larger tap target.
              <View style={{ flexDirection: "row", justifyContent: "flex-end", marginEnd: layout.compact ? 4 : 8 }}>
                <IconButton {...button} icon="ArrowUpToLine" label={`Move ${name} to first`}
                  disabled={index === 0} onPress={() => move(index, 0)} />
                <IconButton {...button} icon="ArrowUp" label={`Move ${name} up`}
                  disabled={index === 0} onPress={() => move(index, index - 1)} />
                <IconButton {...button} icon="ArrowDown" label={`Move ${name} down`}
                  disabled={index === count - 1} onPress={() => move(index, index + 1)} />
              </View>
            );
            return (
              <View key={projectId} {...(moved ? landingProps : undefined)}
                style={[{ backgroundColor: moved ? colors.surface2 : "transparent" }, moved && landingProps.style]}>
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <View style={{ minWidth: 16, marginStart: 16, alignItems: "center" }}>
                    {tab < 0
                      ? <Icon name="EyeOff" size={16} color={colors.foregroundMuted} />
                      : <Text accessibilityLabel={`Tab ${tab + 1}`} style={muted}>{tab + 1}</Text>}
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }} {...(layout.platform === "web" ? {
                    onKeyDown: (event: Parameters<typeof toggleWithSpace>[0]) => toggleWithSpace(event, projectId),
                  } : undefined)}>
                    <SettingsSwitch label={name} hint={`${link.identifier}${tab < 0 ? " · Hidden" : tab === 0 ? " · Opens first" : ""}`}
                      value={tab >= 0} onValueChange={(visible) => setVisible(projectId, visible)} />
                  </View>
                  {!layout.compact && arrows}
                </View>
                {/* A phone has no room for the arrows beside the name. */}
                {layout.compact && arrows && <View style={{ marginTop: -12, paddingBottom: 4 }}>{arrows}</View>}
                {failedRow === projectId && <View style={{ marginStart: 32 }}>{failure}</View>}
              </View>
            );
          })}
        </SettingsCard>
      )}
      {failure && !failedRow && <SettingsCard>{failure}</SettingsCard>}
      {count > 0 && !tabs.length && (
        <Notice theme={theme}>Every project is hidden, so Lific has no tabs to show. Turn a project on to bring its tab back.</Notice>
      )}
      {count > 1 && (
        <View {...(wasReset ? landingProps : undefined)}>
          <SettingsCard>
            <SettingsAction label="Alphabetical order" actionLabel="Reset" disabled={!customOrder} onPress={reset}
              hint={customOrder ? "Replaces your order. Hidden projects stay hidden." : "In use. Move a project to set your own order."} />
          </SettingsCard>
        </View>
      )}
    </SettingsSection>
  );
}
