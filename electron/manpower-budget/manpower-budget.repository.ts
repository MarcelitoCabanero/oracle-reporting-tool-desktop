import sql from 'mssql'
import { getActiveSessionUsername } from '../auth/auth.service.js'
import { getHqDbPool } from '../database/hqdb.js'
import { resolveActiveLocationName } from '../database/hybrid-date-split.js'
import { getLocalDbPool } from '../database/localdb.js'
import type {
  CsStatus,
  DailyBudgetCell,
  DailyBudgetData,
  DailyBudgetDayRow,
  DailyBudgetSummary,
  DailyPositionTotal,
  ManpowerBudgetResult,
  ManpowerErrorCode,
  ManpowerPosition,
  PayBasis,
  SaveManpowerDailyInput,
} from './manpower-budget.types.js'

const LOCKED_MONTH_MESSAGE =
  'This month is locked for Desktop encoding. Contact your Area Manager or Admin to adjust or reopen it via Web.'

const SCHEMA_NOT_INSTALLED_MESSAGE =
  'Manpower Budget is not yet set up on OracleDB (missing dbo.usp_GetManpowerDailyBudget or dbo.manpower_positions). Please ask your System Administrator to run 010_create_manpower_budget_schema.sql on OracleDB.'

function formatDateOnly(value: unknown): string {
  if (!value) return ''
  if (value instanceof Date) {
    const year = value.getUTCFullYear()
    const month = String(value.getUTCMonth() + 1).padStart(2, '0')
    const day = String(value.getUTCDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  }
  const str = String(value)
  return str.includes('T') ? (str.split('T')[0] ?? str) : str
}

function normalizeCsStatus(value: unknown): CsStatus {
  const s = String(value ?? 'NA').trim().toUpperCase()
  if (s === 'OK' || s === 'WARNING' || s === 'BREACH') return s
  return 'NA'
}

function normalizePayBasis(value: unknown): PayBasis {
  return String(value ?? 'DAILY').trim().toUpperCase() === 'MONTHLY' ? 'MONTHLY' : 'DAILY'
}

function extractSqlErrorNumbers(error: unknown): number[] {
  const numbers: number[] = []
  if (!error || typeof error !== 'object') return numbers
  const err = error as {
    number?: unknown
    originalError?: {
      number?: unknown
      info?: { number?: unknown }
    }
    precedingErrors?: Array<{ number?: unknown; originalError?: { info?: { number?: unknown } } }>
  }
  if (typeof err.number === 'number') numbers.push(err.number)
  if (typeof err.originalError?.number === 'number') numbers.push(err.originalError.number)
  if (typeof err.originalError?.info?.number === 'number') {
    numbers.push(err.originalError.info.number)
  }
  if (Array.isArray(err.precedingErrors)) {
    for (const prev of err.precedingErrors) {
      if (typeof prev?.number === 'number') numbers.push(prev.number)
      if (typeof prev?.originalError?.info?.number === 'number') {
        numbers.push(prev.originalError.info.number)
      }
    }
  }
  return numbers
}

function classifyManpowerSqlError(
  error: unknown,
  fallbackMessage: string,
): { errorCode: ManpowerErrorCode; message: string } {
  const numbers = extractSqlErrorNumbers(error)
  const rawMessage = error instanceof Error ? error.message : String(error ?? '')
  const lower = rawMessage.toLowerCase()
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code ?? '').toUpperCase()
      : ''

  if (numbers.includes(50010) || lower.includes('locked for desktop encoding')) {
    return {
      errorCode: 'MONTH_LOCKED',
      message: LOCKED_MONTH_MESSAGE,
    }
  }

  if (
    numbers.includes(208) ||
    numbers.includes(2812) ||
    lower.includes('invalid object name') ||
    lower.includes('could not find stored procedure')
  ) {
    return {
      errorCode: 'SCHEMA_NOT_INSTALLED',
      message: SCHEMA_NOT_INSTALLED_MESSAGE,
    }
  }

  if (
    code === 'ESOCKET' ||
    code === 'ETIMEOUT' ||
    code === 'ELOGIN' ||
    code === 'ENOTFOUND' ||
    code === 'ECONNREFUSED' ||
    lower.includes('failed to connect') ||
    lower.includes('connection is closed') ||
    lower.includes('login failed')
  ) {
    return {
      errorCode: 'DB_UNAVAILABLE',
      message:
        'Unable to reach HQ OracleDB. Check your network connection or HQ database settings and try again.',
    }
  }

  return {
    errorCode: 'UNKNOWN',
    message: rawMessage || fallbackMessage,
  }
}

function validateYearMonth(year: number, month: number): string | null {
  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    return 'Invalid year parameter.'
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    return 'Month must be between 1 and 12.'
  }
  return null
}

const CS_WARNING_BUFFER = 0.015

