import type {
  CsStatus,
  DailyBudgetCell,
  DailyBudgetData,
  DailyPositionTotal,
} from '../../../electron/manpower-budget/manpower-budget.types'

export const CS_WARNING_BUFFER = 0.015 // +1.5% warning band above target_cs_pct

export const MONTH_OPTIONS = [
  { value: 1, label: 'January', short: 'Jan' },
  { value: 2, label: 'February', short: 'Feb' },
  { value: 3, label: 'March', short: 'Mar' },
  { value: 4, label: 'April', short: 'Apr' },
  { value: 5, label: 'May', short: 'May' },
  { value: 6, label: 'June', short: 'Jun' },
  { value: 7, label: 'July', short: 'Jul' },
  { value: 8, label: 'August', short: 'Aug' },
  { value: 9, label: 'September', short: 'Sep' },
  { value: 10, label: 'October', short: 'Oct' },
  { value: 11, label: 'November', short: 'Nov' },
  { value: 12, label: 'December', short: 'Dec' },
] as const

export function round2(value: number): number {
  return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100
}

export function evaluateCsStatus(csPct: number | null, targetCsPct: number): CsStatus {
  if (csPct === null || !Number.isFinite(csPct)) return 'NA'
  if (csPct <= targetCsPct + 1e-9) return 'OK'
  if (csPct <= targetCsPct + CS_WARNING_BUFFER + 1e-9) return 'WARNING'
  return 'BREACH'
}

