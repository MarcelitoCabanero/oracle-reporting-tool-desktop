import { getActiveSessionUsername } from '../auth/auth.service.js'
import { resolveActiveLocationName } from '../database/hybrid-date-split.js'
import { getHourlyDailyReport } from '../hourly-sales/hourly-sales.service.js'
import { loadHourlySummaryInput } from '../hourly-sales/hourly-summary.repository.js'
import { loadManpowerDailyBudget } from '../manpower-budget/manpower-budget.repository.js'
import { loadSalesTargetData } from '../sales-target/sales-target.repository.js'
import {
  loadSavedViberSalesRecord,
  queryChannelSales,
  queryDailyDiscounts,
  queryLastTransactionTime,
  queryMenuItemHighlights,
  saveAndSubmitViberSalesRecord,
  type SavedViberSalesRecord,
} from './viber-sales.repository.js'
import type {
  LoadViberSalesInput,
  SubmitViberSalesInput,
  SubmitViberSalesResult,
  ViberSalesLastHourRow,
  ViberSalesLoadResult,
  ViberSalesMetrics,
  ViberSalesSyncStatus,
} from './viber-sales.types.js'

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function round2(value: number): number {
  return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100
}

function pct(part: number, total: number): number {
  if (!Number.isFinite(total) || total <= 0) return 0
  return round2((part / total) * 100)
}

function formatCompactHour(hour24: number): string {
  const normalized = ((hour24 % 24) + 24) % 24
  const period = normalized >= 12 ? 'PM' : 'AM'
  const hour12 = normalized % 12 || 12
  return `${hour12}${period}`
}

function formatCompactHourRange(hourIndex: number): string {
  return `${formatCompactHour(hourIndex)}-${formatCompactHour(hourIndex + 1)}`
}

function validateBusinessDate(businessDate: string): string {
  const trimmed = String(businessDate ?? '').trim()
  if (!ISO_DATE_RE.test(trimmed)) {
    throw new Error('Please choose a valid business date (YYYY-MM-DD).')
  }
  const parsed = new Date(`${trimmed}T00:00:00.000Z`)
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== trimmed) {
    throw new Error('Please choose a valid calendar date.')
  }
  return trimmed
}

function resolveSyncStatus(record: SavedViberSalesRecord | null): ViberSalesSyncStatus {
  if (!record) return 'not_submitted'
  if (record.headqSyncedAt) return 'synced'
  if (record.headqSyncError) return 'error'
  return 'pending'
}

