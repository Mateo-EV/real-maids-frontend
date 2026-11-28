import { TestBed } from "@angular/core/testing"
import { provideHttpClient } from "@angular/common/http"
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing"
import { firstValueFrom } from "rxjs"
import { beforeEach, afterEach, describe, it, expect } from "vitest"
import { API_URL } from "@/app/core/tokens/api-url.token"
import { AcquisitionRepositoryImpl } from "../repositories/acquisition.repository-impl"
import { LeadListQuery } from "../../domain/models/lead-list-query"
import { CustomerType } from "../../domain/entities/customer.entity"
import { ConvertLeadParams } from "../../domain/params/acquisition.params"

const leadWire = {
  idProspecto: 7,
  idOrigen: 11,
  idEtapa: 12,
  nombre: "Prospecto",
  correo: null,
  telefono: null,
  direccionReferencia: null,
  observacion: null,
  convertido: false,
  fechaRegistro: "2026-01-01T12:00:00-05:00",
  usuarioRegistro: null
}
const wirePage = (
  contenido: unknown[] = [],
  pagina = 0,
  tamanio = 20,
  total = contenido.length
) => ({
  contenido,
  pagina,
  tamanio,
  totalElementos: total,
  totalPaginas: Math.ceil(total / tamanio)
})
const url = (query: string) => `http://localhost:8080/api/prospectos?${query}`

describe("Acquisition lead list HTTP boundary", () => {
  let repository: AcquisitionRepositoryImpl, http: HttpTestingController
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_URL, useValue: "http://localhost:8080" }
      ]
    })
    repository = TestBed.inject(AcquisitionRepositoryImpl)
    http = TestBed.inject(HttpTestingController)
  })
  afterEach(() => http.verify())

  it("keeps the unfiltered listing on pagina/tamanio and preserves the documented lead projection", async () => {
    const pending = firstValueFrom(repository.listLeads({}))
    const request = http.expectOne(url("pagina=0&tamanio=20"))
    expect(request.request.method).toBe("GET")
    expect(request.request.params.keys()).toEqual(["pagina", "tamanio"])
    expect(request.request.transferCache).toBe(false)
    request.flush(wirePage([leadWire]))
    expect(await pending).toEqual({
      success: true,
      data: {
        items: [
          {
            id: 7,
            originId: 11,
            stageId: 12,
            name: "Prospecto",
            email: null,
            phone: null,
            referenceAddress: null,
            observation: null,
            isConverted: false,
            registeredAt: new Date("2026-01-01T17:00:00Z"),
            registeredByUserId: null
          }
        ],
        offset: 0,
        limit: 20,
        total: 1
      }
    })
  })

  it("maps the four server filters without changing server pagination", async () => {
    const pending = firstValueFrom(
      repository.listLeads({
        offset: 20,
        limit: 5,
        search: "  Ana Pérez  ",
        originId: 11,
        stageId: 12,
        converted: false
      })
    )
    const request = http.expectOne(
      url("pagina=4&tamanio=5&busqueda=Ana%20P%C3%A9rez&idOrigen=11&idEtapa=12&convertido=false")
    )
    expect(request.request.params.keys()).toEqual([
      "pagina",
      "tamanio",
      "busqueda",
      "idOrigen",
      "idEtapa",
      "convertido"
    ])
    expect(request.request.params.get("convertido")).toBe("false")
    expect(request.request.transferCache).toBe(false)
    request.flush(wirePage([], 4, 5, 0))
    expect(await pending).toMatchObject({ success: true, data: { offset: 20, limit: 5 } })
  })

  it("preserves literal search text and an explicit true conversion choice", async () => {
    const pending = firstValueFrom(repository.listLeads({ search: " A%_\\\\B ", converted: true }))
    const request = http.expectOne(url("pagina=0&tamanio=20&busqueda=A%25_%5C%5CB&convertido=true"))
    expect(request.request.params.get("busqueda")).toBe("A%_\\\\B")
    expect(request.request.params.get("convertido")).toBe("true")
    request.flush(wirePage())
    expect(await pending).toMatchObject({ success: true })
  })

  it("omits blank search and malformed filter ids instead of sending them", async () => {
    const query = {
      offset: 0,
      limit: 20,
      search: "   ",
      originId: 0,
      stageId: 1.5,
      converted: "yes"
    } as unknown as LeadListQuery
    const pending = firstValueFrom(repository.listLeads(query))
    const request = http.expectOne(url("pagina=0&tamanio=20"))
    expect(request.request.params.keys()).toEqual(["pagina", "tamanio"])
    request.flush(wirePage())
    expect(await pending).toMatchObject({ success: true })
  })
})

