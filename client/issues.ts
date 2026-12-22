import { useRpc } from "@getpaseo/plugin/client";
import { skipToken, useQuery } from "@tanstack/react-query";
import { cachedIssuesRpc, lificFreshForMs, openIssuesRpc } from "../shared/projects";

/** Open tickets for a linked project: live from Lific, or the host's saved copy until that arrives. */
export function useOpenIssues(hostId: string, selection: { projectId: string; identifier: string } | undefined) {
  const listIssues = useRpc(openIssuesRpc);
  const readIssues = useRpc(cachedIssuesRpc);
  const live = useQuery({
    queryKey: ["paseo-lific", "open-issues", hostId, selection],
    queryFn: selection ? () => listIssues(selection) : skipToken,
    staleTime: lificFreshForMs,
    retry: false,
  });
  const cached = useQuery({
    queryKey: ["paseo-lific", "cached-issues", hostId, selection],
    queryFn: selection && !live.data ? () => readIssues(selection) : skipToken,
    retry: false,
  });
  return {
    live,
    data: live.data ?? cached.data?.data,
    updatedAt: live.data ? live.dataUpdatedAt : cached.data?.savedAt,
  };
}
