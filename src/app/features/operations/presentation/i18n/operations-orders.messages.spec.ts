import { describe, expect, it } from "vitest"
import type { OperationsErrorCode } from "../../domain/errors/operations.error"
import {
  OperationsOrdersMessageKey,
  operationsOrderDetailErrorKey,
  operationsOrderListErrorKey,
  operationsOrderStatusKey,
  operationsOrdersMessage
} from "./operations-orders.messages"

// T7c/S1: the order inbox and its detail keep their copy in this flow-owned catalog, not in the
// shared `core/i18n` one. Spanish is the source; English must be complete for every key.
describe("operations order copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(operationsOrdersMessage("es", "list.title")).toBe("Órdenes de servicio")
    expect(operationsOrdersMessage("en", "list.title")).toBe("Service orders")
    expect(operationsOrdersMessage("es", "detail.currentSchedule")).toBe("Programación actual")
    expect(operationsOrdersMessage("en", "detail.currentSchedule")).toBe("Current schedule")
    expect(operationsOrdersMessage("es", "common.notRegistered")).toBe("No registrado")
    expect(operationsOrdersMessage("en", "common.notRegistered")).toBe("Not registered")
  })

  it("resolves the placeholders the pages interpolate", () => {
    expect(
      operationsOrdersMessage("en", "list.viewDetailLabel", {
        code: "OS-17",
        customer: "Cliente"
      })
    ).toBe("View order OS-17 detail for Cliente")
    expect(
      operationsOrdersMessage("es", "list.viewDetailLabel", {
        code: "OS-17",
        customer: "Cliente"
      })
    ).toBe("Ver detalle de la orden OS-17 de Cliente")
    expect(operationsOrdersMessage("en", "list.range", { start: 1, end: 20, total: 45 })).toBe(
      "1–20 of 45 records"
    )
    expect(operationsOrdersMessage("es", "list.range", { start: 0, end: 0, total: 0 })).toBe(
      "0–0 de 0 registros"
    )
    expect(operationsOrdersMessage("es", "list.optionUnavailable", { label: "Operaria" })).toBe(
      "Operaria · no disponible en esta página"
    )
    expect(operationsOrdersMessage("en", "list.optionUnavailable", { label: "Operator" })).toBe(
      "Operator · not available on this page"
    )
  })

  it("leaves an unsupplied placeholder literal instead of printing undefined", () => {
    expect(operationsOrdersMessage("en", "list.range")).toBe("{start}–{end} of {total} records")
    expect(operationsOrdersMessage("en", "list.range", { start: 1 })).toBe(
      "1–{end} of {total} records"
    )
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(operationsOrdersMessage("fr" as never, "common.retry")).toBe("Reintentar")
  })

  it("keeps the English catalog complete for every Spanish key", () => {
    const keys: OperationsOrdersMessageKey[] = [
      "list.title",
      "list.description",
      "list.customerLabel",
      "list.customerAll",
      "list.customerEmpty",
      "list.customerSearch",
      "list.customerError",
      "list.staffLabel",
      "list.staffAll",
      "list.staffEmpty",
      "list.staffSearch",
      "list.staffError",
      "list.optionUnavailable",
      "list.statusLabel",
      "list.statusAll",
      "list.from",
      "list.until",
      "list.loading",
      "list.loadingLabel",
      "list.refreshing",
      "list.stale",
      "list.caption",
      "list.columnOrder",
      "list.columnProperty",
      "list.columnService",
      "list.columnStatus",
      "list.columnSchedule",
      "list.columnAmount",
      "list.columnActions",
      "list.duration",
      "list.noSchedule",
      "list.viewDetail",
      "list.viewDetailLabel",
      "list.emptyTitle",
      "list.emptyDescription",
      "list.outOfRangeTitle",
      "list.outOfRangeDescription",
      "list.range",
      "list.unverified",
      "list.pagination",
      "detail.title",
      "detail.description",
      "detail.back",
      "detail.schedule",
      "detail.replaceTeam",
      "detail.viewRequest",
      "detail.invalidId",
      "detail.invalidIdDescription",
      "detail.unavailable",
      "detail.loading",
      "detail.loadingLabel",
      "detail.refreshing",
      "detail.stale",
      "detail.observation",
      "detail.propertySection",
      "detail.accessSummary",
      "detail.accessInstructions",
      "detail.doorCode",
      "detail.currentSchedule",
      "detail.currentScheduleEmptyTitle",
      "detail.currentScheduleEmptyDescription",
      "detail.staff",
      "detail.staffId",
      "detail.staffPhone",
      "detail.staffRole",
      "detail.staffEmptyTitle",
      "detail.staffEmptyDescription",
      "detail.history",
      "detail.historyStatus",
      "detail.historyUser",
      "detail.historyDate",
      "detail.historyObservation",
      "detail.historyEmptyTitle",
      "detail.historyEmptyDescription",
      "detail.schedules",
      "detail.schedulesEmptyTitle",
      "detail.schedulesEmptyDescription",
      "detail.toastScheduled",
      "detail.toastTeam",
      "order.id",
      "order.code",
      "order.statusCode",
      "order.requestId",
      "order.customer",
      "order.customerId",
      "order.property",
      "order.propertyId",
      "order.serviceType",
      "order.serviceTypeId",
      "order.duration",
      "order.amount",
      "order.createdAt",
      "order.updatedAt",
      "property.alias",
      "property.address",
      "property.city",
      "property.region",
      "property.postalCode",
      "property.area",
      "property.rooms",
      "property.bathrooms",
      "property.pets",
      "property.active",
      "property.activeValue",
      "property.inactiveValue",
      "property.createdAt",
      "schedule.id",
      "schedule.date",
      "schedule.start",
      "schedule.end",
      "schedule.current",
      "schedule.reason",
      "schedule.registeredBy",
      "schedule.registeredAt",
      "status.pending",
      "status.scheduled",
      "status.inProgress",
      "status.completed",
      "status.paid",
      "status.cancelled",
      "common.retry",
      "common.notRegistered",
      "common.yes",
      "common.no",
      "error.listForbidden",
      "error.listUnauthenticated",
      "error.listUnconfigured",
      "error.listUnavailable",
      "error.listUnexpected",
      "error.detailNotFound",
      "error.detailForbidden",
      "error.detailInvalidResponse",
      "error.detailUnauthenticated",
      "error.detailUnavailable",
      "error.detailUnexpected"
    ]
    for (const key of keys) {
      expect(operationsOrdersMessage("en", key), key).not.toBe("")
    }
    // Representative translations: the Spanish source is not the English value.
    for (const key of [
      "list.title",
      "list.columnAmount",
      "detail.history",
      "order.createdAt",
      "property.bathrooms",
      "schedule.registeredAt",
      "status.completed"
    ] as const) {
      expect(operationsOrdersMessage("en", key), key).not.toBe(operationsOrdersMessage("es", key))
    }
    // Words that are the same in both locales stay intentional, not missing copy.
    expect(operationsOrdersMessage("en", "property.alias")).toBe("Alias")
    expect(operationsOrdersMessage("en", "common.no")).toBe("No")
  })

  it("labels the documented status codes in both locales", () => {
    expect(operationsOrdersMessage("es", operationsOrderStatusKey("PENDIENTE"))).toBe("Pendiente")
    expect(operationsOrdersMessage("en", operationsOrderStatusKey("PENDIENTE"))).toBe("Pending")
    expect(operationsOrdersMessage("en", operationsOrderStatusKey("EN_PROCESO"))).toBe(
      "In progress"
    )
    expect(operationsOrdersMessage("es", operationsOrderStatusKey("CANCELADA"))).toBe("Cancelada")
    expect(operationsOrdersMessage("en", operationsOrderStatusKey("CANCELADA"))).toBe("Cancelled")
  })

  it("maps every typed failure to authored copy without printing a server message", () => {
    const codes: OperationsErrorCode[] = [
      "NOT_FOUND",
      "FORBIDDEN",
      "CONFLICT",
      "INVALID_DATA",
      "UNAVAILABLE",
      "UNKNOWN",
      "UNCONFIGURED",
      "UNAUTHENTICATED",
      "INVALID_RESPONSE",
      "UNSUPPORTED"
    ]
    for (const code of codes) {
      expect(operationsOrdersMessage("en", operationsOrderListErrorKey(code)), code).not.toBe("")
      expect(operationsOrdersMessage("en", operationsOrderDetailErrorKey(code)), code).not.toBe("")
    }
    expect(operationsOrdersMessage("en", operationsOrderListErrorKey("FORBIDDEN"))).toBe(
      "You do not have permission to consult orders."
    )
    expect(operationsOrdersMessage("en", operationsOrderListErrorKey("UNCONFIGURED"))).toBe(
      "The order service is not available in this environment."
    )
    expect(operationsOrdersMessage("en", operationsOrderDetailErrorKey("NOT_FOUND"))).toBe(
      "The order was not found."
    )
    expect(operationsOrdersMessage("en", operationsOrderDetailErrorKey("INVALID_RESPONSE"))).toBe(
      "The service response is invalid. Retry the query."
    )
    // The detail collapses UNCONFIGURED/UNAVAILABLE and keeps the generic copy for the rest.
    expect(operationsOrdersMessage("en", operationsOrderDetailErrorKey("UNAVAILABLE"))).toBe(
      operationsOrdersMessage("en", operationsOrderDetailErrorKey("UNCONFIGURED"))
    )
    expect(operationsOrdersMessage("en", operationsOrderDetailErrorKey("CONFLICT"))).toBe(
      operationsOrdersMessage("en", operationsOrderDetailErrorKey("UNKNOWN"))
    )
    expect(operationsOrdersMessage("es", operationsOrderListErrorKey("FORBIDDEN"))).toBe(
      "No tienes permiso para consultar órdenes."
    )
    expect(operationsOrdersMessage("es", operationsOrderDetailErrorKey("NOT_FOUND"))).toBe(
      "No se encontró la orden."
    )
  })
})
