import { useRpc } from "@getpaseo/plugin/client";
import { skipToken, useQuery } from "@tanstack/react-query";
import { cachedProjectsRpc, lificFreshForMs, linkedProjectsRpc } from "../shared/projects";

export function useLinkedProjects(hostId: string) {
  const list = useRpc(linkedProjectsRpc);
  const read = useRpc(cachedProjectsRpc);
  const live = useQuery({
    queryKey: ["paseo-lific", "linked-projects", hostId],
    queryFn: () => list({}),
    staleTime: lificFreshForMs,
    retry: false,
  });
  const cached = useQuery({
    queryKey: ["paseo-lific", "cached-projects", hostId],
    queryFn: live.data ? skipToken : () => read({}),
    retry: false,
  });
  return { live, data: live.data ?? cached.data?.data };
}
