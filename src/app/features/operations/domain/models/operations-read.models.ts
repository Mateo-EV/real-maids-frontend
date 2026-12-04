// Backend response projections deliberately do not fabricate SQL-only foreign keys or IDs.
export interface ServiceRequestSummary {
  id: number
  customerId: number
  customerName: string
  propertyId: number
  propertyName: string
  serviceTypeId: number
  serviceTypeName: string
  description: string | null
  desiredDate: string | null
  status: string
  registeredByName: string
  registeredAt: Date
  updatedAt: Date | null
}
export interface AssignedStaffSummary {
  staffId: number
  name: string
  phone: string | null
  role: string
}
export interface ScheduleSummary {
  id: number
  date: string
  startTime: string
  endTime: string | null
  isCurrent: boolean
  reasonName: string | null
  registeredByName: string | null
  registeredAt: Date
}
export interface OrderStatusHistorySummary {
  status: string
  statusName: string
  // Null when the backend redacts the actor for the customer view; never a fallback name.
  userName: string | null
  observation: string | null
  occurredAt: Date
}
export interface ServiceOrderSummary {
  id: number
  code: string
  status: string
  statusName: string
  requestId: number | null
  customerId: number
  customerName: string
  propertyId: number
  propertyName: string
  serviceTypeId: number
  serviceTypeName: string
  estimatedDurationMinutes: number
  estimatedAmount: string | null
  observation: string | null
  schedule: ScheduleSummary | null
  assignedStaff: AssignedStaffSummary[]
  createdAt: Date
  updatedAt: Date | null
}
// Operations-owned detail projection avoids importing customer entities into this area.
export interface OrderPropertySummary {
  id: number
  customerId: number
  alias: string | null
  address: string
  city: string | null
  region: string | null
  postalCode: string | null
  areaSquareMeters: string | null
  roomCount: number | null
  bathroomCount: number | null
  accessInstructions: string | null
  doorCode: string | null
  hasPets: boolean
  isActive: boolean
  createdAt: Date
}
export interface ServiceOrderDetail {
  order: ServiceOrderSummary
  property: OrderPropertySummary
  statusHistory: OrderStatusHistorySummary[]
  schedules: ScheduleSummary[]
}
export interface AgendaEntry {
  date: string
  startTime: string
  endTime: string | null
  orderId: number
  code: string
  status: string
  customerName: string
  propertyName: string
  serviceTypeName: string | null
  assignedStaff: AssignedStaffSummary[]
}
export interface ReschedulingReasonSummary {
  id: number
  name: string
  description: string | null
}
/**
 * T2/S3–S5 — one order-scoped availability answer per candidate staff member.
 *
 * The reply is a blocking check, never a reason: the documented `ausenciaAprobada` flag says a
 * candidate cannot work the order's own window, and nothing about which absence, its type or its
 * private `motivo` travels with it. `date` is the server's civil day for that window, not a
 * browser-derived "today", and the order stays the backend's answer (`orderId`).
 */
export interface AssignmentsAvailabilityCandidate {
  staffId: number
  blockedByApprovedAbsence: boolean
}
export interface AssignmentsAvailability {
  orderId: number
  date: string
  candidates: AssignmentsAvailabilityCandidate[]
}
