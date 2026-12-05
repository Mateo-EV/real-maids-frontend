import { isPlatformBrowser } from "@angular/common"
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  PLATFORM_ID
} from "@angular/core"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { serviceTypeLabel } from "@/app/shared/i18n/service-type-label"
import { AgendaEntry } from "../../../domain/models/operations-read.models"
import {
  AgendaText,
  AGENDA_WEEKDAY_KEYS,
  operationsAgendaMessage
} from "../../i18n/operations-agenda.messages"
import { AgendaView, agendaRange } from "../../navigation/agenda-calendar"
import {
  AgendaMonthCell,
  AgendaSlot,
  AgendaWindow,
  AgendaWindowBand,
  agendaEntryLabel,
  agendaMonthCells,
  agendaStaffNames,
  agendaStatusTone,
  agendaTimeGrid,
  hourLabel,
  weekdayShort
} from "../../navigation/agenda-layout"

/** Monday-first weekday strip of the month board; the queried week is always Monday→Sunday. */

interface AgendaSlotView {
  readonly entry: AgendaEntry
  readonly label: string
  readonly tone: string
  readonly top: number
  readonly height: number
  readonly lane: number
  readonly lanes: number
  readonly left: string
  readonly width: string
  /** Supplied staff names, the documented absence, or empty when they are not shown at all. */
  readonly staff: string
  readonly unassigned: boolean
  readonly service: string
}

interface AgendaColumnView {
  readonly date: string
  readonly weekday: string
  readonly dayNumber: string
  readonly slots: readonly AgendaSlotView[]
  /** Working hours supplied for this column, drawn behind the shifts. */
  readonly windows: readonly AgendaWindowBand[]
  /** The supplied all-day flag of this column, drawn as one band with its own label. */
  readonly blocked: boolean
}

interface AgendaChipView {
  readonly entry: AgendaEntry
  readonly label: string
  readonly tone: string
  /** Customer and assigned staff of the compact month chip. */
  readonly meta: string
}

interface AgendaMonthCellView {
  readonly date: string | null
  readonly dayNumber: string
  readonly inMonth: boolean
  readonly weekday: string
  readonly chips: readonly AgendaChipView[]
}

/**
 * Own agenda board built from the project's own tokens and Helm pieces, with no calendar library.
 *
 * The renderer only owns geometry and markup: the page keeps the query, the explicit reference
 * date and the navigation that follows a selected order. The backend supplies literal civil dates
 * and clock texts, so every value shown here is the supplied text — no time zone, no `today` and no
 * server-rendered schedule. Only the authored words (weekday names, accessible field names and the
 * documented absences) resolve through the locale scope of the private experience.
 */
