import { InjectionToken } from "@angular/core"

/**
 * Feature-local seam of the RRHH frame (T3/S3). The module totals moved from the directory page
 * into this persistent shell, so the routed consumers no longer own them; a consumer that performs a
 * confirmed write which may move a staff count only reports it here. The frame decides how the
 * totals are re-read, keeping one owner for the four cards and their keys.
 *
 * It is provided by `RrhhShell`, which means a standalone consumer — a spec or another frame —
 * observes nothing and dispatches nothing: the seam is optional and never a fallback read.
 */
export interface RrhhMetricsRefresh {
  /** One finite forced re-read of the two staff totals this frame renders. */
  requestStaffTotalsRefresh(): void
}

export const RRHH_METRICS_REFRESH = new InjectionToken<RrhhMetricsRefresh>("RRHH_METRICS_REFRESH")