describe("Acquisition lead deletion HTTP boundary", () => {
  let repository: AcquisitionRepositoryImpl, http: HttpTestingController
  const leadUrl = "http://localhost:8080/api/prospectos/7"
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_URL, useValue: "http://localhost:8080" }
      ]
    })
    repository = TestBed.inject(AcquisitionRepositoryImpl)
    http = TestBed.inject(HttpTestingController)
  })
  afterEach(() => http.verify())

  it("sends one cold bodyless DELETE and confirms success on 204", async () => {
    const pending = firstValueFrom(repository.deleteLead(7))
    const request = http.expectOne(leadUrl)
    expect(request.request.method).toBe("DELETE")
    expect(request.request.body).toBeNull()
    expect(request.request.transferCache).toBe(false)
    expect(request.request.params.keys()).toEqual([])
    request.flush(null, { status: 204, statusText: "No Content" })
    expect(await pending).toMatchObject({ success: true })
    expect(request.request.url).toBe(leadUrl)
    http.expectNone(leadUrl)
  })

  it.each([
    [404, "LEAD_NOT_FOUND", "Not Found"],
    [409, "CONFLICT", "Conflict"],
    [403, "FORBIDDEN", "Forbidden"],
    [401, "UNAUTHENTICATED", "Unauthorized"]
  ])("maps HTTP %s to %s without exposing the backend message", async (status, code, text) => {
    const pending = firstValueFrom(repository.deleteLead(7))
    http
      .expectOne(leadUrl)
      .flush(
        { mensaje: "El prospecto 7 está convertido y no puede eliminarse" },
        { status, statusText: text }
      )
    const result = await pending
    expect(result).toMatchObject({ success: false, error: { code } })
    expect(JSON.stringify(result)).not.toContain("convertido y no puede eliminarse")
    http.expectNone(leadUrl)
  })

  it("maps a network failure safely and rejects malformed ids before any request", async () => {
    const offline = firstValueFrom(repository.deleteLead(7))
    http
      .expectOne(leadUrl)
      .error(new ProgressEvent("error"), { status: 0, statusText: "Unknown Error" })
    expect(await offline).toMatchObject({ success: false, error: { code: "NETWORK" } })
    for (const id of [0, -3, 1.5, 2147483648]) {
      expect(await firstValueFrom(repository.deleteLead(id))).toMatchObject({
        success: false,
        error: { code: "INVALID_INPUT" }
      })
    }
    // afterEach verify() also fails if a malformed id produced any unmatched request.
    http.expectNone(leadUrl)
  })
})

describe("Acquisition prospect statistics HTTP boundary", () => {
  let repository: AcquisitionRepositoryImpl, http: HttpTestingController
  const statisticsUrl = "http://localhost:8080/api/prospectos/estadisticas"
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_URL, useValue: "http://localhost:8080" }
      ]
    })
    repository = TestBed.inject(AcquisitionRepositoryImpl)
    http = TestBed.inject(HttpTestingController)
  })
  afterEach(() => http.verify())

  it("reads the frozen aggregate from GET /api/prospectos/estadisticas without deriving its counts", async () => {
    const pending = firstValueFrom(repository.getLeadStatistics())
    const request = http.expectOne(statisticsUrl)
    expect(request.request.method).toBe("GET")
    expect(request.request.params.keys()).toEqual([])
    expect(request.request.transferCache).toBe(false)
    request.flush({ total: 42, convertidos: 12, pendientes: 30 })
    expect(await pending).toEqual({
      success: true,
      data: { total: 42, convertidos: 12, pendientes: 30 }
    })
  })

  it("rejects incomplete, negative or non-integer counts and unknown payload shapes", async () => {
    const payloads: (object | null)[] = [
      {},
      { total: 1, convertidos: 1 },
      { convertidos: 1, pendientes: 0 },
      { total: -1, convertidos: 0, pendientes: 0 },
      { total: 1.5, convertidos: 1, pendientes: 0 },
      { total: "2", convertidos: 1, pendientes: 1 },
      null,
      []
    ]
    for (const payload of payloads) {
      const pending = firstValueFrom(repository.getLeadStatistics())
      http.expectOne(statisticsUrl).flush(payload)
      expect(await pending).toMatchObject({
        success: false,
        error: { code: "INVALID_RESPONSE" }
      })
    }
  })

  it("maps server denials and returns no borrowed counts", async () => {
    const denied = firstValueFrom(repository.getLeadStatistics())
    http.expectOne(statisticsUrl).flush({}, { status: 403, statusText: "Forbidden" })
    expect(await denied).toMatchObject({ success: false, error: { code: "FORBIDDEN" } })
    const offline = firstValueFrom(repository.getLeadStatistics())
    http
      .expectOne(statisticsUrl)
      .error(new ProgressEvent("error"), { status: 0, statusText: "Unknown Error" })
    expect(await offline).toMatchObject({ success: false, error: { code: "NETWORK" } })
  })
})