function round2(value: number): number {
  return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100
}

function evaluateCsStatus(csPct: number | null, targetCsPct: number): CsStatus {
  if (csPct === null || !Number.isFinite(csPct)) return 'NA'
  if (csPct <= targetCsPct + 1e-9) return 'OK'
  if (csPct <= targetCsPct + CS_WARNING_BUFFER + 1e-9) return 'WARNING'
  return 'BREACH'
}

function formatLocalDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

async function queryLocalLiveNetSalesByDate(
  startDate: string,
  endDate: string,
): Promise<Map<string, number>> {
  const salesByDate = new Map<string, number>()
  try {
    const localPool = await getLocalDbPool()
    const res = await localPool
      .request()
      .input('startDate', sql.Date, startDate)
      .input('endDate', sql.Date, endDate)
      .query(`
        SELECT
          CAST(BusinessDate AS date) AS businessDate,
          ISNULL(SUM(NetSales), 0) AS netSales
        FROM dbo.v_salesdetails
        WHERE CAST(BusinessDate AS date) BETWEEN @startDate AND @endDate
          AND CAST(BusinessDate AS date) <= CAST(GETDATE() AS date)
        GROUP BY CAST(BusinessDate AS date)
      `)

    for (const row of res.recordset as Array<Record<string, unknown>>) {
      const dateStr = formatDateOnly(row.businessDate)
      const netSales = round2(Number(row.netSales ?? 0))
      if (dateStr && netSales > 0) {
        salesByDate.set(dateStr, netSales)
      }
    }
  } catch (error) {
    console.warn('Unable to read live NetSales from LocalDB for Manpower Budget:', error)
  }
  return salesByDate
}

function normalizeRecordsets(
  recordsets: unknown,
): Array<Array<Record<string, unknown>>> {
  if (Array.isArray(recordsets)) {
    return recordsets as Array<Array<Record<string, unknown>>>
  }
  if (recordsets && typeof recordsets === 'object') {
    return Object.values(recordsets as Record<string, Array<Record<string, unknown>>>)
  }
  return []
}

