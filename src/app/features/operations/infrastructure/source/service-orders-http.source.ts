import { isPlatformBrowser } from "@angular/common"
import { HttpClient, HttpErrorResponse, HttpParams } from "@angular/common/http"
import { inject, Injectable, PLATFORM_ID } from "@angular/core"
import { catchError, defer, map, Observable, of, throwError } from "rxjs"
import { API_URL } from "@/app/core/tokens/api-url.token"
import { apiConflictContext } from "@/app/core/http/api-conflict-context"
import { apiOrigin } from "@/app/features/auth/infrastructure/http/auth-http-policy"
import { PaginationResponse } from "@/app/shared/pagination/pagination.response"
import { Result } from "@/app/shared/utils/result"
import {
  OrderEvidenceImage,
  OrderEvidenceKind,
  OrderEvidenceSummary
} from "../../domain/entities/order-evidence.entity"
import { OperationsError } from "../../domain/errors/operations.error"
import type { OrderAgendaRefusal } from "../../domain/errors/operations.error"
import {
  AssignmentsAvailability,
  ReschedulingReasonSummary,
  ServiceOrderDetail,
  ServiceOrderSummary
} from "../../domain/models/operations-read.models"
import {
  AssignmentsAvailabilityParams,
  ChangeOrderStatusParams,
  CreateServiceOrderParams,
  ReplaceServiceAssignmentsParams,
  ScheduleServiceOrderParams,
  ServiceOrderQuery
} from "../../domain/params/operations.params"
import { positiveId, requestError } from "./service-requests-http.validation"
import { order, orderDetail, orderPage, orderPagination } from "./service-orders-http.validation"
import { createOrderBody, createdOrderDetail } from "./service-orders-create.validation"
import { activeReschedulingReasons, scheduleOrderBody } from "./service-orders-schedule.validation"
import {
  orderEvidenceImage,
  orderEvidenceList,
  orderEvidenceStage
} from "./service-order-evidence.validation"
import { assignmentsBody, captureAssignments } from "./service-orders-assignments.validation"
import {
  assignmentsAvailability,
  availabilityQuery,
  availabilityStaffIds,
  captureAvailabilityStaffIds
} from "./service-orders-team-availability.validation"
import { agendaRefusalFromError } from "./service-orders-agenda-rejection"
import {
  changeOrderStatusBody,
  changedOrderDetail,
  evidencePhoto,
  multipartStatusBody,
  orderStatusRefusalMessage
} from "./service-orders-status.validation"