/**
 * The protected detail (`GET /api/prospectos/{id}`) is the only response that adds the structured
 * public-quote capture. The list and the CRM writes keep `ProspectoResponse`, so these checks pin
 * both halves: the detail projection and the surfaces it must leave untouched.
 */
const webQuoteWire = {
  idTipoServicio: 9,
  tipoServicio: "Limpieza profunda",
  codigoPostal: "33602",
  tamanoHogar: "BETWEEN_2000_AND_3000_SQFT",
  diaPreferido: "2027-01-05"
}
const webQuoteFields = {
  serviceTypeId: 9,
  serviceTypeName: "Limpieza profunda",
  postalCode: "33602",
  homeSize: "BETWEEN_2000_AND_3000_SQFT",
  preferredDay: "2027-01-05"
}
const leadInput = {
  originId: 11,
  stageId: 12,
  name: "Prospecto",
  email: null,
  phone: null,
  referenceAddress: null,
  observation: null
}
const leadBody = {
  idOrigen: 11,
  idEtapa: 12,
  nombre: "Prospecto",
  correo: null,
  telefono: null,
  direccionReferencia: null,
  observacion: null
}

describe("Acquisition lead detail web quote HTTP boundary", () => {
  let repository: AcquisitionRepositoryImpl, http: HttpTestingController
  const detailUrl = "http://localhost:8080/api/prospectos/7"
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_URL, useValue: "http://localhost:8080" }
      ]
    })
    repository = TestBed.inject(AcquisitionRepositoryImpl)
    http = TestBed.inject(HttpTestingController)
  })
  afterEach(() => http.verify())

  it("maps the detail-only capture literally and keeps the stored observation untouched", async () => {
    const pending = firstValueFrom(repository.findLead(7))
    const request = http.expectOne(detailUrl)
    expect(request.request.method).toBe("GET")
    expect(request.request.transferCache).toBe(false)
    request.flush({
      ...leadWire,
      observacion: "Nota libre del CRM",
      cotizacionWeb: webQuoteWire
    })
    expect(await pending).toMatchObject({
      success: true,
      data: {
        id: 7,
        observation: "Nota libre del CRM",
        webQuote: webQuoteFields
      }
    })
    http.expectNone(() => true)
  })

  it("treats an omitted or null capture as the normal absence and never fabricates one", async () => {
    for (const wire of [leadWire, { ...leadWire, cotizacionWeb: null }]) {
      const pending = firstValueFrom(repository.findLead(7))
      http.expectOne(detailUrl).flush(wire)
      const result = await pending
      expect(result).toMatchObject({ success: true, data: { id: 7 } })
      expect(result.success && result.data.webQuote).toBeUndefined()
    }
    http.expectNone(() => true)
  })

  it("keeps nullable legacy columns as supplied nulls instead of inventing values", async () => {
    const pending = firstValueFrom(repository.findLead(7))
    http.expectOne(detailUrl).flush({
      ...leadWire,
      cotizacionWeb: {
        idTipoServicio: null,
        tipoServicio: null,
        codigoPostal: "33602",
        tamanoHogar: null,
        diaPreferido: null
      }
    })
    expect(await pending).toMatchObject({
      success: true,
      data: {
        webQuote: {
          serviceTypeId: null,
          serviceTypeName: null,
          postalCode: "33602",
          homeSize: null,
          preferredDay: null
        }
      }
    })
    http.expectNone(() => true)
  })

  it("leaves the list projection and the CRM write payloads unchanged", async () => {
    const listed = firstValueFrom(repository.listLeads({}))
    http
      .expectOne(url("pagina=0&tamanio=20"))
      .flush(wirePage([{ ...leadWire, cotizacionWeb: webQuoteWire }]))
    const listResult = await listed
    expect(listResult).toMatchObject({ success: true })
    expect(listResult.success && listResult.data.items[0].webQuote).toBeUndefined()

    const created = firstValueFrom(repository.createLead(leadInput))
    const post = http.expectOne("http://localhost:8080/api/prospectos")
    expect(post.request.method).toBe("POST")
    expect(post.request.body).toEqual(leadBody)
    post.flush({ ...leadWire, cotizacionWeb: webQuoteWire })
    const createResult = await created
    expect(createResult).toMatchObject({ success: true, data: { id: 7 } })
    expect(createResult.success && createResult.data.webQuote).toBeUndefined()

    const updated = firstValueFrom(
      repository.updateLead({ id: 7, ...leadInput, comentarioSeguimiento: null })
    )
    const put = http.expectOne(detailUrl)
    expect(put.request.method).toBe("PUT")
    expect(put.request.body).toEqual({ ...leadBody, comentarioSeguimiento: null })
    put.flush({ ...leadWire, cotizacionWeb: webQuoteWire })
    const updateResult = await updated
    expect(updateResult).toMatchObject({ success: true, data: { id: 7 } })
    expect(updateResult.success && updateResult.data.webQuote).toBeUndefined()
    http.expectNone(() => true)
  })

  it.each([
    ["a non-object capture", "captura"],
    ["an array capture", [webQuoteWire]],
    ["an empty capture", {}],
    ["an identity without its supplied name", { idTipoServicio: 9, tipoServicio: null }],
    ["a supplied name without its identity", { idTipoServicio: null, tipoServicio: "Limpieza" }],
    ["a nonpositive service type id", { idTipoServicio: 0, tipoServicio: "Limpieza" }],
    ["a fractional service type id", { idTipoServicio: 9.5, tipoServicio: "Limpieza" }],
    ["an oversized postal code", { codigoPostal: "336022" }],
    ["a blank postal code", { codigoPostal: " " }],
    ["a non-text home size", { tamanoHogar: 2000 }],
    ["an oversized home size", { tamanoHogar: "X".repeat(41) }],
    ["an impossible calendar day", { diaPreferido: "2027-02-30" }],
    ["a non-calendar day format", { diaPreferido: "01/05/2027" }],
    ["a numeric day", { diaPreferido: 20270105 }]
  ])("rejects %s as an invalid response on the protected detail", async (_label, cotizacionWeb) => {
    const pending = firstValueFrom(repository.findLead(7))
    http.expectOne(detailUrl).flush({ ...leadWire, cotizacionWeb })
    expect(await pending).toMatchObject({ success: false, error: { code: "INVALID_RESPONSE" } })
    http.expectNone(() => true)
  })

  it("fails only the detail read for a malformed capture, leaving list reads and writes unaffected", async () => {
    for (const cotizacionWeb of [{}, { idTipoServicio: 9, tipoServicio: null }]) {
      const detail = firstValueFrom(repository.findLead(7))
      http.expectOne(detailUrl).flush({ ...leadWire, cotizacionWeb })
      expect(await detail).toMatchObject({ success: false, error: { code: "INVALID_RESPONSE" } })

      const list = firstValueFrom(repository.listLeads({}))
      http.expectOne(url("pagina=0&tamanio=20")).flush(wirePage([{ ...leadWire, cotizacionWeb }]))
      expect(await list).toMatchObject({ success: true, data: { items: [{ id: 7 }] } })
    }
    // The next valid read still maps the capture: nothing was cached or poisoned by the failure.
    const valid = firstValueFrom(repository.findLead(7))
    http.expectOne(detailUrl).flush({ ...leadWire, cotizacionWeb: webQuoteWire })
    expect(await valid).toMatchObject({ success: true, data: { webQuote: webQuoteFields } })
  })
})

