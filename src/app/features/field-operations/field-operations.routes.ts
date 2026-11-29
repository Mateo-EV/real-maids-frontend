import { Routes } from "@angular/router"
import { authGuard } from "@/app/features/auth/presentation/guards/auth.guard"
import { provideCatalogToast } from "@/app/shared/notifications/catalog-toast"

export const FIELD_OPERATIONS_ROUTES: Routes = [
  {
    // T1/S1: the own-profile page is not an HR destination. The legacy `/admin/staff/me` link keeps
    // working through this redirect, and it is declared before the numeric `:id` child so `me`
    // never resolves as a staff record. The router resolves redirects before guards, so
    // authentication gating stays on the frame the redirect targets.
    path: "me",
    pathMatch: "full",
    redirectTo: "/admin/staff"
  },
  {
    // One persistent RRHH frame: the section tabs are siblings of the outlet, and each routed
    // consumer keeps its own complete route-local toast scope. The frame keeps an initial check,
    // and every child re-checks the same guard: a parent `canActivate` does not run again when the
    // router reuses the frame, so a sibling tab would otherwise skip the session check.
    path: "",
    title: "Personal | The Real Maids",
    canActivate: [authGuard],
    loadComponent: () =>
      import("./presentation/pages/rrhh-shell/rrhh-shell").then(component => component.RrhhShell),
    children: [
      {
        path: "",
        title: "Personal | The Real Maids",
        canActivate: [authGuard],
        providers: provideCatalogToast(),
        loadComponent: () =>
          import("./presentation/pages/staff-page/staff-page").then(
            component => component.StaffPage
          )
      },
      {
        // S2/S6: the HR review queue. Static before `:id`, so the queue never resolves as a staff id.
        path: "absences",
        title: "Ausencias del personal | The Real Maids",
        canActivate: [authGuard],
        providers: provideCatalogToast(),
        loadComponent: () =>
          import("./presentation/pages/staff-absences-review-page/staff-absences-review-page").then(
            component => component.StaffAbsencesReviewPage
          )
      },
      {
        path: ":id",
        title: "Detalle de personal | The Real Maids",
        canActivate: [authGuard],
        providers: provideCatalogToast(),
        loadComponent: () =>
          import("./presentation/pages/staff-detail-page/staff-detail-page").then(
            component => component.StaffDetailPage
          )
      }
    ]
  }
]
