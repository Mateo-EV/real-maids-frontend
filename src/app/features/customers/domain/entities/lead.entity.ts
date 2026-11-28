/**
 * Structured values the public quote form captured for a prospect (backend `cotizacionWeb`).
 *
 * Only the protected detail projects it: the server omits the object for internal and historical
 * records, and the legacy columns stay nullable, so every value here is supplied or null and none of
 * them is derived. The service type keeps the catalogue identity plus the name the server actually
 * stored, the home size stays the closed wire code (presentation owns its label), and the preferred
 * day stays the literal `YYYY-MM-DD` calendar date with no clock or timezone.
 */
export class LeadWebQuote {
  private constructor(
    public readonly serviceTypeId: number | null,
    public readonly serviceTypeName: string | null,
    public readonly postalCode: string | null,
    public readonly homeSize: string | null,
    public readonly preferredDay: string | null
  ) {}

  static create(
    serviceTypeId: number | null,
    serviceTypeName: string | null,
    postalCode: string | null,
    homeSize: string | null,
    preferredDay: string | null
  ): LeadWebQuote {
    return new LeadWebQuote(serviceTypeId, serviceTypeName, postalCode, homeSize, preferredDay)
  }
}

export class Lead {
  private constructor(
    public readonly id: number,
    public readonly originId: number,
    public readonly stageId: number,
    public readonly name: string,
    public readonly email: string | null,
    public readonly phone: string | null,
    public readonly referenceAddress: string | null,
    public readonly observation: string | null,
    public readonly isConverted: boolean,
    public readonly registeredAt: Date,
    public readonly registeredByUserId: number | null,
    /**
     * `undefined` is the normal state: only the protected detail carries the capture, and even there
     * the server omits it when the record did not come from the public form.
     */
    public readonly webQuote?: LeadWebQuote,
    /**
     * Real client the backend links to this prospect (`idClienteVinculado`), and the normal state is
     * `undefined`: only the protected detail resolves it, and the server omits it when there is no
     * unique positive link. It is never inferred from the email, the converted flag or a lookup; an
     * inactive linked client keeps its id and is revalidated through the customer detail read.
     */
    public readonly linkedCustomerId?: number
  ) {}

  static create(
    id: number,
    originId: number,
    stageId: number,
    name: string,
    email: string | null,
    phone: string | null,
    referenceAddress: string | null,
    observation: string | null,
    isConverted: boolean,
    registeredAt: Date,
    registeredByUserId: number | null,
    webQuote?: LeadWebQuote,
    linkedCustomerId?: number
  ): Lead {
    return new Lead(
      id,
      originId,
      stageId,
      name,
      email,
      phone,
      referenceAddress,
      observation,
      isConverted,
      registeredAt,
      registeredByUserId,
      webQuote,
      linkedCustomerId
    )
  }
}