export async function loadManpowerDailyBudget(
  year: number,
  month: number,
): Promise<ManpowerBudgetResult> {
  const validationError = validateYearMonth(year, month)
  if (validationError) {
    return { success: false, errorCode: 'INVALID_INPUT', message: validationError }
  }

  let locationName: string
  try {
    locationName = await resolveActiveLocationName()
  } catch (error) {
    console.error('Failed to resolve active store location for Manpower Budget:', error)
    return {
      success: false,
      errorCode: 'STORE_NOT_RESOLVED',
      message:
        'Active store location could not be resolved from your session or Local POS database.',
    }
  }

  if (!locationName) {
    return {
      success: false,
      errorCode: 'STORE_NOT_RESOLVED',
      message:
        'No active store location is configured for this terminal. Please log in with a store account.',
    }
  }

  try {
    const pool = await getHqDbPool()
    const [posRes, spRes] = await Promise.all([
      pool.request().query(`
        SELECT position_code, position_name, short_label, pay_basis, sort_order
        FROM dbo.manpower_positions
        WHERE is_active = 1
        ORDER BY sort_order ASC
      `),
      pool
        .request()
        .input('LocationName', sql.VarChar(50), locationName)
        .input('Year', sql.Int, year)
        .input('Month', sql.Int, month)
        .execute('dbo.usp_GetManpowerDailyBudget'),
    ])

    const recordsets = normalizeRecordsets(spRes.recordsets)
    const cellsRaw = recordsets[0] ?? []
    const daysRaw = recordsets[1] ?? []
    const summaryRaw = (recordsets[2] ?? [])[0] ?? {}
    const posTotalsRaw = recordsets[3] ?? []

    const positions: ManpowerPosition[] = (
      posRes.recordset as Array<Record<string, unknown>>
    ).map((p) => ({
      positionCode: String(p.position_code),
      positionName: String(p.position_name),
      shortLabel: String(p.short_label),
      payBasis: normalizePayBasis(p.pay_basis),
      sortOrder: Number(p.sort_order ?? 0),
    }))

    const cellsByDay = new Map<number, Record<string, DailyBudgetCell>>()
    for (const c of cellsRaw) {
      const dayNum = Number(c.day_num)
      const map = cellsByDay.get(dayNum) ?? {}
      map[String(c.position_code)] = {
        headcountMr: Number(c.headcount_mr ?? 0),
        shiftHours: Number(c.shift_hours ?? 9),
        manHours: Number(c.man_hours ?? 0),
        dailyRate: Number(c.daily_rate ?? 0),
        csPhp: Number(c.cs_php ?? 0),
        plantillaCount: Number(c.plantilla_count ?? 0),
        existingCount: Number(c.existing_count ?? 0),
        exceedsPlantilla: Boolean(c.exceeds_plantilla),
        sourceApp: c.source_app ? String(c.source_app) : null,
        updatedBy: c.updated_by ? String(c.updated_by) : null,
        updatedAt: c.updated_at ? new Date(String(c.updated_at)).toISOString() : null,
      }
      cellsByDay.set(dayNum, map)
    }

    const days: DailyBudgetDayRow[] = daysRaw.map((d) => {
      const dayNum = Number(d.day_num)
      return {
        dayNum,
        budgetDate: formatDateOnly(d.budget_date),
        actualNetSales: Number(d.actual_net_sales ?? 0),
        totalMr: Number(d.total_mr ?? 0),
        totalMh: Number(d.total_mh ?? 0),
        totalCsPhp: Number(d.total_cs_php ?? 0),
        csPct: d.cs_pct !== null && d.cs_pct !== undefined ? Number(d.cs_pct) : null,
        csStatus: normalizeCsStatus(d.cs_status),
        isUnencodedSalesDay: Boolean(d.is_unencoded_sales_day),
        exceedsPlantillaCount: Number(d.exceeds_plantilla_count ?? 0),
        primarySourceApp: d.primary_source_app ? String(d.primary_source_app) : null,
        remarks: d.remarks ? String(d.remarks) : '',
        cells: cellsByDay.get(dayNum) ?? {},
      }
    })

    const positionTotals: DailyPositionTotal[] = posTotalsRaw.map((pt) => ({
      positionCode: String(pt.position_code),
      sortOrder: Number(pt.sort_order ?? 0),
      totalMr: Number(pt.total_mr ?? 0),
      totalMh: Number(pt.total_mh ?? 0),
      totalCsPhp: Number(pt.total_cs_php ?? 0),
      plantillaCount: Number(pt.plantilla_count ?? 0),
      existingCount: Number(pt.existing_count ?? 0),
      isOver26Mandays: Boolean(pt.is_over_26_mandays),
      isUnderEncodedMandays: Boolean(pt.is_under_encoded_mandays),
    }))

    const summary: DailyBudgetSummary = {
      locationName: String(summaryRaw.location_name ?? locationName).trim(),
      year: Number(summaryRaw.budget_year ?? year),
      month: Number(summaryRaw.budget_month ?? month),
      tierId: Number(summaryRaw.tier_id ?? 0),
      tierCode: String(summaryRaw.tier_code ?? 'NCR'),
      tierName: String(summaryRaw.tier_name ?? 'NCR'),
      targetCsPct: Number(summaryRaw.target_cs_pct ?? 0.15),
      isLockedForDesktop: Boolean(summaryRaw.is_locked_for_desktop),
      lockOverride:
        summaryRaw.lock_override !== null && summaryRaw.lock_override !== undefined
          ? Boolean(summaryRaw.lock_override)
          : null,
      lockReason: summaryRaw.lock_reason ? String(summaryRaw.lock_reason) : null,
      matchedDaysCsPhp: Number(summaryRaw.matched_days_cs_php ?? 0),
      matchedDaysNetSales: Number(summaryRaw.matched_days_net_sales ?? 0),
      mtdCsPct:
        summaryRaw.mtd_cs_pct !== null && summaryRaw.mtd_cs_pct !== undefined
          ? Number(summaryRaw.mtd_cs_pct)
          : null,
      mtdCsStatus: normalizeCsStatus(summaryRaw.mtd_cs_status),
      fullMonthScheduledCsPhp: Number(summaryRaw.full_month_scheduled_cs_php ?? 0),
      fullMonthMh: Number(summaryRaw.full_month_mh ?? 0),
      totalActualNetSales: Number(summaryRaw.total_actual_net_sales ?? 0),
      encodedSalesDays: Number(summaryRaw.encoded_sales_days ?? 0),
      totalSalesDays: Number(summaryRaw.total_sales_days ?? 0),
      unencodedSalesDays: Number(summaryRaw.unencoded_sales_days ?? 0),
      exceedsPlantillaCells: Number(summaryRaw.exceeds_plantilla_cells ?? 0),
    }

    // Enrich unposted days up to today (including current date) with live Local POS NetSales
    const todayIso = formatLocalDate(new Date())
    const unpostedUpToToday = days.filter(
      (d) => d.budgetDate && d.budgetDate <= todayIso && d.actualNetSales <= 0,
    )
    if (unpostedUpToToday.length > 0) {
      const firstDate = unpostedUpToToday[0].budgetDate
      const lastDate = unpostedUpToToday[unpostedUpToToday.length - 1].budgetDate
      const localSales = await queryLocalLiveNetSalesByDate(firstDate, lastDate)

      let anyUpdated = false
      for (const day of days) {
        if (day.actualNetSales <= 0 && localSales.has(day.budgetDate)) {
          const liveSales = localSales.get(day.budgetDate) ?? 0
          if (liveSales > 0) {
            day.actualNetSales = liveSales
            day.isLiveLocalSales = true
            day.csPct = day.totalMr > 0 ? day.totalCsPhp / liveSales : null
            day.csStatus = evaluateCsStatus(day.csPct, summary.targetCsPct)
            day.isUnencodedSalesDay = day.totalMr === 0
            anyUpdated = true
          }
        }
      }

      if (anyUpdated) {
        let matchedCs = 0
        let matchedSales = 0
        let totalSales = 0
        let encodedSalesDays = 0
        let totalSalesDays = 0
        let unencodedSalesDays = 0

        for (const day of days) {
          totalSales = round2(totalSales + day.actualNetSales)
          if (day.actualNetSales > 0) {
            totalSalesDays += 1
            if (day.totalMr > 0) {
              encodedSalesDays += 1
              matchedCs = round2(matchedCs + day.totalCsPhp)
              matchedSales = round2(matchedSales + day.actualNetSales)
            } else {
              unencodedSalesDays += 1
            }
          }
        }

        summary.matchedDaysCsPhp = matchedCs
        summary.matchedDaysNetSales = matchedSales
        summary.mtdCsPct = matchedSales > 0 ? matchedCs / matchedSales : null
        summary.mtdCsStatus = evaluateCsStatus(summary.mtdCsPct, summary.targetCsPct)
        summary.totalActualNetSales = totalSales
        summary.encodedSalesDays = encodedSalesDays
        summary.totalSalesDays = totalSalesDays
        summary.unencodedSalesDays = unencodedSalesDays
      }
    }

    const data: DailyBudgetData = { positions, summary, days, positionTotals }
    return { success: true, data }
  } catch (error) {
    console.error('Failed to load Manpower Daily Budget:', error)
    const classified = classifyManpowerSqlError(error, 'Failed to load Daily Man-Hours Budget.')
    return {
      success: false,
      errorCode: classified.errorCode,
      message: classified.message,
    }
  }
}