export function formatPhp(value: number, showSymbol = true): string {
  const formatted = Number(value || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  return showSymbol ? `₱${formatted}` : formatted
}

export function formatPct(decimal: number | null | undefined): string {
  if (decimal === null || decimal === undefined || !Number.isFinite(decimal)) return '—'
  return `${(decimal * 100).toFixed(2)}%`
}

export function checkExceedsPlantilla(
  headcountMr: number,
  plantillaCount: number,
  existingCount: number,
): boolean {
  return (
    headcountMr > 0 &&
    ((plantillaCount > 0 && headcountMr > plantillaCount) ||
      (plantillaCount === 0 && existingCount > 0 && headcountMr > existingCount))
  )
}

export function isMonthCompleted(year: number, month: number, today: Date = new Date()): boolean {
  // Local calendar date comparison to match SQL Server GETDATE()
  const monthEnd = new Date(year, month, 0)
  const todayLocal = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  return monthEnd < todayLocal
}

/**
 * Recalculates the entire daily schedule, daily totals, Matched-Days MTD CS%,
 * exceeds-plantilla flags, and 26-day man-day sanity flags live as the user edits MR/remarks.
 */
export function recalculateDailyBudget(
  data: DailyBudgetData,
  mrDraft: Record<string, number>,
  remarksDraft: Record<string, string>,
  year: number,
  month: number,
  today: Date = new Date(),
): DailyBudgetData {
  const targetCsPct = data.summary.targetCsPct
  const posTotalsMap = new Map<string, DailyPositionTotal>()

  for (const pos of data.positions) {
    const sample = data.days[0]?.cells[pos.positionCode]
    posTotalsMap.set(pos.positionCode, {
      positionCode: pos.positionCode,
      sortOrder: pos.sortOrder,
      totalMr: 0,
      totalMh: 0,
      totalCsPhp: 0,
      plantillaCount: sample?.plantillaCount ?? 0,
      existingCount: sample?.existingCount ?? 0,
      isOver26Mandays: false,
      isUnderEncodedMandays: false,
    })
  }

  let matchedDaysCsPhp = 0
  let matchedDaysNetSales = 0
  let fullMonthScheduledCsPhp = 0
  let fullMonthMh = 0
  let totalActualNetSales = 0
  let encodedSalesDays = 0
  let totalSalesDays = 0
  let unencodedSalesDays = 0
  let exceedsPlantillaCells = 0

  const days = data.days.map((day) => {
    let dayMr = 0
    let dayMh = 0
    let dayCs = 0
    let dayExceeds = 0
    const nextCells: Record<string, DailyBudgetCell> = {}

    for (const pos of data.positions) {
      const orig = day.cells[pos.positionCode]
      const draftKey = `${day.budgetDate}|${pos.positionCode}`
      const rawMr = mrDraft[draftKey] ?? orig?.headcountMr ?? 0
      const headcountMr = Math.max(0, Math.floor(Number(rawMr) || 0))
      const shiftHours = orig?.shiftHours ?? 9
      const dailyRate = orig?.dailyRate ?? 0
      const manHours = round2(headcountMr * shiftHours)
      const csPhp = round2(headcountMr * dailyRate)
      const plantillaCount = orig?.plantillaCount ?? 0
      const existingCount = orig?.existingCount ?? 0
      const exceedsPlantilla = checkExceedsPlantilla(
        headcountMr,
        plantillaCount,
        existingCount,
      )

      if (exceedsPlantilla) {
        dayExceeds += 1
        exceedsPlantillaCells += 1
      }

      dayMr += headcountMr
      dayMh = round2(dayMh + manHours)
      dayCs = round2(dayCs + csPhp)

      const pt = posTotalsMap.get(pos.positionCode)
      if (pt) {
        pt.totalMr += headcountMr
        pt.totalMh = round2(pt.totalMh + manHours)
        pt.totalCsPhp = round2(pt.totalCsPhp + csPhp)
      }

      nextCells[pos.positionCode] = {
        headcountMr,
        shiftHours,
        manHours,
        dailyRate,
        csPhp,
        plantillaCount,
        existingCount,
        exceedsPlantilla,
        sourceApp: orig?.sourceApp ?? null,
        updatedBy: orig?.updatedBy ?? null,
        updatedAt: orig?.updatedAt ?? null,
      }
    }

    fullMonthScheduledCsPhp = round2(fullMonthScheduledCsPhp + dayCs)
    fullMonthMh = round2(fullMonthMh + dayMh)
    totalActualNetSales = round2(totalActualNetSales + day.actualNetSales)

    const isUnencodedSalesDay = day.actualNetSales > 0 && dayMr === 0
    if (day.actualNetSales > 0) {
      totalSalesDays += 1
      if (dayMr > 0) {
        encodedSalesDays += 1
        matchedDaysCsPhp = round2(matchedDaysCsPhp + dayCs)
        matchedDaysNetSales = round2(matchedDaysNetSales + day.actualNetSales)
      } else {
        unencodedSalesDays += 1
      }
    }

    const csPct = day.actualNetSales > 0 && dayMr > 0 ? dayCs / day.actualNetSales : null

    return {
      ...day,
      totalMr: dayMr,
      totalMh: dayMh,
      totalCsPhp: dayCs,
      csPct,
      csStatus: evaluateCsStatus(csPct, targetCsPct),
      isUnencodedSalesDay,
      exceedsPlantillaCount: dayExceeds,
      remarks: remarksDraft[day.budgetDate] ?? day.remarks,
      cells: nextCells,
    }
  })

  const completed = isMonthCompleted(year, month, today)
  const positionTotals = data.positions.map((pos) => {
    const pt = posTotalsMap.get(pos.positionCode)!
    pt.isOver26Mandays = pt.existingCount > 0 && pt.totalMr > pt.existingCount * 26
    pt.isUnderEncodedMandays =
      completed && pt.existingCount > 0 && pt.totalMr < pt.existingCount * 20
    return pt
  })

  const mtdCsPct = matchedDaysNetSales > 0 ? matchedDaysCsPhp / matchedDaysNetSales : null

  return {
    positions: data.positions,
    summary: {
      ...data.summary,
      matchedDaysCsPhp,
      matchedDaysNetSales,
      mtdCsPct,
      mtdCsStatus: evaluateCsStatus(mtdCsPct, targetCsPct),
      fullMonthScheduledCsPhp,
      fullMonthMh,
      totalActualNetSales,
      encodedSalesDays,
      totalSalesDays,
      unencodedSalesDays,
      exceedsPlantillaCells,
    },
    days,
    positionTotals,
  }
}