@Injectable({ providedIn: "root" })
export class ServiceOrdersHttpSource {
  private readonly http = inject(HttpClient)
  private readonly origin = apiOrigin(inject(API_URL, { optional: true }))
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID))
  private readonly url = `${this.origin}/api/ordenes`

  private read<T>(send: () => Observable<T>): Observable<Result<T, OperationsError>> {
    return defer(() => {
      if (!this.browser || !this.origin)
        return of(
          Result.failure(
            new OperationsError("UNCONFIGURED", "El servicio de órdenes no está disponible.")
          )
        )
      return defer(send).pipe(
        map(value => Result.success(value)),
        catchError((error: unknown) =>
          of(
            Result.failure(
              new OperationsError(
                requestError(error).code,
                "No se pudieron consultar las órdenes de servicio."
              )
            )
          )
        )
      )
    })
  }
  createOrder(
    params: CreateServiceOrderParams
  ): Observable<Result<ServiceOrderDetail, OperationsError>> {
    let snapshot: unknown = null
    try {
      if (params && typeof params === "object" && !Array.isArray(params))
        snapshot = {
          requestId: params.requestId,
          estimatedAmount: params.estimatedAmount,
          observation: params.observation
        }
    } catch {
      snapshot = null
    }
    return this.read(() => {
      const body = createOrderBody(snapshot)
      return this.http
        .post<unknown>(this.url, body, { transferCache: false })
        .pipe(map(value => createdOrderDetail(value, body.idSolicitud)))
    }).pipe(
      map(result =>
        result.success
          ? result
          : Result.failure(
              new OperationsError(result.error.code, "No se pudo crear la orden de servicio.")
            )
      )
    )
  }

  scheduleOrder(
    id: number,
    params: ScheduleServiceOrderParams
  ): Observable<Result<ServiceOrderSummary, OperationsError>> {
    let snapshot: unknown = null
    try {
      if (params && typeof params === "object" && !Array.isArray(params))
        snapshot = {
          date: params.date,
          startTime: params.startTime,
          endTime: params.endTime,
          reasonId: params.reasonId
        }
    } catch {
      snapshot = null
    }
    // T2/S7: a documented agenda refusal publishes `errores.agenda` beside the unchanged numeric
    // `codigo`. Only that stable marker is remembered, per subscription, so a consumer can print its
    // own copy; the human `mensaje`, the staff name and every id stay in the response. Every other
    // status keeps the source's own mapping and no marker.
    return defer(() => {
      let refusal: OrderAgendaRefusal | null = null
      return this.read(() => {
        if (!positiveId(id))
          throw new OperationsError("INVALID_DATA", "Identificador de orden inválido.")
        const body = scheduleOrderBody(snapshot)
        return this.http
          .put<unknown>(`${this.url}/${id}/programacion`, body, {
            transferCache: false,
            // T2/S7: without this opt-in the auth interceptor rewrites the documented `400`/`409`
            // refusal as a generic failure before it reaches `agendaRefusalFromError`, which is why
            // the live `errores.agenda` marker could never be read. Nothing else changes: the
            // interceptor keeps its own mapping for 401/403/5xx/network and never replays the write.
            context: apiConflictContext()
          })
          .pipe(
            map(value => order(value, id)),
            catchError((error: unknown) => {
              refusal = agendaRefusalFromError(error)
              return throwError(() => error)
            })
          )
      }).pipe(
        map(result =>
          result.success
            ? result
            : Result.failure(
                new OperationsError(
                  result.error.code,
                  "No se pudo programar la orden de servicio.",
                  refusal
                )
              )
        )
      )
    })
  }

  changeOrderStatus(
    id: number,
    params: ChangeOrderStatusParams,
    evidence: File | null = null
  ): Observable<Result<ServiceOrderDetail, OperationsError>> {
    let snapshot: unknown = null
    try {
      if (params && typeof params === "object" && !Array.isArray(params))
        snapshot = { status: params.status, observation: params.observation }
    } catch {
      snapshot = null
    }
    // Captured once, before the request exists: a later replacement of the chosen file cannot alter
    // an already dispatched upload.
    const photo = evidence
    // A 400 answers with the documented uniform body whose `mensaje` is the business reason (for
    // example "not before the programmed date"). Only this write surfaces it, it is captured per
    // subscription, and every other status keeps the source's own copy untouched.
    return defer(() => {
      let refusal: string | null = null
      return this.read(() => {
        if (!positiveId(id))
          throw new OperationsError("INVALID_DATA", "Identificador de orden inválido.")
        const body = changeOrderStatusBody(snapshot)
        // The documented multipart variant is chosen by the presence of the evidence photo: the two
        // photo-required destinations cannot be reached through the JSON body.
        const payload = photo == null ? body : multipartStatusBody(body, evidencePhoto(photo))
        return this.http
          .patch<unknown>(`${this.url}/${id}/estado`, payload, {
            transferCache: false,
            // Same 404-aware context as the detail GET: an out-of-scope order stays NOT_FOUND.
            context: apiConflictContext()
          })
          .pipe(
            map(value => changedOrderDetail(value, id)),
            catchError((error: unknown) => {
              if (error instanceof HttpErrorResponse && error.status === 400)
                refusal = orderStatusRefusalMessage(error.error)
              return throwError(() => error)
            })
          )
      }).pipe(
        map(result =>
          result.success
            ? result
            : Result.failure(
                new OperationsError(
                  result.error.code,
                  result.error.code === "INVALID_DATA" && refusal
                    ? refusal
                    : "No se pudo cambiar el estado de la orden."
                )
              )
        )
      )
    })
  }

  replaceAssignments(
    id: number,
    params: ReplaceServiceAssignmentsParams
  ): Observable<Result<ServiceOrderSummary, OperationsError>> {
    const snapshot = captureAssignments(params)
    // Same documented marker handling as scheduling: assignment is refused by the same agenda rules.
    return defer(() => {
      let refusal: OrderAgendaRefusal | null = null
      return this.read(() => {
        if (!positiveId(id))
          throw new OperationsError("INVALID_DATA", "Identificador de orden inválido.")
        const body = assignmentsBody(snapshot)
        return this.http
          .put<unknown>(`${this.url}/${id}/asignaciones`, body, {
            transferCache: false,
            // Same opt-in as scheduling: the assignment refusal is published with the same
            // documented `400`/`409` bodies, so it needs the same body preservation to be read.
            context: apiConflictContext()
          })
          .pipe(
            map(value => order(value, id)),
            catchError((error: unknown) => {
              refusal = agendaRefusalFromError(error)
              return throwError(() => error)
            })
          )
      }).pipe(
        map(result =>
          result.success
            ? result
            : Result.failure(
                new OperationsError(
                  result.error.code,
                  "No se pudo reemplazar el equipo de la orden.",
                  refusal
                )
              )
        )
      )
    })
  }

  // T2/S3–S5: one cold, order-scoped blocking check. `idPersonal` is repeated for each candidate,
  // the body preservation context keeps the documented 409 (no current schedule) and 404 (order out
  // of scope) as their own codes, and nothing here reads an absence listing or invents a window.
  getAssignmentsAvailability(
    id: number,
    params: AssignmentsAvailabilityParams
  ): Observable<Result<AssignmentsAvailability, OperationsError>> {
    const snapshot = captureAvailabilityStaffIds(params)
    return this.read(() => {
      if (!positiveId(id))
        throw new OperationsError("INVALID_DATA", "Identificador de orden inválido.")
      const query = availabilityQuery(availabilityStaffIds(snapshot))
      return this.http
        .get<unknown>(`${this.url}/${id}/asignaciones/disponibilidad`, {
          params: query,
          transferCache: false,
          context: apiConflictContext()
        })
        .pipe(map(value => assignmentsAvailability(value, id, availabilityStaffIds(snapshot))))
    }).pipe(
      map(result =>
        result.success
          ? result
          : Result.failure(
              new OperationsError(
                result.error.code,
                "No se pudo consultar la disponibilidad del equipo."
              )
            )
      )
    )
  }

  getActiveReschedulingReasons(): Observable<Result<ReschedulingReasonSummary[], OperationsError>> {
    return this.read(() =>
      this.http
        .get<unknown>(`${this.origin}/api/catalogos/motivos-reprogramacion`, {
          transferCache: false
        })
        .pipe(map(value => activeReschedulingReasons(value)))
    ).pipe(
      map(result =>
        result.success
          ? result
          : Result.failure(
              new OperationsError(
                result.error.code,
                "No se pudieron consultar los motivos de reprogramación."
              )
            )
      )
    )
  }

  getOrders(
    query: ServiceOrderQuery = {}
  ): Observable<Result<PaginationResponse<ServiceOrderSummary>, OperationsError>> {
    const snapshot = { ...query }
    return this.read(() => {
      const params = orderPagination(snapshot)
      return this.http
        .get<unknown>(this.url, { params, transferCache: false })
        .pipe(map(value => orderPage(value, params)))
    })
  }
  getOrder(id: number): Observable<Result<ServiceOrderDetail, OperationsError>> {
    return this.read(() => {
      if (!positiveId(id))
        throw new OperationsError("INVALID_DATA", "Identificador de orden inválido.")
      return this.http
        .get<unknown>(`${this.url}/${id}`, {
          transferCache: false,
          context: apiConflictContext()
        })
        .pipe(map(value => orderDetail(value, id)))
    })
  }

  // T4: the documented metadata list. A 404 is the order out of scope (or absent), so the documented
  // absence body is preserved exactly like the detail read; `403` stays authoritative.
  getOrderEvidence(
    id: number
  ): Observable<Result<readonly OrderEvidenceSummary[], OperationsError>> {
    return this.read(() => {
      if (!positiveId(id))
        throw new OperationsError("INVALID_DATA", "Identificador de orden inválido.")
      return this.http
        .get<unknown>(`${this.url}/${id}/evidencias`, {
          transferCache: false,
          context: apiConflictContext()
        })
        .pipe(map(value => orderEvidenceList(value)))
    }).pipe(
      map(result =>
        result.success
          ? result
          : Result.failure(
              new OperationsError(
                result.error.code,
                "No se pudieron consultar las evidencias de la orden."
              )
            )
      )
    )
  }

  // T4: authorized bytes of one stage. `responseType: "blob"` keeps the image out of the JSON path,
  // the response header carries the stored MIME, and nothing is ever referenced by a bare URL.
  getOrderEvidenceImage(
    id: number,
    kind: OrderEvidenceKind
  ): Observable<Result<OrderEvidenceImage, OperationsError>> {
    return this.read(() => {
      if (!positiveId(id))
        throw new OperationsError("INVALID_DATA", "Identificador de orden inválido.")
      const stage = orderEvidenceStage(kind)
      return this.http
        .get(`${this.url}/${id}/evidencias/${stage}`, {
          responseType: "blob",
          observe: "response",
          transferCache: false,
          context: apiConflictContext()
        })
        .pipe(
          map(response =>
            orderEvidenceImage(response.body, response.headers.get("Content-Type"), stage)
          )
        )
    }).pipe(
      map(result =>
        result.success
          ? result
          : Result.failure(
              new OperationsError(result.error.code, "No se pudo abrir la foto de evidencia.")
            )
      )
    )
  }
}
