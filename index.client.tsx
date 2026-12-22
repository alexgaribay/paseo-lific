import type { PluginClientContext, PluginSidebarItemProps } from "@getpaseo/plugin/client";
import { SidebarRow } from "@getpaseo/plugin/client/ui";
import svg from "./client/lific.svg";
import { LinkedProjects } from "./client/projects";
import { TicketScreen, ticketScreenId } from "./client/ticket";

const screenId = "linked-projects";

function LificItem({ currentScreen, openScreen }: PluginSidebarItemProps) {
  return (
    <SidebarRow label="Lific" icon={{ svg }} active={currentScreen?.screenId === screenId || currentScreen?.screenId === ticketScreenId}
      onPress={() => openScreen({ screenId })} />
  );
}

export default function contribute(client: PluginClientContext) {
  const removeScreen = client.addScreen({ id: screenId, title: "Lific", Component: LinkedProjects });
  const removeTicketScreen = client.addScreen({
    id: ticketScreenId, title: ({ ticket }) => ticket || "Lific ticket", Component: TicketScreen,
  });
  const removeItem = client.addSidebarHeaderItem({ id: screenId, title: "Lific", Component: LificItem });
  return () => {
    removeItem();
    removeTicketScreen();
    removeScreen();
  };
}