async function computeLiveMetrics(
  businessDate: string,
  locationName: string,
): Promise<{ metrics: ViberSalesMetrics; warnings: string[] }> {
  const [yearStr, monthStr] = businessDate.split('-')
  const year = Number(yearStr)
  const month = Number(monthStr)
  const quarter = Math.ceil(month / 3)

  const warnings: string[] = []

  const [
    salesTargetOutcome,
    manpowerOutcome,
    discountsOutcome,
    menuHighlightsOutcome,
    channelsOutcome,
    hourlyReportOutcome,
    hourlyManualOutcome,
    lastTxOutcome,
  ] = await Promise.allSettled([
    loadSalesTargetData({ targetYear: year, targetQuarter: quarter }),
    loadManpowerDailyBudget(year, month),
    queryDailyDiscounts(businessDate, locationName),
    queryMenuItemHighlights(businessDate),
    queryChannelSales(businessDate, locationName),
    getHourlyDailyReport({ businessDate, locationName }),
    loadHourlySummaryInput({ dateFrom: businessDate, dateTo: businessDate, locationName }),
    queryLastTransactionTime(businessDate),
  ])

  // 1. Sales, Cumulative, CC, APC, and MSR Categories
  let netSales = 0
  let targetNetSales = 0
  let achievePct = 0
  let cumNetSales = 0
  let monthlyTargetNetSales = 0
  let cumAchievePct = 0
  let customerCount = 0
  let apc = 0
  const msrCategories = {
    donutQty: 0,
    donutAmt: 0,
    beverageQty: 0,
    beverageAmt: 0,
    jpopsQty: 0,
    jpopsAmt: 0,
    jclubQty: 0,
    jclubAmt: 0,
    pastryQty: 0,
    pastryAmt: 0,
    jcoolQty: 0,
    jcoolAmt: 0,
  }

  if (salesTargetOutcome.status === 'fulfilled') {
    const st = salesTargetOutcome.value
    if (st.warning) warnings.push(st.warning)

    const dayRow = st.msrDailyRows.find((r) => r.businessDate === businessDate)
    if (dayRow) {
      netSales = round2(dayRow.actualNetSales)
      targetNetSales = round2(dayRow.targetNetSales)
      achievePct = pct(netSales, targetNetSales)
      customerCount = Math.round(dayRow.actualCustomerCount)
      apc = customerCount > 0 ? round2(netSales / customerCount) : 0

      const getCat = (code: string) => dayRow.categories[code]
      msrCategories.donutQty = round2(getCat('DONUT')?.actualQty ?? 0)
      msrCategories.donutAmt = round2(getCat('DONUT')?.actualNetSales ?? 0)
      msrCategories.beverageQty = round2(getCat('BEVERAGE')?.actualQty ?? 0)
      msrCategories.beverageAmt = round2(getCat('BEVERAGE')?.actualNetSales ?? 0)
      msrCategories.jpopsQty = round2(getCat('JPOPS')?.actualQty ?? 0)
      msrCategories.jpopsAmt = round2(getCat('JPOPS')?.actualNetSales ?? 0)
      msrCategories.jclubQty = round2(getCat('JCLUB')?.actualQty ?? 0)
      msrCategories.jclubAmt = round2(getCat('JCLUB')?.actualNetSales ?? 0)
      msrCategories.pastryQty = round2(getCat('PASTRY_PASTA')?.actualQty ?? 0)
      msrCategories.pastryAmt = round2(getCat('PASTRY_PASTA')?.actualNetSales ?? 0)
      msrCategories.jcoolQty = round2(getCat('JCOOL')?.actualQty ?? 0)
      msrCategories.jcoolAmt = round2(getCat('JCOOL')?.actualNetSales ?? 0)
    }

    // Cumulative MTD actual net sales (1st of month through selected businessDate)
    cumNetSales = round2(
      st.msrDailyRows
        .filter((r) => r.targetMonth === month && r.businessDate <= businessDate)
        .reduce((sum, r) => sum + r.actualNetSales, 0),
    )

    const monthSummary = st.summary.find((s) => s.TargetMonth === month)
    monthlyTargetNetSales = round2(monthSummary?.TargetNetSales ?? 0)
    cumAchievePct = pct(cumNetSales, monthlyTargetNetSales)
  } else {
    console.warn('Viber Sales: loadSalesTargetData failed:', salesTargetOutcome.reason)
    warnings.push('Unable to load DSR / Sales Target data for this date.')
  }

  // 2. Manpower Budget (MH, CS, CS%)
  let manHours = 0
  let costOfStaff = 0
  let csPct = 0

  if (manpowerOutcome.status === 'fulfilled') {
    const mp = manpowerOutcome.value
    if (mp.success) {
      const mpDay = mp.data.days.find((d) => d.budgetDate === businessDate)
      if (mpDay) {
        manHours = round2(mpDay.totalMh)
        costOfStaff = round2(mpDay.totalCsPhp)
        const basisNetSales = netSales > 0 ? netSales : mpDay.actualNetSales
        csPct = basisNetSales > 0
          ? pct(costOfStaff, basisNetSales)
          : mpDay.csPct !== null
            ? round2(mpDay.csPct * 100)
            : 0
      }
    } else if (mp.message) {
      warnings.push(`Manpower Budget: ${mp.message}`)
    }
  } else {
    console.warn('Viber Sales: loadManpowerDailyBudget failed:', manpowerOutcome.reason)
    warnings.push('Manpower Budget could not be loaded from HQ database.')
  }

  // 3. Discounts (SC, PWD, Emp / NatAth / Solo Parent)
  const discounts = {
    scQty: 0,
    scAmt: 0,
    pwdQty: 0,
    pwdAmt: 0,
    empQty: 0,
    empAmt: 0,
  }
  if (discountsOutcome.status === 'fulfilled') {
    const d = discountsOutcome.value
    discounts.scQty = d.scQty
    discounts.scAmt = d.scAmt
    discounts.pwdQty = d.pwdQty
    discounts.pwdAmt = d.pwdAmt
    discounts.empQty = d.empQty
    discounts.empAmt = d.empAmt
    if (d.warning) warnings.push(d.warning)
  } else {
    console.warn('Viber Sales: queryDailyDiscounts failed:', discountsOutcome.reason)
    warnings.push('Unable to load discount transaction counts and amounts.')
  }

  // 4. Menu Item Highlights (v_menuitem_summary, excluding FOC)
  const menuHighlights = {
    familyTreatsQty: 0,
    hotFoodQty: 0,
    premiumDonutsQty: 0,
    sigDrinks20gQty: 0,
    sigDrinks10gQty: 0,
    merchandiseQty: 0,
    merchandiseAmt: 0,
    ecoBagQty: 0,
    ecoBagAmt: 0,
  }
  if (menuHighlightsOutcome.status === 'fulfilled') {
    Object.assign(menuHighlights, menuHighlightsOutcome.value)
  } else {
    console.warn('Viber Sales: queryMenuItemHighlights failed:', menuHighlightsOutcome.reason)
    warnings.push('Unable to load menu item highlights from local v_menuitem_summary.')
  }

  // 4b. Revenue Center Channels (Food Panda, Grab, Drive Thru, SM Online)
  const channels = {
    foodPandaQty: 0,
    foodPandaAmt: 0,
    grabQty: 0,
    grabAmt: 0,
    driveThruQty: 0,
    driveThruAmt: 0,
    smOnlineQty: 0,
    smOnlineAmt: 0,
  }
  if (channelsOutcome.status === 'fulfilled') {
    const ch = channelsOutcome.value
    channels.foodPandaQty = ch.foodPandaQty
    channels.foodPandaAmt = ch.foodPandaAmt
    channels.grabQty = ch.grabQty
    channels.grabAmt = ch.grabAmt
    channels.driveThruQty = ch.driveThruQty
    channels.driveThruAmt = ch.driveThruAmt
    channels.smOnlineQty = ch.smOnlineQty
    channels.smOnlineAmt = ch.smOnlineAmt
    if (ch.warning) warnings.push(ch.warning)
  } else {
    console.warn('Viber Sales: queryChannelSales failed:', channelsOutcome.reason)
    warnings.push('Unable to load Delivery, Drive Thru, and SM Online channel sales.')
  }

  // 5. Hourly Sales Donut Summary, Percentage Allocation, and Last 4 Hours Sold Donuts
  const donutWaste = {
    wp: 0,
    wt: 0,
    wasteDoughPcs: 0,
    wasteDoughGrams: 0,
    rawWaste: 0,
    wFrozenDough: 0,
    we: 0,
    wpl: 0,
    ws: 0,
    wJpopsBoxes: 0,
    staffMealPcs: 0,
  }
  const allocation = {
    soldQty: 0,
    soldPct: 0,
    focQty: 0,
    focPct: 0,
    wasteQty: 0,
    wastePct: 0,
    bufferQty: 0,
    bufferPct: 0,
    varianceQty: 0,
    variancePct: 0,
    transferQty: 0,
    transferPct: 0,
    producedQty: 0,
  }
  const lastFourHours: ViberSalesLastHourRow[] = []

  const manual = hourlyManualOutcome.status === 'fulfilled'
    ? hourlyManualOutcome.value.values
    : null
  if (hourlyManualOutcome.status === 'rejected') {
    console.warn('Viber Sales: loadHourlySummaryInput failed:', hourlyManualOutcome.reason)
    warnings.push('Unable to load Donut Summary manual inputs from CheckPostingDB.')
  }

  const manualSum = (ring: number | null | undefined, shell: number | null | undefined) =>
    round2((ring ?? 0) + (shell ?? 0))

  const promotionsTotal = manualSum(manual?.promotions_ring, manual?.promotions_shell)
  const trainingTotal = manualSum(manual?.training_ring, manual?.training_shell)
  const staffMealPcs = manualSum(manual?.staff_meal_ring, manual?.staff_meal_shell)
  const wasteDoughGrams = manualSum(manual?.waste_dough_grams_ring, manual?.waste_dough_grams_shell)
  const wasteDoughPcs = round2(wasteDoughGrams / 35)
  const wFrozenDough = manualSum(manual?.waste_frozen_dough_ring, manual?.waste_frozen_dough_shell)
  const wJpopsBoxes = manualSum(manual?.buffer_jpops_ring, manual?.buffer_jpops_shell)

  donutWaste.wasteDoughGrams = wasteDoughGrams
  donutWaste.wasteDoughPcs = wasteDoughPcs
  donutWaste.wFrozenDough = wFrozenDough
  donutWaste.wJpopsBoxes = wJpopsBoxes
  donutWaste.staffMealPcs = staffMealPcs

  if (hourlyReportOutcome.status === 'fulfilled') {
    const hr = hourlyReportOutcome.value
    const { summary, posFoc, rows } = hr

    donutWaste.wp = round2(summary.fryingWaste.total)
    donutWaste.wt = round2(summary.toppingWaste.total)
    donutWaste.rawWaste = round2(summary.proofingWaste.total)
    donutWaste.we = round2(summary.proofingWaste.total)
    donutWaste.wpl = round2(summary.fryingWaste.total)
    donutWaste.ws = round2(summary.toppingWaste.total)

    // Exact HourlyDailyReport.tsx Percentage Allocation formulas
    const producedQty = round2(summary.produced.total)
    const soldQty = round2(summary.netProducedSales.total)
    const focQty = round2(
      posFoc.ring +
      posFoc.shell +
      posFoc.jpops +
      posFoc.jclub +
      promotionsTotal +
      trainingTotal +
      staffMealPcs,
    )
    const wasteQty = round2(summary.totalWaste.total)
    const bufferQty = round2(
      summary.proofingWaste.total +
      summary.fryingWaste.total +
      summary.toppingWaste.total +
      wJpopsBoxes,
    )
    const transferQty = round2(summary.transferred.total)
    const varianceQty = round2(
      producedQty - (soldQty + focQty + wasteQty + bufferQty + transferQty),
    )

    allocation.producedQty = producedQty
    allocation.soldQty = soldQty
    allocation.soldPct = pct(soldQty, producedQty)
    allocation.focQty = focQty
    allocation.focPct = pct(focQty, producedQty)
    allocation.wasteQty = wasteQty
    allocation.wastePct = pct(wasteQty, producedQty)
    allocation.bufferQty = bufferQty
    allocation.bufferPct = pct(bufferQty, producedQty)
    allocation.varianceQty = varianceQty
    allocation.variancePct = pct(varianceQty, producedQty)
    allocation.transferQty = transferQty
    allocation.transferPct = pct(transferQty, producedQty)

    // Dynamic Last 4 Hours Sold Donuts (Ring / Shell eq., matching MSSD)
    let lastActiveIdx = -1
    for (let i = rows.length - 1; i >= 0; i -= 1) {
      if (rows[i].sold.total > 0) {
        lastActiveIdx = i
        break
      }
    }

    if (lastActiveIdx >= 0) {
      const startIdx = Math.max(0, lastActiveIdx - 3)
      for (let i = startIdx; i <= lastActiveIdx; i += 1) {
        const r = rows[i]
        lastFourHours.push({
          hourLabel: formatCompactHourRange(i),
          ringQty: round2(r.sold.ring),
          shellQty: round2(r.sold.shell + r.sold.jpops),
        })
      }
    }
  } else {
    console.warn('Viber Sales: getHourlyDailyReport failed:', hourlyReportOutcome.reason)
    warnings.push('Unable to load Hourly Sales Donut Summary report.')
  }

  // 6. Last Transaction Time
  let lastTransactionTime = ''
  if (lastTxOutcome.status === 'fulfilled') {
    lastTransactionTime = lastTxOutcome.value
  } else {
    console.warn('Viber Sales: queryLastTransactionTime failed:', lastTxOutcome.reason)
  }

  // Deduplicate warnings cleanly
  const uniqueWarnings = Array.from(new Set(warnings.filter(Boolean)))

  return {
    metrics: {
      sales: {
        netSales,
        targetNetSales,
        achievePct,
        cumNetSales,
        monthlyTargetNetSales,
        cumAchievePct,
        customerCount,
        apc,
      },
      manpower: {
        manHours,
        costOfStaff,
        csPct,
      },
      discounts,
      msrCategories,
      menuHighlights,
      channels,
      donutWaste,
      allocation,
      lastFourHours,
      lastTransactionTime,
    },
    warnings: uniqueWarnings,
  }
}

