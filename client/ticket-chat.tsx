import type { PluginAttachmentItem } from "@getpaseo/plugin";
import { useComposer, useNewWorkspace, type PluginComposerItemProps, type PluginNewWorkspaceItemProps } from "@getpaseo/plugin/client";
import { useEffect, useSyncExternalStore } from "react";
import { Text } from "react-native";
import { ticketAttachments } from "../shared/ticket-attachments";

interface Handoff {
  hostId: string;
  projectId: string;
  item: PluginAttachmentItem;
}

let pending: (Handoff & { expiresAt: number }) | undefined;
let ready: Handoff | undefined;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const snapshot = () => ready;

function setReady(next: Handoff | undefined) {
  ready = next;
  for (const listener of listeners) listener();
}

export function openTicketChat(handoff: Handoff, openProject: () => void) {
  setReady(undefined);
  pending = { ...handoff, expiresAt: Date.now() + 15_000 };
  try {
    openProject();
  } catch (error) {
    pending = undefined;
    throw error;
  }
}

// The composer exposes its kind and host, but only the workspace setup exposes the chosen project.
export function TicketChatProject({ theme, layout }: PluginNewWorkspaceItemProps) {
  const { host, project } = useNewWorkspace();
  const projectId = project?.id;
  const queued = useSyncExternalStore(subscribe, snapshot, snapshot);
  useEffect(() => {
    if (!projectId || pending?.hostId !== host.id) return;
    const handoff = pending;
    pending = undefined;
    if (handoff.projectId !== projectId || handoff.expiresAt <= Date.now()) return;
    setReady(handoff);
    return () => { if (ready === handoff) setReady(undefined); };
  }, [host.id, projectId]);
  // Compact Paseo mounts composer items only once the model controls open.
  if (!layout.compact || queued?.hostId !== host.id || queued.projectId !== projectId) return null;
  return (
    <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.foregroundMuted, fontSize: theme.fontSize?.sm ?? 13 }}>
      Open model controls to attach {queued.item.identifier}.
    </Text>
  );
}

export function TicketChatComposer({ host }: PluginComposerItemProps) {
  const composer = useComposer();
  const handoff = useSyncExternalStore(subscribe, snapshot, snapshot);
  useEffect(() => {
    if (!handoff || ready !== handoff || host.id !== handoff.hostId || composer.context !== "new-workspace") return;
    setReady(undefined);
    if (!composer.attachments.some(({ sourceId, item }) => sourceId === ticketAttachments.id && item.id === handoff.item.id)) {
      composer.addAttachment({ sourceId: ticketAttachments.id, item: handoff.item });
    }
  }, [composer, handoff, host.id]);
  return null;
}