/**
 * The guided request handoff reads the real client link from the protected detail only. The backend
 * omits `idClienteVinculado` without a unique positive link, so absence is the normal state and a
 * malformed value is an invalid response instead of an inferred customer.
 */
describe("Acquisition lead detail linked customer HTTP boundary", () => {
  let repository: AcquisitionRepositoryImpl, http: HttpTestingController
  const detailUrl = "http://localhost:8080/api/prospectos/7"
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_URL, useValue: "http://localhost:8080" }
      ]
    })
    repository = TestBed.inject(AcquisitionRepositoryImpl)
    http = TestBed.inject(HttpTestingController)
  })
  afterEach(() => http.verify())

  it("maps the detail-only linked customer id and keeps every other surface unchanged", async () => {
    const detail = firstValueFrom(repository.findLead(7))
    const request = http.expectOne(detailUrl)
    expect(request.request.method).toBe("GET")
    request.flush({ ...leadWire, idClienteVinculado: 9 })
    expect(await detail).toMatchObject({
      success: true,
      data: { id: 7, linkedCustomerId: 9, isConverted: false }
    })

    const list = firstValueFrom(repository.listLeads({}))
    http
      .expectOne(url("pagina=0&tamanio=20"))
      .flush(wirePage([{ ...leadWire, idClienteVinculado: 9 }]))
    const listed = await list
    expect(listed).toMatchObject({ success: true, data: { items: [{ id: 7 }] } })
    expect(listed.success && listed.data.items[0].linkedCustomerId).toBeUndefined()

    const created = firstValueFrom(repository.createLead(leadInput))
    const post = http.expectOne("http://localhost:8080/api/prospectos")
    expect(post.request.body).toEqual(leadBody)
    post.flush({ ...leadWire, idClienteVinculado: 9 })
    const createdResult = await created
    expect(createdResult.success && createdResult.data.linkedCustomerId).toBeUndefined()

    const updated = firstValueFrom(
      repository.updateLead({ id: 7, ...leadInput, comentarioSeguimiento: null })
    )
    const put = http.expectOne(detailUrl)
    expect(put.request.body).toEqual({ ...leadBody, comentarioSeguimiento: null })
    put.flush({ ...leadWire, idClienteVinculado: 9 })
    const updatedResult = await updated
    expect(updatedResult.success && updatedResult.data.linkedCustomerId).toBeUndefined()
    http.expectNone(() => true)
  })

  it("treats an omitted or null link as the normal absence and never infers a customer", async () => {
    for (const wire of [leadWire, { ...leadWire, idClienteVinculado: null }]) {
      const pending = firstValueFrom(repository.findLead(7))
      http.expectOne(detailUrl).flush(wire)
      const result = await pending
      expect(result).toMatchObject({ success: true, data: { id: 7 } })
      expect(result.success && result.data.linkedCustomerId).toBeUndefined()
    }
    http.expectNone(() => true)
  })

  it.each([
    ["a zero id", 0],
    ["a negative id", -9],
    ["a fractional id", 9.5],
    ["a numeric string", "9"],
    ["an oversized id", 2147483648],
    ["a boolean", true],
    ["an object", { id: 9 }]
  ])("rejects %s as an invalid protected detail response", async (_label, idClienteVinculado) => {
    const pending = firstValueFrom(repository.findLead(7))
    http.expectOne(detailUrl).flush({ ...leadWire, idClienteVinculado })
    expect(await pending).toMatchObject({ success: false, error: { code: "INVALID_RESPONSE" } })
    http.expectNone(() => true)
  })

  it("fails only the detail for a malformed link and keeps the next verified read", async () => {
    const malformed = firstValueFrom(repository.findLead(7))
    http.expectOne(detailUrl).flush({ ...leadWire, idClienteVinculado: 0 })
    expect(await malformed).toMatchObject({
      success: false,
      error: { code: "INVALID_RESPONSE" }
    })
    const list = firstValueFrom(repository.listLeads({}))
    http
      .expectOne(url("pagina=0&tamanio=20"))
      .flush(wirePage([{ ...leadWire, idClienteVinculado: 0 }]))
    expect(await list).toMatchObject({ success: true, data: { items: [{ id: 7 }] } })
    const valid = firstValueFrom(repository.findLead(7))
    http.expectOne(detailUrl).flush({ ...leadWire, idClienteVinculado: 9 })
    expect(await valid).toMatchObject({ success: true, data: { linkedCustomerId: 9 } })
    http.expectNone(() => true)
  })
})

