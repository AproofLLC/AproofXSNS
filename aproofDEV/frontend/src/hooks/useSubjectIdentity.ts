import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "../api/client";
import type { SubjectIdentityDetail } from "../api/types";

export function useSubjectIdentity(subjectId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ["subject-identity", subjectId],
    queryFn: () => apiFetch<SubjectIdentityDetail>(`/subjects/${subjectId}/identity`),
    enabled: Boolean(subjectId) && enabled,
    throwOnError: false,
    retry: 1,
  });
}
