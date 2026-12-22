import { useSettings, type PluginSurfaceProps } from "@getpaseo/plugin/client";
import { SettingsAction, SettingsCard, SettingsRow, SettingsSection, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Text, View } from "react-native";
import { orderProjects, projectOrderSettings } from "../shared/project-order";
import { useLinkedProjects } from "./linked-projects";
import { IconButton, Notice } from "./ui";

export function ProjectOrder({ host, theme, layout }: PluginSurfaceProps) {
  const settings = useSettings(projectOrderSettings);
  const { live, data } = useLinkedProjects(host.id);
  const [outcome, setOutcome] = useState<{ movedId?: string; text: string }>();
  const { colors, fontSize } = theme;
  const muted = { color: colors.foregroundMuted, fontSize: fontSize?.sm ?? 13 };
  const ready = settings.status === "ready";
  const links = ready ? orderProjects(data?.links, settings.values.projectIds) : undefined;
  const unavailable = data?.unavailable;
  const hidden = new Set(ready ? settings.values.hiddenProjectIds : []);
  const count = links?.length ?? 0;
  const movedIndex = outcome?.movedId ? links?.findIndex((link) => link.projectId === outcome.movedId) : undefined;

  // At either end the arrow just pressed is disabled, which drops keyboard focus on web. The row takes it, not the
  // opposite arrow, so one press too many does not move the project back.
  const movedRow = useRef<View>(null);
  useEffect(() => {
    if (layout.platform === "web" && (movedIndex === 0 || movedIndex === count - 1)) movedRow.current?.focus();
  }, [movedIndex, count, layout.platform]);

  async function report(saved: Promise<boolean>, result: { movedId?: string; text: string }) {
    setOutcome(undefined);
    const ok = await saved;
    if (ok) setOutcome(result);
    // iOS has no live regions, so VoiceOver needs telling.
    if (layout.platform === "ios") AccessibilityInfo.announceForAccessibility(ok ? result.text : "Project order not saved");
  }

  function move(from: number, to: number) {
    // Buttons stay enabled while saving, so the list does not flash on every move.
    if (settings.status !== "ready" || settings.saving || !links) return;
    const movedId = links[from].projectId;
    const ids = links.map((link) => link.projectId);
    const visibleIds = new Set(ids);
    ids.splice(to, 0, ...ids.splice(from, 1));
    // Keep saved slots for projects missing from this lookup.
    let slot = 0;
    const projectIds = settings.values.projectIds.map((id) => visibleIds.has(id) ? ids[slot++] : id);
    projectIds.push(...ids.slice(slot));
    void report(settings.save({ ...settings.values, projectIds }, settings.revision), {
      movedId, text: `Moved to ${to + 1} of ${ids.length}`,
    });
  }

  function reset() {
    if (settings.saving) return;
    const saved = settings.status === "ready"
      ? settings.save({ ...settings.values, projectIds: [] }, settings.revision)
      : settings.reset();
    void report(saved, { text: "Alphabetical order restored" });
  }

  function setVisible(projectId: string, visible: boolean, name: string) {
    if (settings.status !== "ready" || settings.saving || hidden.has(projectId) !== visible) return;
    const hiddenProjectIds = visible
      ? settings.values.hiddenProjectIds.filter((id) => id !== projectId)
      : [...settings.values.hiddenProjectIds, projectId];
    void report(settings.save({ ...settings.values, hiddenProjectIds }, settings.revision), {
      text: visible ? `${name} is visible` : `${name} is hidden`,
    });
  }

  let message: string | undefined;
  if (settings.status === "loading") message = "Loading project order…";
  else if (ready && !data && !live.isError) message = "Loading linked projects…";
  else if (links && links.length < 2 && !unavailable?.length) {
    message = links.length
      ? `${links[0].paseoName} is the only linked project. You can change its visibility below.`
      : "No Paseo projects are linked to Lific on this host. Run lific bind in a repository to link it.";
  }

  const ordering = (
    <SettingsSection title="Project order"
      info="Sets the order of the project tabs in Lific on this host. The first visible project opens by default. Newly linked projects are added to the end."
      trailing={(
        // Paseo's trailing slot has no height of its own, so text that can shrink disappears.
        <Text accessibilityLiveRegion="polite" numberOfLines={1} style={[muted, { flexShrink: 0 }]}>
          {settings.saving ? "Saving…" : outcome?.text}
        </Text>
      )}>
      {settings.saveError && (
        <SettingsCard>
          <SettingsAction label="Project preferences not saved" error={settings.saveError} actionLabel="Reload"
            disabled={settings.saving} onPress={() => { void settings.reload(); }} />
        </SettingsCard>
      )}
      {settings.status === "error" && !settings.saveError && (
        <SettingsCard>
          <SettingsAction label="Could not load the project order" error={settings.error} actionLabel="Retry"
            onPress={() => { void settings.reload(); }} />
        </SettingsCard>
      )}
      {settings.status === "invalid" && (
        <SettingsCard>
          <SettingsAction label="Saved project order is not valid" hint="Reset restores alphabetical order"
            error={settings.error} actionLabel="Reset" disabled={settings.saving} onPress={reset} />
        </SettingsCard>
      )}
      {live.isError && (
        <SettingsCard>
          <SettingsAction label={data ? "Could not refresh linked projects" : "Could not load linked projects"}
            hint={data ? "Showing the last saved list." : "Check Lific CLI authentication on this host."}
            actionLabel={live.isFetching ? "Retrying…" : "Retry"} disabled={live.isFetching}
            onPress={() => { void live.refetch(); }} />
        </SettingsCard>
      )}
      {!!unavailable?.length && (
        <Notice theme={theme}>{`Could not resolve: ${unavailable.join(", ")}. Any saved position is kept.`}</Notice>
      )}
      {message && (
        <SettingsCard>
          <Text accessibilityLiveRegion="polite" style={[muted, { padding: 16 }]}>{message}</Text>
        </SettingsCard>
      )}
      {links && links.length > 1 && (
        <SettingsCard>
          {links.map((link, index) => {
            const button = { theme, compact: layout.compact, raised: true };
            const moved = index === movedIndex;
            return (
              <View key={link.projectId} ref={moved ? movedRow : undefined} tabIndex={moved ? -1 : undefined}
                style={{ backgroundColor: moved ? colors.surface2 : "transparent" }}>
                <SettingsRow label={link.paseoName} hint={link.identifier}>
                  {/* Lines the last arrow up with the row's edge, not its larger tap target. */}
                  <View style={{ flexDirection: "row", marginEnd: layout.compact ? -12 : -8 }}>
                    <IconButton {...button} icon="ArrowUpToLine" label={`Move ${link.paseoName} to first`}
                      disabled={index === 0} onPress={() => move(index, 0)} />
                    <IconButton {...button} icon="ArrowUp" label={`Move ${link.paseoName} up`}
                      disabled={index === 0} onPress={() => move(index, index - 1)} />
                    <IconButton {...button} icon="ArrowDown" label={`Move ${link.paseoName} down`}
                      disabled={index === links.length - 1} onPress={() => move(index, index + 1)} />
                  </View>
                </SettingsRow>
              </View>
            );
          })}
        </SettingsCard>
      )}
      {settings.status === "ready" && !!links && links.length > 1 && (
        <SettingsCard>
          <SettingsAction label="Default order" hint="Alphabetical by project name" actionLabel="Reset"
            disabled={!settings.values.projectIds.length} onPress={reset} />
        </SettingsCard>
      )}
    </SettingsSection>
  );
  return (
    <>
      {ordering}
      {!!links?.length && (
        <SettingsSection title="Project visibility"
          info="Hidden projects stay linked and keep their place in the order. Turn a project back on to restore its tab on this host.">
          <SettingsCard>
            {links.map((link) => (
              <SettingsSwitch key={link.projectId} label={link.paseoName} hint={link.identifier}
                value={!hidden.has(link.projectId)} disabled={settings.saving}
                onValueChange={(visible) => setVisible(link.projectId, visible, link.paseoName)} />
            ))}
            {settings.saveError && (
              <SettingsAction label="Project preferences not saved" error={settings.saveError} actionLabel="Reload"
                disabled={settings.saving} onPress={() => { void settings.reload(); }} />
            )}
          </SettingsCard>
        </SettingsSection>
      )}
    </>
  );
}