describe("Acquisition conversion account HTTP boundary", () => {
  let repository: AcquisitionRepositoryImpl, http: HttpTestingController
  const conversionUrl = "http://localhost:8080/api/prospectos/7/conversion"
  const converted = (patch: object = {}) => ({
    idCliente: 91,
    nombre: "Cliente convertido",
    tipo: CustomerType.RESIDENTIAL,
    correo: "prospecto@example.test",
    telefono: null,
    activo: true,
    idUsuario: null,
    fechaCreacion: "2026-01-01T00:00:00Z",
    fechaActualizacion: null,
    idProspecto: 7,
    identificacionFiscal: null,
    sistemaOrigen: null,
    idExterno: null,
    usuarioRegistro: null,
    ...patch
  })
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_URL, useValue: "http://localhost:8080" }
      ]
    })
    repository = TestBed.inject(AcquisitionRepositoryImpl)
    http = TestBed.inject(HttpTestingController)
  })
  afterEach(() => http.verify())

  it("omits every account key when the conversion does not request an account", async () => {
    const pending = firstValueFrom(
      repository.convertLead({ leadId: 7, type: CustomerType.RESIDENTIAL })
    )
    const request = http.expectOne(conversionUrl)
    expect(request.request.method).toBe("POST")
    expect(request.request.body).toEqual({ tipo: CustomerType.RESIDENTIAL })
    expect(Object.keys(request.request.body)).not.toContain("crearCuenta")
    expect(Object.keys(request.request.body)).not.toContain("password")
    request.flush(converted())
    expect(await pending).toMatchObject({ success: true, data: { id: 91, leadId: 7 } })
  })

  it("sends an explicit crearCuenta true with the untrimmed password only when asked", async () => {
    const pending = firstValueFrom(
      repository.convertLead({
        leadId: 7,
        type: CustomerType.COMMERCIAL,
        createAccount: true,
        password: " Clave 1234 "
      })
    )
    const request = http.expectOne(conversionUrl)
    expect(request.request.body).toEqual({
      tipo: CustomerType.COMMERCIAL,
      crearCuenta: true,
      password: " Clave 1234 "
    })
    request.flush(converted({ tipo: CustomerType.COMMERCIAL }))
    expect(await pending).toMatchObject({ success: true, data: { id: 91 } })
  })

  it("keeps the documented false state without a password when the caller declines the account", async () => {
    const pending = firstValueFrom(
      repository.convertLead({ leadId: 7, type: CustomerType.RESIDENTIAL, createAccount: false })
    )
    const request = http.expectOne(conversionUrl)
    expect(request.request.body).toEqual({
      tipo: CustomerType.RESIDENTIAL,
      crearCuenta: false
    })
    request.flush(converted())
    expect(await pending).toMatchObject({ success: true })
  })

  it.each([
    ["a requested account without a password", { createAccount: true }],
    ["a password without the account request", { password: "Clave1234" }]
  ])("refuses %s before any HTTP", async (_label, account) => {
    const result = await firstValueFrom(
      repository.convertLead({
        leadId: 7,
        type: CustomerType.RESIDENTIAL,
        ...account
      } as ConvertLeadParams)
    )
    expect(!result.success && result.error.code).toBe("INVALID_INPUT")
    http.expectNone(() => true)
  })

  it.each([
    ["correoParaCuenta", "ACCOUNT_EMAIL_REQUIRED"],
    ["passwordParaCuenta", "ACCOUNT_PASSWORD_REQUIRED"],
    ["passwordSoloConCuenta", "ACCOUNT_PASSWORD_WITHOUT_ACCOUNT"]
  ])("decodes the documented %s marker into its own typed code", async (marker, code) => {
    const pending = firstValueFrom(
      repository.convertLead({
        leadId: 7,
        type: CustomerType.RESIDENTIAL,
        createAccount: true,
        password: "Clave1234"
      })
    )
    http.expectOne(conversionUrl).flush(
      {
        codigo: 400,
        mensaje: "Private text must not reach UI",
        errores: { [marker]: "x" }
      },
      { status: 400, statusText: "Bad Request" }
    )
    const result = await pending
    expect(!result.success && result.error.code).toBe(code)
    expect(result.success ? "" : result.error.message).not.toContain("Private")
  })

  it("keeps an undocumented 400 generic and does not widen the marker allow-list", async () => {
    const pending = firstValueFrom(
      repository.convertLead({
        leadId: 7,
        type: CustomerType.RESIDENTIAL,
        createAccount: true,
        password: "Clave1234"
      })
    )
    http
      .expectOne(conversionUrl)
      .flush(
        { codigo: 400, mensaje: "Private text must not reach UI", errores: { otroCampo: "x" } },
        { status: 400, statusText: "Bad Request" }
      )
    const result = await pending
    expect(!result.success && result.error.code).toBe("INVALID_INPUT")
    expect(result.success ? "" : result.error.message).not.toContain("Private")
  })
})
