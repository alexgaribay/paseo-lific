import type { PluginClientContext, PluginSidebarItemProps } from "@getpaseo/plugin/client";
import { SidebarRow } from "@getpaseo/plugin/client/ui";
import svg from "./client/lific.svg";
import { LinkedProjects } from "./client/projects";
import { ProjectOrder } from "./client/project-order";
import { projectOrderSettings } from "./shared/project-order";
import { lificBackgroundRefreshMs, refreshTicketCacheRpc } from "./shared/projects";
import { ticketAttachments } from "./shared/ticket-attachments";
import { TicketScreen, ticketScreenId } from "./client/ticket";
import { TicketChatComposer, TicketChatProject } from "./client/ticket-chat";

const screenId = "linked-projects";

function LificItem({ currentScreen, openScreen }: PluginSidebarItemProps) {
  return (
    <SidebarRow label="Lific" icon={{ svg }} active={currentScreen?.screenId === screenId || currentScreen?.screenId === ticketScreenId}
      onPress={() => openScreen({ screenId })} />
  );
}

export default function contribute(client: PluginClientContext) {
  const settingsId = projectOrderSettings.id;
  const removeAttachmentSource = client.addAttachmentSource(ticketAttachments);
  const removeChatProject = client.addNewWorkspaceItem({ id: "ticket-chat-project", Component: TicketChatProject });
  const removeChatComposer = client.addComposerItem({ id: "ticket-chat-composer", Component: TicketChatComposer });
  const removeSettings = client.addSettingsScreen({
    id: settingsId, title: "Projects", icon: "SlidersHorizontal", Component: ProjectOrder,
  });
  const removeScreen = client.addScreen({
    id: screenId, title: "Lific",
    Component: (props) => <LinkedProjects {...props} onManageProjects={() => client.openSettings(settingsId)} />,
  });
  const removeTicketScreen = client.addScreen({
    id: ticketScreenId, title: ({ ticket }) => ticket || "Lific ticket", Component: TicketScreen,
  });
  const removeItem = client.addSidebarHeaderItem({ id: screenId, title: "Lific", Component: LificItem });
  let stopped = false;
  let refreshTimer: ReturnType<typeof setTimeout> | undefined;
  async function refresh() {
    try {
      await client.rpc(refreshTicketCacheRpc, {});
    } catch {
      // An offline host can recover on the next tick or reconnect.
    } finally {
      if (!stopped) refreshTimer = setTimeout(refresh, lificBackgroundRefreshMs);
    }
  }
  void refresh();
  return () => {
    stopped = true;
    clearTimeout(refreshTimer);
    removeItem();
    removeTicketScreen();
    removeScreen();
    removeSettings();
    removeChatComposer();
    removeChatProject();
    removeAttachmentSource();
  };
}
