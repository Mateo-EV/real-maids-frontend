import { AppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"

/**
 * T6c/S1 — copy of the IAM role/permission flow: the RBAC matrix (`/admin/users` → Roles y
 * Permisos) and the two role-permission confirmations it can open.
 *
 * It is a flow-owned catalog instead of an entry in the shared `core/i18n` catalog: the shared one
 * is namespaced by owner and would otherwise grow with every feature, while this copy is only ever
 * resolved by these consumers. The runtime is the existing one — `/admin` installs `LocaleScope`
 * through `AdminShell`, so the matrix inherits that scope, reads `language()` from it and
 * re-renders when the confirmed session language changes. Nothing here installs or replaces a
 * scope.
 *
 * The confirmations are root overlays: `HlmDialogService` creates them from the root injector,
 * where that scope is not reachable, so the matrix hands its reactive language over through the
 * existing `RbacSaveContext`. A consumer that hands nothing keeps the authored Spanish, because the
 * root scope reports no verified session.
 *
 * What the backend supplies never travels through this file: the role names/IDs and the permission
 * IDs, modules, codes and descriptions are printed literally in every locale. The legacy
 * `RBAC_MODULES`/`RBAC_ACTIONS` labels of the illustration confirmation are domain data too, so
 * they stay as authored there. No permission, role or access rule is inferred from this copy: the
 * backend keeps authorizing every change.
 */
const SOURCE_MESSAGES = {
  "matrix.title": "Roles y Permisos (RBAC)",
  "matrix.description": "Permisos del catálogo real. El backend autoriza cada cambio.",
  "matrix.roleLabel": "Editar permisos para",
  "matrix.roleInactive": "inactivo",
  "matrix.replaceHelp":
    "Guardar reemplaza todos los permisos; una selección vacía deja el rol sin permisos. Se aplica desde la siguiente petición. Cambiar de rol descarta el borrador solo cuando termina la carga.",
  "matrix.loading": "Cargando permisos…",
  "matrix.loadErrorTitle": "No se cargaron los permisos",
  "matrix.loadError":
    "No pudimos cargar los permisos. Los cambios visibles se conservan; reintenta para continuar.",
  "matrix.noRolesTitle": "No hay roles disponibles",
  "matrix.noRolesDescription": "El catálogo de roles está vacío.",
  "matrix.roleHeading": "Permisos de {name} · #{id}",
  "matrix.roleUnavailable": "Rol no disponible",
  "matrix.unsaved": "Cambios sin guardar",
  "matrix.noAssigned": "Este rol no tiene permisos asignados.",
  "matrix.emptyTitle": "Sin permisos disponibles",
  "matrix.emptyDescription": "El backend devolvió un catálogo vacío.",
  "matrix.absent": "Asignado, pero ausente del catálogo actual; se conserva hasta que lo retires.",
  "matrix.savedToast": "Permisos guardados",
  "save.description": "Reemplaza el conjunto completo de permisos del rol.",
  "save.noPermissions": "El rol quedará sin permisos.",
  "save.forbidden":
    "El backend no permite este cambio. El borrador se conserva. Revisa las restricciones del rol ADMINISTRADOR, del rol propio y de los permisos que puedes conceder.",
  "save.failedDraft":
    "No pudimos confirmar los permisos. El borrador se conserva; reintenta o cierra y recarga.",
  "save.failed": "No pudimos confirmar los permisos. El borrador se conserva.",
  "confirm.description": "Confirma los cambios para el rol seleccionado.",
  "confirm.empty": "Configurar el rol sin permisos concedidos.",
  "confirm.roleNotFound": "El rol ya no existe. Cierra y vuelve al catálogo.",
  "confirm.failed": "No pudimos guardar los permisos. Inténtalo de nuevo.",
  "common.savePermissions": "Guardar permisos",
  "common.grant": "Conceder",
  "common.revoke": "Retirar",
  "common.cancel": "Cancelar",
  "common.retry": "Reintentar",
  "common.saveErrorTitle": "No se guardaron los permisos",
  "common.savingPermissions": "Guardando permisos",
  "common.saving": "Guardando…",
  "common.retrySave": "Reintentar guardar",
  "common.confirmSave": "Confirmar guardar"
}

const ENGLISH_MESSAGES: Readonly<Record<keyof typeof SOURCE_MESSAGES, string>> = {
  "matrix.title": "Roles and permissions (RBAC)",
  "matrix.description": "Permissions from the real catalog. The backend authorizes every change.",
  "matrix.roleLabel": "Edit permissions for",
  "matrix.roleInactive": "inactive",
  "matrix.replaceHelp":
    "Saving replaces every permission; an empty selection leaves the role without permissions. It applies from the next request. Changing role discards the draft only when the load finishes.",
  "matrix.loading": "Loading permissions…",
  "matrix.loadErrorTitle": "Permissions were not loaded",
  "matrix.loadError":
    "We could not load the permissions. The visible changes are kept; retry to continue.",
  "matrix.noRolesTitle": "No roles available",
  "matrix.noRolesDescription": "The role catalog is empty.",
  "matrix.roleHeading": "Permissions for {name} · #{id}",
  "matrix.roleUnavailable": "Role unavailable",
  "matrix.unsaved": "Unsaved changes",
  "matrix.noAssigned": "This role has no assigned permissions.",
  "matrix.emptyTitle": "No permissions available",
  "matrix.emptyDescription": "The backend returned an empty catalog.",
  "matrix.absent": "Assigned but absent from the current catalog; it is kept until you remove it.",
  "matrix.savedToast": "Permissions saved",
  "save.description": "Replaces the role's complete permission set.",
  "save.noPermissions": "The role will be left without permissions.",
  "save.forbidden":
    "The backend does not allow this change. The draft is kept. Review the restrictions of the ADMINISTRADOR role, of your own role and of the permissions you can grant.",
  "save.failedDraft":
    "We could not confirm the permissions. The draft is kept; retry or close and reload.",
  "save.failed": "We could not confirm the permissions. The draft is kept.",
  "confirm.description": "Confirm the changes for the selected role.",
  "confirm.empty": "Configure the role without granted permissions.",
  "confirm.roleNotFound": "The role no longer exists. Close and return to the catalog.",
  "confirm.failed": "We could not save the permissions. Please try again.",
  "common.savePermissions": "Save permissions",
  "common.grant": "Grant",
  "common.revoke": "Revoke",
  "common.cancel": "Cancel",
  "common.retry": "Retry",
  "common.saveErrorTitle": "Permissions were not saved",
  "common.savingPermissions": "Saving permissions",
  "common.saving": "Saving…",
  "common.retrySave": "Retry save",
  "common.confirmSave": "Confirm save"
}

export type IamRbacMessageKey = keyof typeof SOURCE_MESSAGES

const CATALOGS: Readonly<Record<AppLocale, Readonly<Record<IamRbacMessageKey, string>>>> = {
  es: SOURCE_MESSAGES,
  en: ENGLISH_MESSAGES
}

/**
 * Copy of the RBAC flow in `locale`, with the authored placeholders resolved. An unsupported locale
 * resolves to the Spanish source, the same fallback the private scopes use when the loaded session
 * carries no verified language.
 */
export function iamRbacMessage(
  locale: AppLocale,
  key: IamRbacMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}
