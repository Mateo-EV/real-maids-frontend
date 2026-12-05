import { staffGuard } from "@/app/features/auth/presentation/guards/auth.guard"
import { Routes } from "@angular/router"

/**
 * WP11 T2 / S3–S4 — the field staff experience at `/staff`.
 *
 * It is the third protected family, composed exactly like `/admin` and `/portal`: one guarded lazy
 * shell with its own children, protected by the same shared audience decision, so a field staff
 * session never reaches the backoffice or the customer portal and neither of those audiences reaches
 * this tree.
 *
 * `/staff` opens the member's weekly agenda, which is the first section of this experience. Every
 * later section adds its route together with its consumer, so no dead destination is created here;
 * «Mis servicios» and «Mis ausencias» stay reachable at their own paths.
 *
 * T3 adds `agenda`: the same shared weekly view the customer portal mounts, reading the existing
 * date-only `GET /api/agenda` window. The guard and the documented permissions of that endpoint are
 * unchanged; no agenda permission is inferred from the role label.
 */
export const STAFF_ROUTES: Routes = [
  {
    path: "staff",
    canActivate: [staffGuard],
    loadComponent: () =>
      import("./presentation/components/staff-shell/staff-shell").then(
        component => component.StaffShell
      ),
    children: [
      // T3/S3: the member's own week is the first view of the experience («en primera vista»).
      // Services, their detail and absences keep their own routes and deep links.
      { path: "", pathMatch: "full", redirectTo: "agenda" },
      {
        path: "services",
        title: "Mis servicios | The Real Maids",
        loadComponent: () =>
          import("./presentation/pages/staff-services-page/staff-services-page").then(
            component => component.StaffServicesPage
          )
      },
      {
        path: "services/:id",
        title: "Detalle del servicio | The Real Maids",
        loadComponent: () =>
          import("./presentation/pages/staff-service-detail-page/staff-service-detail-page").then(
            component => component.StaffServiceDetailPage
          )
      },
      {
        // S2/S6: the employee's own absence requests, with their reason visible only to them.
        path: "absences",
        title: "Mis ausencias | The Real Maids",
        loadComponent: () =>
          import("./presentation/pages/staff-absences-page/staff-absences-page").then(
            component => component.StaffAbsencesPage
          )
      },
      // T3/S2–S5: the staff member's own week, drawn by the same shared view the portal mounts and
      // listed first by the shell. `read: "operations"` keeps the existing date-only
      // `GET /api/agenda`, whose caller scope is the staff assignment (`ASIGNACION_LEER_PROPIA`): no
      // staff id travels and no permission is inferred from the role label. It is also the empty
      // child's target, so the bare `/staff` entry opens it first.
      {
        path: "agenda",
        title: "Mi agenda | The Real Maids",
        data: { ownAgenda: { read: "operations", detail: "/staff/services" } },
        loadComponent: () =>
          import("@/app/features/operations/presentation/pages/weekly-own-agenda-page/weekly-own-agenda-page").then(
            component => component.WeeklyOwnAgendaPage
          )
      }
    ]
  }
]