@Component({
  selector: "app-agenda-board",
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: "./agenda-board.html",
  styleUrl: "./agenda-board.css"
})
export class AgendaBoard {
  /** SSR and prerender render nothing: the board is a client-side reading surface. */
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID))

  readonly entries = input<readonly AgendaEntry[]>([])
  /**
   * T3/S3 — working hours supplied by the page for the queried dates. They widen the hour axis, so a
   * candidate with no shift that day is still readable. Nothing here reads a staff record or derives
   * availability: the page hands over the literal slots it verified, and a gap between them stays
   * unknown rather than free.
   */
  readonly windows = input<readonly AgendaWindow[]>([])
  /** T3/S4 — supplied all-day flags (an approved absence on that date), never a reason text. */
  readonly blockedDates = input<readonly string[]>([])
  /** Explicit civil date (`YYYY-MM-DD`) chosen by the user; blank renders nothing. */
  readonly selectedDate = input("")
  readonly view = input<AgendaView>("day")
  readonly busy = input(false)
  /**
   * T3/S2 — whether the assigned staff of a shift may be shown. The default keeps every existing
   * consumer (Operations and the staff experience) exactly as it rendered before.
   *
   * The customer-own payload (`GET /api/agenda/propia`) never carries `asignados`, so in that
   * consumer the documented absence («Sin personal asignado») would state as a fact something the
   * backend withheld on purpose. With `false` the board omits the staff line and its segment of the
   * accessible label, and claims nothing instead.
   */
  readonly assignedStaffVisible = input(true)
  /** The page owns navigation: this component never imports Router. */
  readonly orderSelected = output<number>()

  private readonly i18n = inject(LocaleScope)
  /** Authored copy of the active locale; supplied values never resolve through it. */
  readonly t: AgendaText = (key, params) =>
    operationsAgendaMessage(this.i18n.language(), key, params)

  readonly weekdays = computed(() => AGENDA_WEEKDAY_KEYS.map(key => this.t(key)))
  readonly hourLabel = hourLabel

  readonly range = computed(() => agendaRange(this.selectedDate(), this.view()))
  readonly renderable = computed(() => this.browser && this.range() !== undefined)

  private readonly timeGrid = computed(() => {
    const range = this.range()
    if (!range || this.view() === "month") return undefined
    return agendaTimeGrid(range.dates, this.entries(), this.windows())
  })

  private readonly monthGrid = computed(() => {
    const range = this.range()
    if (!range || this.view() !== "month") return undefined
    return agendaMonthCells(range.dates, this.entries())
  })

  readonly axis = computed(() => this.timeGrid()?.axis)
  readonly unplaced = computed<readonly AgendaChipView[]>(() =>
    (this.timeGrid()?.unplaced ?? []).map(entry => this.chip(entry))
  )
  readonly columns = computed<readonly AgendaColumnView[]>(() => {
    const bands = this.timeGrid()?.windows ?? []
    const blocked = new Set(this.blockedDates())
    return (this.timeGrid()?.columns ?? []).map(column => ({
      date: column.date,
      // Authored weekday of the same civil date, resolved in this consumer's locale.
      weekday: weekdayShort(column.date, this.t),
      dayNumber: column.dayNumber,
      slots: column.slots.map(slot => this.slot(slot)),
      windows: bands.filter(band => band.date === column.date),
      blocked: blocked.has(column.date)
    }))
  })
  readonly monthCells = computed<readonly AgendaMonthCellView[]>(
    () => this.monthGrid()?.map(cell => this.monthCell(cell)) ?? []
  )
  /**
   * Column and hour counts travel as CSS custom properties: the grid geometry lives in one CSS
   * rule instead of a per-run template style.
   */
  readonly boardVars = computed<Record<string, string>>(() => ({
    "--agenda-columns": String(Math.max(1, this.columns().length)),
    "--agenda-hours": String(Math.max(1, this.axis()?.hours.length ?? 1))
  }))
  /**
   * The drawn structure of the queried window: the board exists as soon as the window does, so a
   * verified empty reading still shows the agenda instead of a sentence about no results. Supplied
   * working hours or an all-day flag of the window also draw it, because those are verified content
   * of that day too.
   */
  readonly hasContent = computed(
    () =>
      this.columns().length > 0 ||
      this.monthCells().length > 0 ||
      this.unplaced().length > 0 ||
      this.windowsInRange() ||
      this.blockedInRange()
  )
  /** No shift of the window could be drawn: the agenda renders empty. */
  readonly emptyBoard = computed(
    () =>
      this.hasContent() &&
      !this.unplaced().length &&
      !this.windowsInRange() &&
      !this.blockedInRange() &&
      !this.columns().some(column => column.slots.length > 0) &&
      !this.monthCells().some(cell => cell.chips.length > 0)
  )
  /** Only supplied windows of the queried window count as drawable content. */
  private readonly windowsInRange = computed(() => {
    const dates = this.range()?.dates
    return !!dates?.length && this.windows().some(window => dates.includes(window.date))
  })
  private readonly blockedInRange = computed(() => {
    const dates = this.range()?.dates
    return !!dates?.length && this.blockedDates().some(date => dates.includes(date))
  })

  select(entry: AgendaEntry): void {
    const orderId = entry.orderId
    if (!Number.isSafeInteger(orderId) || orderId <= 0 || orderId > 2147483647) return
    this.orderSelected.emit(orderId)
  }

  private chip(entry: AgendaEntry): AgendaChipView {
    return {
      entry,
      label: this.label(entry),
      tone: agendaStatusTone(entry.status),
      meta: this.assignedStaffVisible()
        ? `${entry.customerName} · ${agendaStaffNames(entry, this.t)}`
        : entry.customerName
    }
  }

  /**
   * The whole supplied projection, minus the staff segment when this consumer never receives one.
   * Only that documented line is removed: the rest of the label is untouched.
   */
  private label(entry: AgendaEntry): string {
    const full = agendaEntryLabel(entry, this.t, this.serviceLabel)
    if (this.assignedStaffVisible()) return full
    const line = `${this.t("label.staff")}: ${agendaStaffNames(entry, this.t)}`
    return full.endsWith(`\n${line}`) ? full.slice(0, -(line.length + 1)) : full
  }

  /**
   * Supplied service type in the locale this board applies: the one shared bilingual label. It reads
   * the locale signal when the label is built, so a confirmed change re-renders without a remount.
   */
  private readonly serviceLabel = (name: string | null): string | null =>
    serviceTypeLabel(name, this.i18n.language())

  private slot(slot: AgendaSlot): AgendaSlotView {
    const { entry } = slot
    const visible = this.assignedStaffVisible()
    const assigned = entry.assignedStaff.some(member => member.name.trim().length > 0)
    return {
      entry,
      label: this.label(entry),
      tone: agendaStatusTone(entry.status),
      top: slot.top,
      height: slot.height,
      lane: slot.lane,
      lanes: slot.lanes,
      // Two simultaneous orders share the lane area instead of hiding each other.
      left: `calc(${(slot.lane / slot.lanes) * 100}% + 2px)`,
      width: `calc(${100 / slot.lanes}% - 4px)`,
      staff: visible ? agendaStaffNames(entry, this.t) : "",
      unassigned: visible && !assigned,
      // A service type the API did not supply prints nothing: the accessible label keeps the absence.
      service: serviceTypeLabel(entry.serviceTypeName, this.i18n.language()) ?? ""
    }
  }

  private monthCell(cell: AgendaMonthCell): AgendaMonthCellView {
    return {
      date: cell.date,
      dayNumber: cell.dayNumber,
      inMonth: cell.inMonth,
      weekday: cell.date === null ? "" : weekdayShort(cell.date, this.t),
      chips: cell.entries.map(entry => this.chip(entry))
    }
  }
}
