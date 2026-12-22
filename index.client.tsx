import type { PluginClientContext, PluginSidebarItemProps } from "@getpaseo/plugin/client";
import { SidebarRow } from "@getpaseo/plugin/client/ui";
import svg from "./client/lific.svg";
import { LinkedProjects } from "./client/projects";

function LificItem({ openPopover }: PluginSidebarItemProps) {
  return <SidebarRow label="Lific" icon={{ svg }} onPress={() => openPopover(LinkedProjects)} />;
}

export default function contribute(client: PluginClientContext) {
  return client.addSidebarHeaderItem({ id: "linked-projects", title: "Lific", Component: LificItem });
}
