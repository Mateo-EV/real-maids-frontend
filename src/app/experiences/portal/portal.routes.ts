import { portalGuard } from "@/app/features/auth/presentation/guards/auth.guard"
import { Routes } from "@angular/router"
import { portalPendingLeaveGuard } from "./presentation/navigation/portal-support-create-leave.guard"

/**
 * WP10 T2 / S4 — the customer experience at `/portal`, composed exactly like the admin experience:
 * one guarded lazy shell with its own children. The audience guard is the same decision the admin
 * tree uses, so a staff session never renders the portal and a customer never reaches `/admin`.
 *
 * `/portal` opens the first implemented section, the customer's weekly agenda. Every later section
 * adds its route and its navigation entry in the same slice that connects its consumer, so no dead
 * destination is created here: `agenda` (the customer's own week, T3), `requests` (own service
 * requests), `services` (own service orders), `support` (own support attentions, list, own creation
 * and detail) and `profile` (own profile, WP10 T7) are all implemented and reachable by their own
 * paths; the empty child only decides which one opens on entry.
 */
export const PORTAL_ROUTES: Routes = [
  {
    path: "portal",
    canActivate: [portalGuard],
    loadComponent: () =>
      import("./presentation/components/portal-shell/portal-shell").then(
        component => component.PortalShell
      ),
    children: [
      // T3/S3: the customer's own week is the first view of the experience («en primera vista»).
      // Requests, services, support and profile keep their own routes and deep links.
      { path: "", pathMatch: "full", redirectTo: "agenda" },
      {
        path: "requests",
        title: "Mis solicitudes | The Real Maids",
        loadComponent: () =>
          import("./presentation/pages/portal-requests-page/portal-requests-page").then(
            component => component.PortalRequestsPage
          )
      },
      // Declared after `requests`, so the static section path always wins over the id segment.
      {
        path: "requests/:id",
        title: "Detalle de solicitud | The Real Maids",
        loadComponent: () =>
          import("./presentation/pages/portal-request-detail-page/portal-request-detail-page").then(
            component => component.PortalRequestDetailPage
          )
      },
      // Own service orders (WP10 T4). The static list precedes its own `:id` child.
      {
        path: "services",
        title: "Mis servicios | The Real Maids",
        loadComponent: () =>
          import("./presentation/pages/portal-services-page/portal-services-page").then(
            component => component.PortalServicesPage
          )
      },
      {
        path: "services/:id",
        title: "Detalle del servicio | The Real Maids",
        loadComponent: () =>
          import("./presentation/pages/portal-service-detail-page/portal-service-detail-page").then(
            component => component.PortalServiceDetailPage
          )
      },
      // Own support attentions (WP10 T5). The static list precedes its own `:id` child.
      {
        path: "support",
        title: "Soporte | The Real Maids",
        loadComponent: () =>
          import("./presentation/pages/portal-support-page/portal-support-page").then(
            component => component.PortalSupportPage
          )
      },
      // Own attention creation (WP10 T6). Static before `support/:id`, so `new` is never taken for
      // an id. The pending write owns the leave decision; a confirmed creation always leaves.
      {
        path: "support/new",
        title: "Nueva atención | The Real Maids",
        canDeactivate: [portalPendingLeaveGuard],
        loadComponent: () =>
          import("./presentation/pages/portal-support-create-page/portal-support-create-page").then(
            component => component.PortalSupportCreatePage
          )
      },
      {
        path: "support/:id",
        title: "Detalle de atención | The Real Maids",
        loadComponent: () =>
          import("./presentation/pages/portal-support-detail-page/portal-support-detail-page").then(
            component => component.PortalSupportDetailPage
          )
      },
      // Own profile (WP10 T7). A static leaf: `GET`/`PUT /api/clientes/me` are caller-scoped, so no
      // id child, no local guard and no local provider exist.
      {
        path: "profile",
        title: "Mi perfil | The Real Maids",
        loadComponent: () =>
          import("./presentation/pages/portal-profile-page/portal-profile-page").then(
            component => component.PortalProfilePage
          )
      },
      // T3/S2–S5: the customer's own week. A static leaf with no id child, drawn by the one shared
      // view the staff experience also mounts; its route data names the customer-own read and the
      // portal's order detail, so a card can never open another audience's page. It is also the
      // empty child's target, so the bare `/portal` entry opens it first.
      {
        path: "agenda",
        title: "Mi agenda | The Real Maids",
        data: { ownAgenda: { read: "own", detail: "/portal/services" } },
        loadComponent: () =>
          import("@/app/features/operations/presentation/pages/weekly-own-agenda-page/weekly-own-agenda-page").then(
            component => component.WeeklyOwnAgendaPage
          )
      }
    ]
  }
]