export async function loadViberSalesReport(
  input: LoadViberSalesInput,
): Promise<ViberSalesLoadResult> {
  const businessDate = validateBusinessDate(input.businessDate)
  const locationName = await resolveActiveLocationName()
  if (!locationName) {
    throw new Error('Active store location could not be resolved from your session or LocalDB.')
  }

  const { record: saved, hqWarning } = await loadSavedViberSalesRecord(locationName, businessDate)

  // If already Verified on HQDB, return the immutable verified snapshot and lock editing
  if (saved && saved.status === 'Verified') {
    return {
      success: true,
      locationName,
      businessDate,
      status: 'Verified',
      syncStatus: 'synced',
      syncError: null,
      isLocked: true,
      managerName: saved.managerName,
      remarks: saved.remarks,
      verifiedBy: saved.verifiedBy,
      verifiedAt: saved.verifiedAt,
      submittedAt: saved.submittedAt,
      metrics: saved.metrics,
      warnings: hqWarning ? [hqWarning] : [],
    }
  }

  const { metrics, warnings } = await computeLiveMetrics(businessDate, locationName)
  const mergedWarnings = Array.from(
    new Set([...(hqWarning ? [hqWarning] : []), ...warnings]),
  )

  return {
    success: true,
    locationName,
    businessDate,
    status: saved ? 'Pending' : 'Draft',
    syncStatus: resolveSyncStatus(saved),
    syncError: saved?.headqSyncError ?? null,
    isLocked: false,
    managerName: saved?.managerName ?? '',
    remarks: saved?.remarks ?? '',
    verifiedBy: saved?.verifiedBy ?? null,
    verifiedAt: saved?.verifiedAt ?? null,
    submittedAt: saved?.submittedAt ?? null,
    metrics,
    warnings: mergedWarnings,
  }
}

