import { AppLocale } from "./locale"

/**
 * T9/S1–S2 — English titles of the private static routes of `/admin` and `/portal`.
 *
 * The key is the exact Spanish string the route declares in its own `title`, so the catalog can
 * never invent a page: `private-route-title.spec.ts` walks the real private route trees (resolving
 * `loadChildren` like the router does) and fails when a title is missing here or a key no longer
 * belongs to a private route.
 *
 * Two consequences of keying by string, both deliberate:
 * - The brand suffix `| The Real Maids` is part of every key and is preserved by every value, so a
 *   translation can never drop or rewrite the product name. A brand-only page such as QuickBooks is
 *   registered with an identical English value instead of being left out.
 * - The localization is scoped by which shell attaches the catalog, never by the string. `/staff`
 *   shares `Mis servicios | The Real Maids` and `Detalle del servicio | The Real Maids` with the
 *   portal and those routes stay Spanish: no staff consumer exists, and the same spec fails if a
 *   title that only the unlocalized experiences declare is registered here.
 *
 * Values follow the English copy the feature catalogs already use for the same page (`Operational
 * dashboard`, `Clients`, `Prospects`, `Prospect detail`, `Staff`, `Staff absences`, `Internal
 * requests`, `Request detail`, `Service orders`, `Order detail`, `Schedule`, `Support`, `Case
 * detail`, `Reports`, `My requests`, `My services`, `Service detail`, `New case`, `My profile`), so
 * the document title cannot disagree with the page it announces.
 */
const ENGLISH_TITLES: Readonly<Record<string, string>> = {
  // `/admin`
  "Panel operativo | The Real Maids": "Operational dashboard | The Real Maids",
  "Usuarios | The Real Maids": "Users | The Real Maids",
  "Clientes | The Real Maids": "Clients | The Real Maids",
  "Prospectos | The Real Maids": "Prospects | The Real Maids",
  "Detalle del prospecto | The Real Maids": "Prospect detail | The Real Maids",
  "Orígenes de prospecto | The Real Maids": "Prospect origins | The Real Maids",
  "Etapas del embudo | The Real Maids": "Funnel stages | The Real Maids",
  "Detalle del cliente | The Real Maids": "Customer detail | The Real Maids",
  "Personal | The Real Maids": "Staff | The Real Maids",
  "Ausencias del personal | The Real Maids": "Staff absences | The Real Maids",
  "Detalle de personal | The Real Maids": "Staff profile | The Real Maids",
  "Operaciones | The Real Maids": "Operations | The Real Maids",
  "Solicitudes internas | The Real Maids": "Internal requests | The Real Maids",
  "Detalle de solicitud | The Real Maids": "Request detail | The Real Maids",
  "Órdenes de servicio | The Real Maids": "Service orders | The Real Maids",
  "Detalle de orden | The Real Maids": "Order detail | The Real Maids",
  "Agenda | The Real Maids": "Schedule | The Real Maids",
  "Soporte | The Real Maids": "Support | The Real Maids",
  "Detalle de atención | The Real Maids": "Case detail | The Real Maids",
  "Reportes | The Real Maids": "Reports | The Real Maids",
  "QuickBooks | The Real Maids": "QuickBooks | The Real Maids",
  // `/portal`
  "Mi agenda | The Real Maids": "My schedule | The Real Maids",
  "Mis solicitudes | The Real Maids": "My requests | The Real Maids",
  "Mis servicios | The Real Maids": "My services | The Real Maids",
  "Detalle del servicio | The Real Maids": "Service detail | The Real Maids",
  "Nueva atención | The Real Maids": "New case | The Real Maids",
  "Mi perfil | The Real Maids": "My profile | The Real Maids"
}

/** Spanish title of a private route, exactly as its `title` declares it, mapped to English. */
export const PRIVATE_ROUTE_TITLES: Readonly<Record<string, string>> = Object.freeze(ENGLISH_TITLES)

/**
 * Document title of a private route in `locale`.
 *
 * Spanish is the source: it returns the route's own string untouched. English returns the mapped
 * title, and an unknown string is returned exactly as declared instead of an empty title or a key,
 * which is what keeps a title that was never localized (or a future one) truthful.
 */
export function privateRouteTitle(locale: AppLocale, title: string): string {
  if (locale !== "en") return title
  return PRIVATE_ROUTE_TITLES[title] ?? title
}
