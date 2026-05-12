import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "../api/client";
import type { IdentityOverviewResponse } from "../api/types";

export function useIdentityOverview(enabled: boolean) {
  return useQuery({
    queryKey: ["identity-overview"],
    queryFn: () => apiFetch<IdentityOverviewResponse>("/identity/overview"),
    enabled,
    throwOnError: false,
    retry: 1,
  });
}