export async function submitViberSalesReport(
  input: SubmitViberSalesInput,
): Promise<SubmitViberSalesResult> {
  const businessDate = validateBusinessDate(input.businessDate)
  const managerName = String(input.managerName ?? '').trim()
  const remarks = String(input.remarks ?? '').trim().slice(0, 1000)

  if (!managerName) {
    return {
      success: false,
      message: 'Please enter the Manager name before submitting the EOD report.',
    }
  }

  if (managerName.length > 120) {
    return {
      success: false,
      message: 'Manager name must be 120 characters or fewer.',
    }
  }

  const locationName = await resolveActiveLocationName()
  if (!locationName) {
    return {
      success: false,
      message: 'Active store location could not be resolved from your session or LocalDB.',
    }
  }

  const { metrics } = await computeLiveMetrics(businessDate, locationName)
  const submittedBy = getActiveSessionUsername() ?? locationName

  const { syncError } = await saveAndSubmitViberSalesRecord({
    locationName,
    businessDate,
    managerName,
    remarks,
    submittedBy,
    metrics,
  })

  const fresh = await loadViberSalesReport({ businessDate })
  return {
    success: true,
    message: syncError
      ? `EOD report saved locally as Pending. HQ sync will retry automatically (${syncError}).`
      : 'EOD report submitted as Pending Verification and synced to HQ.',
    data: fresh,
  }
}
