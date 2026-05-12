import type { QueryClient } from "@tanstack/react-query";
import { refetchSubjectScopedQueries } from "./refetch-subject-scoped-queries";

/**
 * After demo sandbox mutations, refetch every read model that backs the identity lifecycle tabs
 * (Behavior, Proof History, Failure Intelligence, Traceability, Identity, Overview) so no tab
 * keeps stale rows while another tab shows fresh engine output.
 */
export async function refreshAllLifecycleViews(qc: QueryClient, subjectId: string): Promise<void> {
  await refetchSubjectScopedQueries(qc, subjectId);
  await qc.invalidateQueries({ queryKey: ["overview", subjectId] });
  await qc.refetchQueries({ queryKey: ["overview", subjectId] });
  await qc.invalidateQueries({ queryKey: ["subjects", subjectId, "overview"] });
  await qc.invalidateQueries({ queryKey: ["identity-overview"] });
  await qc.refetchQueries({ queryKey: ["identity-overview"] });
  await qc.invalidateQueries({ queryKey: ["demo-state"] });
  await qc.refetchQueries({
    predicate: (q) => {
      const k = q.queryKey;
      if (!Array.isArray(k) || k.length < 1) return false;
      const h = k[0];
      return h === "proof" || h === "failure" || h === "lineage" || h === "event";
    },
  });
}
