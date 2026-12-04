import { provideHttpClient } from "@angular/common/http"
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing"
import { PLATFORM_ID } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { API_URL } from "@/app/core/tokens/api-url.token"
import {
  AssignmentsAvailability,
  AssignmentsAvailabilityCandidate
} from "../../domain/models/operations-read.models"
import { AssignmentsAvailabilityParams } from "../../domain/params/operations.params"
import { OPERATIONS_REPOSITORY } from "../../domain/repositories/operations.repository"
import { provideOperationsRequestReads } from "../../operations.providers"

export const availabilityUrl = "https://api.example.test/api/ordenes/17/asignaciones/disponibilidad"

export const availabilityInput = (): AssignmentsAvailabilityParams => ({ staffIds: [9, 12] })

// The confirmed d4bc12e body: order, its own civil day and one blocking flag per candidate.
export const availabilityDto = () => ({
  idOrden: 17,
  fecha: "2026-10-03",
  candidatos: [
    { idPersonal: 9, ausenciaAprobada: true },
    { idPersonal: 12, ausenciaAprobada: false }
  ]
})

export const availability = (): AssignmentsAvailability => ({
  orderId: 17,
  date: "2026-10-03",
  candidates: [
    { staffId: 9, blockedByApprovedAbsence: true },
    { staffId: 12, blockedByApprovedAbsence: false }
  ]
})

export const candidate = (
  staffId: number,
  blockedByApprovedAbsence: boolean
): AssignmentsAvailabilityCandidate => ({ staffId, blockedByApprovedAbsence })

export function setupAvailability(server = false, api: string | null = "https://api.example.test") {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideOperationsRequestReads(),
      { provide: PLATFORM_ID, useValue: server ? "server" : "browser" },
      { provide: API_URL, useValue: api }
    ]
  })
  return {
    repository: TestBed.inject(OPERATIONS_REPOSITORY),
    http: TestBed.inject(HttpTestingController)
  }
}