export async function saveManpowerDailyBudget(
  input: SaveManpowerDailyInput,
): Promise<ManpowerBudgetResult> {
  const validationError = validateYearMonth(input.year, input.month)
  if (validationError) {
    return { success: false, errorCode: 'INVALID_INPUT', message: validationError }
  }

  let locationName: string
  try {
    locationName = await resolveActiveLocationName()
  } catch (error) {
    console.error('Failed to resolve active store location for Manpower Budget save:', error)
    return {
      success: false,
      errorCode: 'STORE_NOT_RESOLVED',
      message:
        'Active store location could not be resolved from your session or Local POS database.',
    }
  }

  if (!locationName) {
    return {
      success: false,
      errorCode: 'STORE_NOT_RESOLVED',
      message:
        'No active store location is configured for this terminal. Please log in with a store account.',
    }
  }

  const updatedBy = (getActiveSessionUsername() ?? locationName).slice(0, 50)

  const sanitizedEntries = (Array.isArray(input.entries) ? input.entries : [])
    .filter((e) => e && /^\d{4}-\d{2}-\d{2}$/.test(String(e.budgetDate ?? '')) && e.positionCode)
    .map((e) => ({
      budgetDate: String(e.budgetDate),
      positionCode: String(e.positionCode).trim(),
      headcountMr: Math.max(0, Math.floor(Number(e.headcountMr) || 0)),
    }))

  const sanitizedRemarks = (Array.isArray(input.remarks) ? input.remarks : [])
    .filter((r) => r && /^\d{4}-\d{2}-\d{2}$/.test(String(r.budgetDate ?? '')))
    .map((r) => ({
      budgetDate: String(r.budgetDate),
      remarks: String(r.remarks ?? '').trim().slice(0, 250),
    }))

  try {
    const pool = await getHqDbPool()
    await pool
      .request()
      .input('LocationName', sql.VarChar(50), locationName)
      .input('Year', sql.Int, input.year)
      .input('Month', sql.Int, input.month)
      .input('EntriesJson', sql.NVarChar(sql.MAX), JSON.stringify(sanitizedEntries))
      .input('RemarksJson', sql.NVarChar(sql.MAX), JSON.stringify(sanitizedRemarks))
      .input('SourceApp', sql.VarChar(20), 'desktop')
      .input('UpdatedBy', sql.VarChar(50), updatedBy)
      .execute('dbo.usp_SaveManpowerDailyMonth')

    return await loadManpowerDailyBudget(input.year, input.month)
  } catch (error) {
    console.error('Failed to save Manpower Daily Budget:', error)
    const classified = classifyManpowerSqlError(error, 'Failed to save Daily Man-Hours schedule.')
    return {
      success: false,
      errorCode: classified.errorCode,
      message: classified.message,
    }
  }
}
