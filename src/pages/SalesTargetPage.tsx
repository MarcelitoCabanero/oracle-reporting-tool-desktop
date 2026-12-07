import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import {
  AlertTriangle,
  BarChart3,
  CalendarDays,
  Check,
  ChevronDown,
  EyeOff,
  FileSpreadsheet,
  FileText,
  LoaderCircle,
  RefreshCw,
  Search,
  ShoppingBag,
  Store as StoreIcon,
  TrendingUp,
  Users,
  X,
} from 'lucide-react'
import type {
  SalesTargetLoadResult,
  SalesTargetMenuItemSalesResult,
} from '../../electron/sales-target/sales-target.repository'

type SalesTargetTab = 'analytics' | 'msr' | 'sales'

interface PivotMetrics {
  qty: number
  grossAmount: number
  itemDiscount: number
  netSales: number
}

interface PivotedSalesItemRow {
  itemNumber: string
  itemName: string
  bySalesType: Record<string, PivotMetrics>
  rowTotal: PivotMetrics
}

const EMPTY_PIVOT_METRICS: PivotMetrics = {
  qty: 0,
  grossAmount: 0,
  itemDiscount: 0,
  netSales: 0,
}

interface SalesTargetPageCache {
  activeTab: SalesTargetTab
  targetYear: number
  targetQuarter: number
  monthFilter: number
  msrMonth: number
  salesMetric: 'net' | 'gross'
  msrCategoryMode: 'qty' | 'sales'
  data: SalesTargetLoadResult | null
  salesDateFrom: string
  salesDateTo: string
  salesData: SalesTargetMenuItemSalesResult | null
  selectedSalesTypes: string[]
  salesSearch: string
  hideZeroItems: boolean
}

let pageCache: SalesTargetPageCache | null = null

function todayIso(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function firstDayOfMonthIso(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  return `${y}-${m}-01`
}

function isZeroVal(v: number): boolean {
  return Math.abs(Number(v || 0)) < 0.005
}

const ALL_MONTHS: Array<{ month: number; name: string }> = [
  { month: 1, name: 'January' },
  { month: 2, name: 'February' },
  { month: 3, name: 'March' },
  { month: 4, name: 'April' },
  { month: 5, name: 'May' },
  { month: 6, name: 'June' },
  { month: 7, name: 'July' },
  { month: 8, name: 'August' },
  { month: 9, name: 'September' },
  { month: 10, name: 'October' },
  { month: 11, name: 'November' },
  { month: 12, name: 'December' },
]

const money = (v: unknown) =>
  Number(v ?? 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })

const qty = (v: unknown, decimals = 0) =>
  Number(v ?? 0).toLocaleString('en-PH', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  })

const pct = (decimalVal: unknown, decimals = 1) =>
  `${(Number(decimalVal ?? 0) * 100).toFixed(decimals)}%`

function getQuarterMonths(quarter: number): Array<{ month: number; name: string }> {
  const start = (quarter - 1) * 3
  return ALL_MONTHS.slice(start, start + 3)
}

export default function SalesTargetPage() {
  const now = new Date()
  const currentYear = now.getFullYear()
  const currentMonth = now.getMonth() + 1
  const currentQuarter = Math.ceil(currentMonth / 3)

  const [activeTab, setActiveTab] = useState<SalesTargetTab>(
    pageCache?.activeTab ?? 'analytics',
  )
  const [targetYear, setTargetYear] = useState<number>(
    pageCache?.targetYear ?? currentYear,
  )
  const [targetQuarter, setTargetQuarter] = useState<number>(
    pageCache?.targetQuarter ?? currentQuarter,
  )
  const [monthFilter, setMonthFilter] = useState<number>(pageCache?.monthFilter ?? 0)
  const [msrMonth, setMsrMonth] = useState<number>(pageCache?.msrMonth ?? currentMonth)
  const [salesMetric, setSalesMetric] = useState<'net' | 'gross'>(
    pageCache?.salesMetric ?? 'net',
  )
  const [msrCategoryMode, setMsrCategoryMode] = useState<'qty' | 'sales'>(
    pageCache?.msrCategoryMode ?? 'qty',
  )
  const [data, setData] = useState<SalesTargetLoadResult | null>(pageCache?.data ?? null)
  const [loading, setLoading] = useState<boolean>(false)
  const [exporting, setExporting] = useState<'excel' | 'pdf' | null>(null)
  const [error, setError] = useState<string>('')

  // Tab 4: Sales (Menu Item by Sales Type — Pivot Matrix)
  const [salesDateFrom, setSalesDateFrom] = useState<string>(
    pageCache?.salesDateFrom ?? firstDayOfMonthIso(),
  )
  const [salesDateTo, setSalesDateTo] = useState<string>(pageCache?.salesDateTo ?? todayIso())
  const [salesData, setSalesData] = useState<SalesTargetMenuItemSalesResult | null>(
    pageCache?.salesData ?? null,
  )
  const [salesLoading, setSalesLoading] = useState<boolean>(false)
  const [salesError, setSalesError] = useState<string>('')
  const [selectedSalesTypes, setSelectedSalesTypes] = useState<string[]>(
    pageCache?.selectedSalesTypes ?? [],
  )
  const [salesSearch, setSalesSearch] = useState<string>(pageCache?.salesSearch ?? '')
  const [hideZeroItems, setHideZeroItems] = useState<boolean>(pageCache?.hideZeroItems ?? false)

  const loadData = useCallback(async (year: number, quarter: number) => {
    setLoading(true)
    setError('')
    try {
      const res = await window.api.salesTarget.load({
        targetYear: year,
        targetQuarter: quarter,
      })
      if ('success' in res && (res as { success?: boolean }).success === false) {
        throw new Error((res as { message?: string }).message || 'Unable to load DSR.')
      }
      setData(res)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load DSR data.')
    } finally {
      setLoading(false)
    }
  }, [])

  const loadSalesData = useCallback(async (dateFrom: string, dateTo: string) => {
    if (!dateFrom || !dateTo) {
      setSalesError('Please select both Date From and Date To.')
      return
    }
    if (dateTo < dateFrom) {
      setSalesError('Date To cannot be earlier than Date From.')
      return
    }
    setSalesLoading(true)
    setSalesError('')
    try {
      const res = await window.api.salesTarget.loadSales({ dateFrom, dateTo })
      if ('success' in res && (res as { success?: boolean }).success === false) {
        throw new Error(
          (res as { message?: string }).message || 'Unable to load Menu Item by Sales Type.',
        )
      }
      setSalesData(res)
      setSelectedSalesTypes([])
    } catch (e) {
      setSalesError(
        e instanceof Error ? e.message : 'Unable to load Menu Item by Sales Type data.',
      )
    } finally {
      setSalesLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadData(targetYear, targetQuarter)
  }, [targetYear, targetQuarter, loadData])

  useEffect(() => {
    if (activeTab === 'sales' && !salesData && !salesLoading) {
      void loadSalesData(salesDateFrom, salesDateTo)
    }
  }, [activeTab, salesData, salesLoading, salesDateFrom, salesDateTo, loadSalesData])

  useEffect(() => {
    pageCache = {
      activeTab,
      targetYear,
      targetQuarter,
      monthFilter,
      msrMonth,
      salesMetric,
      msrCategoryMode,
      data,
      salesDateFrom,
      salesDateTo,
      salesData,
      selectedSalesTypes,
      salesSearch,
      hideZeroItems,
    }
  }, [
    activeTab,
    targetYear,
    targetQuarter,
    monthFilter,
    msrMonth,
    salesMetric,
    msrCategoryMode,
    data,
    salesDateFrom,
    salesDateTo,
    salesData,
    selectedSalesTypes,
    salesSearch,
    hideZeroItems,
  ])

  const handleMsrMonthChange = (nextMonth: number) => {
    setMsrMonth(nextMonth)
    const neededQuarter = Math.ceil(nextMonth / 3)
    if (neededQuarter !== targetQuarter) {
      setTargetQuarter(neededQuarter)
    }
  }

  const handleQuarterChange = (nextQuarter: number) => {
    setTargetQuarter(nextQuarter)
    setMonthFilter(0)
    const qMonths = getQuarterMonths(nextQuarter)
    if (!qMonths.some((m) => m.month === msrMonth)) {
      setMsrMonth(qMonths[0]?.month ?? 1)
    }
  }

  const worksheet = data?.worksheet ?? null

  const filteredSummary = useMemo(() => {
    const rows = data?.summary ?? []
    if (!monthFilter) return rows
    return rows.filter((r) => Number(r.TargetMonth) === monthFilter)
  }, [data?.summary, monthFilter])

  const filteredWdWe = useMemo(() => {
    const rows = data?.weekdayWeekendBreakdown ?? []
    if (!monthFilter) return rows
    return rows.filter((r) => Number(r.TargetMonth) === monthFilter)
  }, [data?.weekdayWeekendBreakdown, monthFilter])

  const filteredCategories = useMemo(() => {
    const rows = data?.categoryBreakdown ?? []
    if (!monthFilter) return rows
    return rows.filter((r) => Number(r.TargetMonth) === monthFilter)
  }, [data?.categoryBreakdown, monthFilter])

  const analyticsKpis = useMemo(() => {
    let targetSales = 0
    let actualNet = 0
    let actualGross = 0
    let lastYearNet = 0
    let targetCustomers = 0
    let actualCustomers = 0
    let totalTargetDays = 0
    let totalActualDays = 0

    for (const r of filteredSummary) {
      targetSales += Number(r.TargetNetSales || 0)
      actualNet += Number(r.ActualNetSales || 0)
      actualGross += Number(r.ActualGrossSales || 0)
      lastYearNet += Number(r.LastYearNetSales || 0)
      targetCustomers += Number(r.TargetCustomerCount || 0)
      actualCustomers += Number(r.ActualCustomerCount || 0)
      totalTargetDays += Number(r.TotalOperatingDays || 0)
      totalActualDays += Number(r.ActualOperatingDays || 0)
    }

    const primaryActual = salesMetric === 'gross' ? actualGross : actualNet
    const variance = primaryActual - targetSales
    const achievementPct = targetSales > 0 ? (primaryActual / targetSales) * 100 : 0
    const yoyGrowthPct =
      lastYearNet > 0 ? ((actualNet - lastYearNet) / lastYearNet) * 100 : 0
    const actualAvgCheck = actualCustomers > 0 ? actualNet / actualCustomers : 0
    const targetAds = totalTargetDays > 0 ? targetSales / totalTargetDays : 0
    const actualAds = totalActualDays > 0 ? primaryActual / totalActualDays : 0

    return {
      targetSales,
      actualNet,
      actualGross,
      primaryActual,
      variance,
      achievementPct,
      lastYearNet,
      yoyGrowthPct,
      targetCustomers,
      actualCustomers,
      actualAvgCheck,
      targetAds,
      actualAds,
    }
  }, [filteredSummary, salesMetric])

  const consolidatedCategories = useMemo(() => {
    const map = new Map<
      string,
      {
        categoryCode: string
        categoryName: string
        qtyUom: string
        sortOrder: number
        unitPriceDivisor: number
        targetSales: number
        actualNetSales: number
        actualGrossSales: number
        targetQty: number
        actualQty: number
      }
    >()

    for (const r of filteredCategories) {
      const existing = map.get(r.CategoryCode)
      if (!existing) {
        map.set(r.CategoryCode, {
          categoryCode: r.CategoryCode,
          categoryName: r.CategoryName,
          qtyUom: r.QtyUOM,
          sortOrder: Number(r.CategorySortOrder || 1),
          unitPriceDivisor: Number(r.UnitPriceDivisor || 0),
          targetSales: Number(r.TargetCategorySales || 0),
          actualNetSales: Number(r.ActualCategoryNetSales || 0),
          actualGrossSales: Number(r.ActualCategoryGrossSales || 0),
          targetQty: Number(r.TargetCategoryQty || 0),
          actualQty: Number(r.ActualCategoryQty || 0),
        })
      } else {
        existing.targetSales += Number(r.TargetCategorySales || 0)
        existing.actualNetSales += Number(r.ActualCategoryNetSales || 0)
        existing.actualGrossSales += Number(r.ActualCategoryGrossSales || 0)
        existing.targetQty += Number(r.TargetCategoryQty || 0)
        existing.actualQty += Number(r.ActualCategoryQty || 0)
      }
    }

    return Array.from(map.values()).sort((a, b) => a.sortOrder - b.sortOrder)
  }, [filteredCategories])

  // MSR selected month data
  const msrMonthWorksheet = useMemo(() => {
    if (!worksheet) return null
    return (
      worksheet.months.find((m) => Number(m.targetMonth) === msrMonth) ??
      worksheet.months[0] ??
      null
    )
  }, [worksheet, msrMonth])

  const msrMonthDailyRows = useMemo(() => {
    const allRows = data?.msrDailyRows ?? []
    if (!msrMonthWorksheet) return []
    return allRows.filter((r) => Number(r.targetMonth) === msrMonthWorksheet.targetMonth)
  }, [data?.msrDailyRows, msrMonthWorksheet])

  const msrMonthTotals = useMemo(() => {
    const cats = msrMonthWorksheet?.categories ?? []
    const catTotals: Record<
      string,
      { targetSales: number; actualSales: number; targetQty: number; actualQty: number }
    > = {}
    for (const c of cats) {
      catTotals[c.categoryCode] = {
        targetSales: 0,
        actualSales: 0,
        targetQty: 0,
        actualQty: 0,
      }
    }

    let targetSales = 0
    let actualSales = 0
    let actualNetForApc = 0
    let targetCc = 0
    let actualCc = 0
    let daysWithSales = 0

    for (const d of msrMonthDailyRows) {
      const actDaySales = salesMetric === 'gross' ? d.actualGrossSales : d.actualNetSales
      targetSales += d.targetNetSales
      actualSales += actDaySales
      actualNetForApc += d.actualNetSales
      targetCc += d.targetCustomerCount
      actualCc += d.actualCustomerCount
      if (d.hasActualData) daysWithSales += 1

      for (const c of cats) {
        const cell = d.categories[c.categoryCode]
        if (!cell) continue
        const ct = catTotals[c.categoryCode]!
        ct.targetSales += cell.targetSales
        ct.actualSales +=
          salesMetric === 'gross' ? cell.actualGrossSales : cell.actualNetSales
        ct.targetQty += cell.targetQty
        ct.actualQty += cell.actualQty
      }
    }

    const variance = actualSales - targetSales
    const achievementPct = targetSales > 0 ? (actualSales / targetSales) * 100 : 0
    const actualApc = actualCc > 0 ? actualNetForApc / actualCc : 0
    const targetApc =
      targetCc > 0
        ? targetSales / targetCc
        : (msrMonthWorksheet?.avgPerCheckWeekday ?? 470)

    return {
      targetSales,
      actualSales,
      variance,
      achievementPct,
      targetCc,
      actualCc,
      targetApc,
      actualApc,
      daysWithSales,
      catTotals,
    }
  }, [msrMonthDailyRows, msrMonthWorksheet, salesMetric])

  // Tab 4: Sales Pivot Matrix computations
  const availableSalesTypes = useMemo(() => salesData?.salesTypes ?? [], [salesData])
  const selectedSalesTypeSet = useMemo(() => new Set(selectedSalesTypes), [selectedSalesTypes])

  const visibleSalesTypes = useMemo(() => {
    if (selectedSalesTypes.length > 0) {
      const matched = availableSalesTypes.filter((st) => selectedSalesTypeSet.has(st))
      if (matched.length > 0) return matched
    }
    return availableSalesTypes
  }, [availableSalesTypes, selectedSalesTypes, selectedSalesTypeSet])

  const { pivotedSalesRows, pivotColumnTotals, pivotGrandTotal } = useMemo(() => {
    const query = salesSearch.trim().toLowerCase()
    const itemMap = new Map<string, PivotedSalesItemRow>()
    const hasSalesTypeFilter = selectedSalesTypes.length > 0
    const rawRows = salesData?.rows ?? []

    for (const r of rawRows) {
      if (hasSalesTypeFilter && !selectedSalesTypeSet.has(r.salesType)) continue
      if (
        query &&
        !r.itemNumber.toLowerCase().includes(query) &&
        !r.itemName.toLowerCase().includes(query) &&
        !r.salesType.toLowerCase().includes(query)
      ) {
        continue
      }

      const key = `${r.itemNumber}||${r.itemName}`
      let entry = itemMap.get(key)
      if (!entry) {
        entry = {
          itemNumber: r.itemNumber,
          itemName: r.itemName,
          bySalesType: {},
          rowTotal: { qty: 0, grossAmount: 0, itemDiscount: 0, netSales: 0 },
        }
        itemMap.set(key, entry)
      }

      const stMetrics = entry.bySalesType[r.salesType] ?? {
        qty: 0,
        grossAmount: 0,
        itemDiscount: 0,
        netSales: 0,
      }
      stMetrics.qty += r.qty
      stMetrics.grossAmount += r.grossAmount
      stMetrics.itemDiscount += r.itemDiscount
      stMetrics.netSales += r.netSales
      entry.bySalesType[r.salesType] = stMetrics

      entry.rowTotal.qty += r.qty
      entry.rowTotal.grossAmount += r.grossAmount
      entry.rowTotal.itemDiscount += r.itemDiscount
      entry.rowTotal.netSales += r.netSales
    }

    let sortedItems = Array.from(itemMap.values()).sort((a, b) => {
      const numA = Number(a.itemNumber)
      const numB = Number(b.itemNumber)
      if (!Number.isNaN(numA) && !Number.isNaN(numB) && numA !== numB) {
        return numA - numB
      }
      return a.itemNumber.localeCompare(b.itemNumber)
    })

    if (hideZeroItems) {
      sortedItems = sortedItems.filter(
        (item) => !isZeroVal(item.rowTotal.qty) || !isZeroVal(item.rowTotal.netSales),
      )
    }

    const colTotals: Record<string, PivotMetrics> = {}
    for (const st of visibleSalesTypes) {
      colTotals[st] = { qty: 0, grossAmount: 0, itemDiscount: 0, netSales: 0 }
    }
    const grand: PivotMetrics = { qty: 0, grossAmount: 0, itemDiscount: 0, netSales: 0 }

    for (const item of sortedItems) {
      for (const st of visibleSalesTypes) {
        const m = item.bySalesType[st]
        if (m && colTotals[st]) {
          colTotals[st].qty += m.qty
          colTotals[st].grossAmount += m.grossAmount
          colTotals[st].itemDiscount += m.itemDiscount
          colTotals[st].netSales += m.netSales
        }
      }
      grand.qty += item.rowTotal.qty
      grand.grossAmount += item.rowTotal.grossAmount
      grand.itemDiscount += item.rowTotal.itemDiscount
      grand.netSales += item.rowTotal.netSales
    }

    return {
      pivotedSalesRows: sortedItems,
      pivotColumnTotals: colTotals,
      pivotGrandTotal: grand,
    }
  }, [
    salesData?.rows,
    visibleSalesTypes,
    selectedSalesTypes,
    selectedSalesTypeSet,
    salesSearch,
    hideZeroItems,
  ])

  const handleExport = async (format: 'excel' | 'pdf') => {
    if (activeTab === 'sales') {
      if (!salesData || pivotedSalesRows.length === 0) return
      setExporting(format)
      setSalesError('')
      try {
        const payload = {
          locationName: salesData.locationName,
          orgLocationRef: salesData.orgLocationRef,
          dateFrom: salesData.dateFrom,
          dateTo: salesData.dateTo,
          selectedSalesTypeFilter:
            selectedSalesTypes.length > 0 ? visibleSalesTypes.join(', ') : '',
          visibleSalesTypes,
          pivotedRows: pivotedSalesRows,
          columnTotals: pivotColumnTotals,
          grandTotal: pivotGrandTotal,
        }
        const res =
          format === 'excel'
            ? await window.api.salesTarget.exportSalesExcel(payload)
            : await window.api.salesTarget.exportSalesPdf(payload)
        if (!res.canceled && !res.success) setSalesError(res.message)
      } catch (e) {
        setSalesError(e instanceof Error ? e.message : 'Export failed.')
      } finally {
        setExporting(null)
      }
      return
    }

    if (!data || !worksheet) return
    setExporting(format)
    setError('')
    try {
      if (activeTab === 'msr' && msrMonthWorksheet) {
        const payload = {
          targetYear,
          targetQuarter,
          targetMonth: msrMonthWorksheet.targetMonth,
          monthName: msrMonthWorksheet.monthName,
          locationName: data.locationName,
          orgLocationRef: data.orgLocationRef,
          salesMetric,
          categoryMode: msrCategoryMode,
          monthWorksheet: msrMonthWorksheet,
          dailyRows: msrMonthDailyRows,
        }
        const res =
          format === 'excel'
            ? await window.api.salesTarget.exportMsrExcel(payload)
            : await window.api.salesTarget.exportMsrPdf(payload)
        if (!res.canceled && !res.success) setError(res.message)
      } else {
        const selectedMonthObj = getQuarterMonths(targetQuarter).find(
          (m) => m.month === monthFilter,
        )
        const payload = {
          targetYear,
          targetQuarter,
          locationName: data.locationName,
          orgLocationRef: data.orgLocationRef,
          monthLabel: selectedMonthObj?.name,
          salesMetric,
          summary: filteredSummary,
          weekdayWeekend: filteredWdWe,
          categories: filteredCategories,
        }
        const res =
          format === 'excel'
            ? await window.api.salesTarget.exportAnalyticsExcel(payload)
            : await window.api.salesTarget.exportAnalyticsPdf(payload)
        if (!res.canceled && !res.success) setError(res.message)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export failed.')
    } finally {
      setExporting(null)
    }
  }

  return (
    <div className="system-sales-workspace salestarget-workspace">
      {/* View Mode Tabs — Same tab design as Menu Item (.rof-view-tabs / .rof-view-tab) */}
      <div className="rof-view-tabs menu-item-view-tabs mb-3" role="tablist" aria-label="DSR Views">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'analytics'}
          className={`rof-view-tab ${activeTab === 'analytics' ? 'active' : ''}`}
          disabled={loading}
          onClick={() => setActiveTab('analytics')}
        >
          <BarChart3 size={17} />
          Target vs. Actual
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'msr'}
          className={`rof-view-tab ${activeTab === 'msr' ? 'active' : ''}`}
          disabled={loading}
          onClick={() => setActiveTab('msr')}
        >
          <CalendarDays size={17} />
          MSR
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'sales'}
          className={`rof-view-tab ${activeTab === 'sales' ? 'active' : ''}`}
          disabled={loading || salesLoading}
          onClick={() => setActiveTab('sales')}
        >
          <ShoppingBag size={17} />
          Sales
        </button>
      </div>

      {/* Fluid Flex Filter Bar (125% DPI Safe — No Rigid Grid Compression) */}
      <div className="salestarget-filter-bar mb-2">
        <div className="salestarget-filter-row">
          <div className="salestarget-filter-item is-store">
            <label className="salestarget-filter-label">
              <StoreIcon size={12} className="me-1" />
              Store Location
            </label>
            <div className="salestarget-store-pill" title={salesData?.locationName || data?.locationName}>
              {salesData?.locationName || data?.locationName
                ? `${salesData?.locationName || data?.locationName} (${
                    salesData?.orgLocationRef || data?.orgLocationRef || 'Store'
                  })`
                : 'Resolving local store...'}
            </div>
          </div>

          {activeTab !== 'sales' && (
            <div className="salestarget-filter-item is-year">
              <label htmlFor="st-year" className="salestarget-filter-label">
                Year
              </label>
              <select
                id="st-year"
                className="form-select form-select-sm"
                value={targetYear}
                disabled={loading}
                onChange={(e) => setTargetYear(Number(e.target.value))}
              >
                <option value={2025}>2025</option>
                <option value={2026}>2026</option>
                <option value={2027}>2027</option>
              </select>
            </div>
          )}

          {activeTab !== 'msr' && activeTab !== 'sales' && (
            <div className="salestarget-filter-item is-quarter">
              <label htmlFor="st-quarter" className="salestarget-filter-label">
                Quarter
              </label>
              <select
                id="st-quarter"
                className="form-select form-select-sm"
                value={targetQuarter}
                disabled={loading}
                onChange={(e) => handleQuarterChange(Number(e.target.value))}
              >
                <option value={1}>Q1 (Jan – Mar)</option>
                <option value={2}>Q2 (Apr – Jun)</option>
                <option value={3}>Q3 (Jul – Sep)</option>
                <option value={4}>Q4 (Oct – Dec)</option>
              </select>
            </div>
          )}

          {activeTab === 'analytics' && (
            <>
              <div className="salestarget-filter-item is-month">
                <label htmlFor="st-month" className="salestarget-filter-label">
                  Month Filter
                </label>
                <select
                  id="st-month"
                  className="form-select form-select-sm"
                  value={monthFilter}
                  disabled={loading}
                  onChange={(e) => setMonthFilter(Number(e.target.value))}
                >
                  <option value={0}>All 3 Months (Q{targetQuarter})</option>
                  {getQuarterMonths(targetQuarter).map((m) => (
                    <option key={m.month} value={m.month}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="salestarget-filter-item is-metric">
                <label className="salestarget-filter-label d-block">
                  Sales Metric Basis
                </label>
                <div className="btn-group btn-group-sm salestarget-seg-group">
                  <button
                    type="button"
                    className={`btn ${
                      salesMetric === 'net'
                        ? 'salestarget-seg-btn-active'
                        : 'salestarget-seg-btn'
                    }`}
                    onClick={() => setSalesMetric('net')}
                  >
                    Net Sales
                  </button>
                  <button
                    type="button"
                    className={`btn ${
                      salesMetric === 'gross'
                        ? 'salestarget-seg-btn-active'
                        : 'salestarget-seg-btn'
                    }`}
                    onClick={() => setSalesMetric('gross')}
                  >
                    Gross Sales
                  </button>
                </div>
              </div>
            </>
          )}

          {activeTab === 'msr' && (
            <>
              <div className="salestarget-filter-item is-month">
                <label htmlFor="st-msr-month" className="salestarget-filter-label">
                  Month Filter
                </label>
                <select
                  id="st-msr-month"
                  className="form-select form-select-sm"
                  value={msrMonth}
                  disabled={loading}
                  onChange={(e) => handleMsrMonthChange(Number(e.target.value))}
                >
                  {ALL_MONTHS.map((m) => (
                    <option key={m.month} value={m.month}>
                      {m.name} (Q{Math.ceil(m.month / 3)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="salestarget-filter-item is-metric">
                <label className="salestarget-filter-label d-block">
                  Sales Metric Basis
                </label>
                <div className="btn-group btn-group-sm salestarget-seg-group">
                  <button
                    type="button"
                    className={`btn ${
                      salesMetric === 'net'
                        ? 'salestarget-seg-btn-active'
                        : 'salestarget-seg-btn'
                    }`}
                    onClick={() => setSalesMetric('net')}
                  >
                    Net Sales
                  </button>
                  <button
                    type="button"
                    className={`btn ${
                      salesMetric === 'gross'
                        ? 'salestarget-seg-btn-active'
                        : 'salestarget-seg-btn'
                    }`}
                    onClick={() => setSalesMetric('gross')}
                  >
                    Gross Sales
                  </button>
                </div>
              </div>
            </>
          )}

          {activeTab === 'sales' && (
            <>
              <div className="salestarget-filter-item is-date">
                <label htmlFor="st-sales-from" className="salestarget-filter-label">
                  Date From
                </label>
                <input
                  id="st-sales-from"
                  type="date"
                  className="form-control form-control-sm"
                  value={salesDateFrom}
                  max={todayIso()}
                  disabled={salesLoading}
                  onChange={(e) => setSalesDateFrom(e.target.value)}
                />
              </div>

              <div className="salestarget-filter-item is-date">
                <label htmlFor="st-sales-to" className="salestarget-filter-label">
                  Date To
                </label>
                <input
                  id="st-sales-to"
                  type="date"
                  className="form-control form-control-sm"
                  value={salesDateTo}
                  min={salesDateFrom}
                  max={todayIso()}
                  disabled={salesLoading}
                  onChange={(e) => setSalesDateTo(e.target.value)}
                />
              </div>
            </>
          )}

          <div className="salestarget-filter-actions">
            <button
              type="button"
              className="btn btn-primary salestarget-action-btn"
              disabled={activeTab === 'sales' ? salesLoading : loading}
              onClick={() =>
                activeTab === 'sales'
                  ? void loadSalesData(salesDateFrom, salesDateTo)
                  : void loadData(targetYear, targetQuarter)
              }
            >
              <RefreshCw
                size={13}
                className={(activeTab === 'sales' ? salesLoading : loading) ? 'spin' : ''}
              />
              <span>
                {activeTab === 'sales'
                  ? salesLoading
                    ? 'Loading...'
                    : 'Generate'
                  : loading
                    ? 'Loading...'
                    : 'Refresh'}
              </span>
            </button>

            <button
              type="button"
              className="btn btn-outline-success salestarget-action-btn"
              disabled={
                activeTab === 'sales'
                  ? !salesData || salesLoading || pivotedSalesRows.length === 0 || exporting !== null
                  : !data || loading || exporting !== null
              }
              onClick={() => void handleExport('excel')}
            >
              {exporting === 'excel' ? (
                <LoaderCircle size={14} className="spin" />
              ) : (
                <FileSpreadsheet size={14} />
              )}
              <span>Excel</span>
            </button>

            <button
              type="button"
              className="btn btn-outline-danger salestarget-action-btn"
              disabled={
                activeTab === 'sales'
                  ? !salesData || salesLoading || pivotedSalesRows.length === 0 || exporting !== null
                  : !data || loading || exporting !== null
              }
              onClick={() => void handleExport('pdf')}
            >
              {exporting === 'pdf' ? (
                <LoaderCircle size={14} className="spin" />
              ) : (
                <FileText size={14} />
              )}
              <span>PDF</span>
            </button>
          </div>
        </div>
      </div>

      {activeTab !== 'sales' && error && (
        <div className="alert alert-danger py-2 mb-2 small">{error}</div>
      )}
      {activeTab !== 'sales' && data?.warning && (
        <div className="alert alert-warning d-flex align-items-center gap-2 py-2 mb-2">
          <AlertTriangle size={15} className="flex-shrink-0" />
          <span className="small">{data.warning}</span>
        </div>
      )}
      {activeTab === 'sales' && salesError && (
        <div className="alert alert-danger py-2 mb-2 small">{salesError}</div>
      )}
      {activeTab === 'sales' && salesData?.warning && (
        <div className="alert alert-warning d-flex align-items-center gap-2 py-2 mb-2">
          <AlertTriangle size={15} className="flex-shrink-0" />
          <span className="small">{salesData.warning}</span>
        </div>
      )}

      {/* TAB 1: TARGET VS. ACTUAL ANALYTICS */}
      {activeTab === 'analytics' && data && (
        <>
          {/* 4 Summary KPI Cards — Auto-Scaling CSS Grid */}
          <div className="salestarget-kpi-grid mb-2">
            <div className="salestarget-kpi-card">
              <div className="d-flex justify-content-between align-items-center gap-2">
                <span className="salestarget-kpi-label mb-0">
                  Actual {salesMetric === 'gross' ? 'Gross' : 'Net'} Sales vs. Target
                </span>
                <span
                  className={`badge flex-shrink-0 ${
                    analyticsKpis.achievementPct >= 100
                      ? 'text-bg-success'
                      : analyticsKpis.achievementPct >= 85
                        ? 'text-bg-warning'
                        : 'text-bg-danger'
                  }`}
                >
                  {analyticsKpis.achievementPct.toFixed(1)}% Achieved
                </span>
              </div>
              <div className="salestarget-kpi-value text-primary">
                ₱{money(analyticsKpis.primaryActual)}
              </div>
              <div className="salestarget-kpi-subtext">
                Target: <strong>₱{money(analyticsKpis.targetSales)}</strong> (Var:{' '}
                <span
                  className={
                    analyticsKpis.variance >= 0
                      ? 'text-success fw-semibold'
                      : 'text-danger fw-semibold'
                  }
                >
                  {analyticsKpis.variance >= 0 ? '+' : ''}₱{money(analyticsKpis.variance)}
                </span>
                )
              </div>
            </div>

            <div className="salestarget-kpi-card">
              <div className="d-flex justify-content-between align-items-center gap-2">
                <span className="salestarget-kpi-label mb-0">
                  YoY Trend ({targetYear} vs. {targetYear - 1})
                </span>
                <TrendingUp size={15} className="text-primary flex-shrink-0" />
              </div>
              <div
                className={`salestarget-kpi-value ${
                  analyticsKpis.yoyGrowthPct >= 0 ? 'text-success' : 'text-danger'
                }`}
              >
                {analyticsKpis.yoyGrowthPct >= 0 ? '+' : ''}
                {analyticsKpis.yoyGrowthPct.toFixed(2)}%
              </div>
              <div className="salestarget-kpi-subtext">
                Last Year Net Sales: <strong>₱{money(analyticsKpis.lastYearNet)}</strong>
              </div>
            </div>

            <div className="salestarget-kpi-card">
              <div className="salestarget-kpi-label">
                Average Daily Sales (Actual vs. Target ADS)
              </div>
              <div className="salestarget-kpi-value">₱{money(analyticsKpis.actualAds)}</div>
              <div className="salestarget-kpi-subtext">
                Target ADS: <strong>₱{money(analyticsKpis.targetAds)}</strong> / day
              </div>
            </div>

            <div className="salestarget-kpi-card">
              <div className="d-flex justify-content-between align-items-center gap-2">
                <span className="salestarget-kpi-label mb-0">
                  Actual Avg Check &amp; Guest Count
                </span>
                <Users size={15} className="text-secondary flex-shrink-0" />
              </div>
              <div className="salestarget-kpi-value">
                ₱{money(analyticsKpis.actualAvgCheck)}
              </div>
              <div className="salestarget-kpi-subtext">
                Actual Checks: <strong>{qty(analyticsKpis.actualCustomers, 0)}</strong> (Target:{' '}
                {qty(analyticsKpis.targetCustomers, 0)})
              </div>
            </div>
          </div>

          {/* Table 1: Category Target vs. Actual Performance */}
          <div className="salestarget-panel-card mb-2">
            <div className="salestarget-panel-header">
              <h5 className="h6 fw-bold mb-0">
                Category Target vs. Actual Performance (Sales ₱ &amp; Quantity PCS/BOXES)
              </h5>
              <small className="text-secondary" style={{ fontSize: '0.74rem' }}>
                Compares planned category targets against hybrid POS item sales (HQDB daily summaries + LocalDB unposted dates).
              </small>
            </div>
            <div className="table-responsive">
              <table className="table table-hover table-sm align-middle salestarget-table">
                <thead className="table-light">
                  <tr>
                    <th className="ps-3">Category</th>
                    <th className="text-center">UOM</th>
                    <th className="text-end">Price Divisor</th>
                    <th className="text-end">Target Sales (₱)</th>
                    <th className="text-end">
                      Actual {salesMetric === 'gross' ? 'Gross' : 'Net'} Sales (₱)
                    </th>
                    <th className="text-end">Sales Variance (₱)</th>
                    <th className="text-center">Sales Achv %</th>
                    <th className="text-end">Target Qty</th>
                    <th className="text-end">Actual Qty</th>
                    <th className="text-end">Qty Variance</th>
                    <th className="text-center pe-3">Qty Achv %</th>
                  </tr>
                </thead>
                <tbody>
                  {consolidatedCategories.map((cat) => {
                    const actualSalesVal =
                      salesMetric === 'gross' ? cat.actualGrossSales : cat.actualNetSales
                    const salesVar = actualSalesVal - cat.targetSales
                    const salesAchv =
                      cat.targetSales > 0 ? (actualSalesVal / cat.targetSales) * 100 : 0
                    const qtyVar = cat.actualQty - cat.targetQty
                    const qtyAchv = cat.targetQty > 0 ? (cat.actualQty / cat.targetQty) * 100 : 0

                    return (
                      <tr key={cat.categoryCode}>
                        <td className="ps-3 fw-bold">{cat.categoryName}</td>
                        <td className="text-center">
                          <span className="badge text-bg-light border text-secondary">
                            {cat.qtyUom}
                          </span>
                        </td>
                        <td className="text-end">₱{money(cat.unitPriceDivisor)}</td>
                        <td className="text-end fw-semibold">₱{money(cat.targetSales)}</td>
                        <td className="text-end fw-bold text-primary">
                          ₱{money(actualSalesVal)}
                        </td>
                        <td
                          className={`text-end fw-semibold ${
                            salesVar >= 0 ? 'text-success' : 'text-danger'
                          }`}
                        >
                          {salesVar >= 0 ? '+' : ''}₱{money(salesVar)}
                        </td>
                        <td className="text-center" style={{ minWidth: 110 }}>
                          <div className="d-flex align-items-center gap-2 justify-content-center">
                            <div className="progress flex-grow-1" style={{ height: 5 }}>
                              <div
                                className={`progress-bar ${
                                  salesAchv >= 100
                                    ? 'bg-success'
                                    : salesAchv >= 80
                                      ? 'bg-warning'
                                      : 'bg-danger'
                                }`}
                                style={{ width: `${Math.min(100, salesAchv)}%` }}
                              />
                            </div>
                            <span className="small fw-semibold">{salesAchv.toFixed(1)}%</span>
                          </div>
                        </td>
                        <td className="text-end fw-semibold">{qty(cat.targetQty, 0)}</td>
                        <td className="text-end fw-bold">{qty(cat.actualQty, 0)}</td>
                        <td
                          className={`text-end fw-semibold ${
                            qtyVar >= 0 ? 'text-success' : 'text-danger'
                          }`}
                        >
                          {qtyVar >= 0 ? '+' : ''}
                          {qty(qtyVar, 0)}
                        </td>
                        <td className="text-center pe-3">
                          <span
                            className={`badge ${
                              qtyAchv >= 100
                                ? 'text-bg-success'
                                : qtyAchv >= 80
                                  ? 'text-bg-warning'
                                  : 'text-bg-secondary'
                            }`}
                          >
                            {qtyAchv.toFixed(1)}%
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Table 2: Store & Monthly Target vs. Actual Summary */}
          <div className="salestarget-panel-card mb-2">
            <div className="salestarget-panel-header">
              <h5 className="h6 fw-bold mb-0">
                Monthly Target vs. Actual Summary (with YoY Growth &amp; Required Run-Rate)
              </h5>
            </div>
            <div className="table-responsive">
              <table className="table table-hover table-sm align-middle salestarget-table">
                <thead className="table-light">
                  <tr>
                    <th className="ps-3">Store</th>
                    <th>Month</th>
                    <th className="text-center">Days (Act/Tgt)</th>
                    <th className="text-end">Target Sales (₱)</th>
                    <th className="text-end">Actual Net Sales (₱)</th>
                    <th className="text-end">Actual Gross (₱)</th>
                    <th className="text-end">Variance (₱)</th>
                    <th className="text-center">Achv %</th>
                    <th className="text-end">Target ADS</th>
                    <th className="text-end">Actual ADS</th>
                    <th className="text-end">Req. Run Rate</th>
                    <th className="text-end">Last Year Net</th>
                    <th className="text-center">YoY %</th>
                    <th className="text-end pe-3">Actual Avg Check</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSummary.map((r) => {
                    const primaryAct =
                      salesMetric === 'gross' ? r.ActualGrossSales : r.ActualNetSales
                    const variance = primaryAct - r.TargetNetSales
                    const achvPct =
                      r.TargetNetSales > 0 ? (primaryAct / r.TargetNetSales) * 100 : 0
                    return (
                      <tr key={`${r.LocationName}-${r.TargetMonth}`}>
                        <td className="ps-3 fw-semibold">{r.LocationName}</td>
                        <td>{r.MonthName}</td>
                        <td className="text-center">
                          {r.ActualOperatingDays} / {r.TotalOperatingDays}
                        </td>
                        <td className="text-end fw-semibold">₱{money(r.TargetNetSales)}</td>
                        <td className="text-end fw-bold text-primary">
                          ₱{money(r.ActualNetSales)}
                        </td>
                        <td className="text-end text-secondary">
                          ₱{money(r.ActualGrossSales)}
                        </td>
                        <td
                          className={`text-end fw-semibold ${
                            variance >= 0 ? 'text-success' : 'text-danger'
                          }`}
                        >
                          {variance >= 0 ? '+' : ''}₱{money(variance)}
                        </td>
                        <td className="text-center">
                          <span
                            className={`badge ${
                              achvPct >= 100
                                ? 'text-bg-success'
                                : achvPct >= 85
                                  ? 'text-bg-warning'
                                  : 'text-bg-secondary'
                            }`}
                          >
                            {achvPct.toFixed(1)}%
                          </span>
                        </td>
                        <td className="text-end">₱{money(r.TargetADS)}</td>
                        <td className="text-end">₱{money(r.ActualADS)}</td>
                        <td className="text-end text-warning-emphasis fw-medium">
                          ₱{money(r.RequiredDailyRunRate)}
                        </td>
                        <td className="text-end text-secondary">
                          ₱{money(r.LastYearNetSales)}
                        </td>
                        <td
                          className={`text-center fw-semibold ${
                            r.YoYGrowthPct >= 0 ? 'text-success' : 'text-danger'
                          }`}
                        >
                          {r.LastYearNetSales > 0
                            ? `${r.YoYGrowthPct >= 0 ? '+' : ''}${r.YoYGrowthPct.toFixed(1)}%`
                            : '—'}
                        </td>
                        <td className="text-end pe-3">₱{money(r.ActualAvgCheck)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Table 3: Weekday vs. Weekend/HD Breakdown */}
          <div className="salestarget-panel-card mb-3">
            <div className="salestarget-panel-header">
              <h5 className="h6 fw-bold mb-0">
                Weekday vs. Weekend/Holiday (WEEKENDS/HD) Target vs. Actual Breakdown
              </h5>
            </div>
            <div className="table-responsive">
              <table className="table table-hover table-sm align-middle salestarget-table">
                <thead className="table-light">
                  <tr>
                    <th className="ps-3">Store</th>
                    <th>Month</th>
                    <th className="text-center">WD Days (Act/Tgt)</th>
                    <th className="text-center">WE/HD Days (Act/Tgt)</th>
                    <th className="text-end">Target Daily (WD)</th>
                    <th className="text-end">Actual Daily (WD)</th>
                    <th className="text-end">Target Daily (WE/HD)</th>
                    <th className="text-end">Actual Daily (WE/HD)</th>
                    <th className="text-center">Planned Split (WD / WE)</th>
                    <th className="text-center pe-3">Actual Split (WD / WE)</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredWdWe.map((r) => (
                    <tr key={`wdwe-${r.LocationName}-${r.TargetMonth}`}>
                      <td className="ps-3 fw-semibold">{r.LocationName}</td>
                      <td>{r.MonthName}</td>
                      <td className="text-center">
                        {r.ActualWeekdayDays} / {r.TargetWeekdayDays}
                      </td>
                      <td className="text-center">
                        {r.ActualWeekendHdDays} / {r.TargetWeekendHdDays}
                      </td>
                      <td className="text-end">₱{money(r.TargetDailySalesWeekday)}</td>
                      <td className="text-end fw-semibold text-primary">
                        ₱{money(r.ActualDailySalesWeekday)}
                      </td>
                      <td className="text-end">₱{money(r.TargetDailySalesWeekendHd)}</td>
                      <td className="text-end fw-semibold text-primary">
                        ₱{money(r.ActualDailySalesWeekendHd)}
                      </td>
                      <td className="text-center text-secondary">
                        {pct(r.TargetWeekdaySalesPct, 1)} / {pct(r.TargetWeekendHdSalesPct, 1)}
                      </td>
                      <td className="text-center pe-3 fw-medium">
                        {pct(r.ActualWeekdaySalesPct, 1)} / {pct(r.ActualWeekendHdSalesPct, 1)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* TAB 2: MSR (MONTHLY SALES REPORT — ITEMIZED DAILY CATEGORY & APC BREAKDOWN) */}
      {activeTab === 'msr' && msrMonthWorksheet && (
        <>
          {/* 4 Month KPI Cards */}
          <div className="salestarget-kpi-grid mb-2">
            <div className="salestarget-kpi-card">
              <div className="d-flex justify-content-between align-items-center gap-2">
                <span className="salestarget-kpi-label mb-0">
                  {msrMonthWorksheet.monthName} Actual vs. Target Sales
                </span>
                <span
                  className={`badge flex-shrink-0 ${
                    msrMonthTotals.achievementPct >= 100
                      ? 'text-bg-success'
                      : msrMonthTotals.achievementPct >= 85
                        ? 'text-bg-warning'
                        : 'text-bg-danger'
                  }`}
                >
                  {msrMonthTotals.achievementPct.toFixed(1)}%
                </span>
              </div>
              <div className="salestarget-kpi-value text-primary">
                ₱{money(msrMonthTotals.actualSales)}
              </div>
              <div className="salestarget-kpi-subtext">
                Target: <strong>₱{money(msrMonthTotals.targetSales)}</strong> (Var:{' '}
                <span
                  className={
                    msrMonthTotals.variance >= 0
                      ? 'text-success fw-semibold'
                      : 'text-danger fw-semibold'
                  }
                >
                  {msrMonthTotals.variance >= 0 ? '+' : ''}₱{money(msrMonthTotals.variance)}
                </span>
                )
              </div>
            </div>

            <div className="salestarget-kpi-card">
              <div className="salestarget-kpi-label">
                Daily Target (Weekday vs. Weekend / HD)
              </div>
              <div className="d-flex align-items-baseline justify-content-between gap-2 my-1">
                <div>
                  <span className="badge text-bg-light border text-secondary me-1">WD</span>
                  <strong className="text-dark">
                    ₱{money(msrMonthWorksheet.dailyTargetSalesWeekday)}
                  </strong>
                </div>
                <div>
                  <span className="badge text-bg-warning bg-opacity-25 text-dark border border-warning me-1">
                    WE/HD
                  </span>
                  <strong className="text-dark">
                    ₱{money(msrMonthWorksheet.dailyTargetSalesWeekendHd)}
                  </strong>
                </div>
              </div>
              <div className="salestarget-kpi-subtext">
                Calendar: <strong>{msrMonthWorksheet.weekdayDays} WD</strong> /{' '}
                <strong>{msrMonthWorksheet.weekendHdDays} WE/HD</strong> ({msrMonthDailyRows.length}{' '}
                days)
              </div>
            </div>

            <div className="salestarget-kpi-card">
              <div className="d-flex justify-content-between align-items-center gap-2">
                <span className="salestarget-kpi-label mb-0">
                  Actual Customer Count ({msrMonthWorksheet.monthName})
                </span>
                <Users size={15} className="text-primary flex-shrink-0" />
              </div>
              <div className="salestarget-kpi-value">
                {qty(msrMonthTotals.actualCc, 0)} checks
              </div>
              <div className="salestarget-kpi-subtext">
                Target CC: <strong>{qty(msrMonthTotals.targetCc, 0)}</strong> (WD:{' '}
                {qty(msrMonthWorksheet.dailyCustomerCountWeekday, 0)}/d · WE:{' '}
                {qty(msrMonthWorksheet.dailyCustomerCountWeekendHd, 0)}/d)
              </div>
            </div>

            <div className="salestarget-kpi-card">
              <div className="salestarget-kpi-label">
                Actual APC (Average Per Check)
              </div>
              <div className="salestarget-kpi-value">
                ₱{money(msrMonthTotals.actualApc)}
              </div>
              <div className="salestarget-kpi-subtext">
                Target APC: <strong>₱{money(msrMonthTotals.targetApc)}</strong> · Active POS Days:{' '}
                <strong>
                  {msrMonthTotals.daysWithSales} / {msrMonthDailyRows.length}
                </strong>
              </div>
            </div>
          </div>

          {/* Top Reference Banner: Daily Targets (Weekday WD vs. Weekend / Holiday WE/HD) per Category */}
          <div className="salestarget-panel-card mb-2">
            <div className="salestarget-panel-header d-flex flex-wrap align-items-center justify-content-between gap-2">
              <div>
                <h5 className="h6 fw-bold mb-0">
                  {msrMonthWorksheet.monthName} {targetYear} — Daily Target Benchmark (Weekday vs. Weekend / Holiday)
                </h5>
                <small className="text-secondary" style={{ fontSize: '0.73rem' }}>
                  Reference daily targets for Store Sales, Customer Count (CC), APC, and each Category ({msrCategoryMode === 'sales' ? 'Sales ₱' : 'Quantity PCS / BOXES'}).
                  {msrMonthWorksheet.holidayRemarks
                    ? ` Holidays in ${msrMonthWorksheet.monthName}: ${msrMonthWorksheet.holidayRemarks}`
                    : ''}
                </small>
              </div>
              <span className="badge text-bg-light border text-secondary">
                {msrMonthWorksheet.weekdayDays} Weekdays ({pct(msrMonthWorksheet.weekdaySalesPct, 1)}) ·{' '}
                {msrMonthWorksheet.weekendHdDays} Weekends/HD ({pct(msrMonthWorksheet.weekendHdSalesPct, 1)})
              </span>
            </div>

            <div className="table-responsive">
              <table className="table table-bordered table-sm align-middle mb-0 salestarget-table">
                <thead className="table-light text-center">
                  <tr>
                    <th className="text-start ps-3">Day Type Benchmark</th>
                    <th>Days</th>
                    <th>Sales Split</th>
                    <th className="text-end">Daily Target Sales (₱)</th>
                    <th className="text-end">Daily Target CC</th>
                    <th className="text-end">Target APC (₱)</th>
                    {msrMonthWorksheet.categories.map((c) => (
                      <th key={`refhdr-${c.categoryCode}`} className="text-end">
                        <div>{c.categoryName}</div>
                        <small className="text-secondary fw-normal">
                          {msrCategoryMode === 'sales'
                            ? `₱ (${pct(c.weekdayMixPct, 0)})`
                            : `${c.qtyUom}/Day (₱${c.unitPriceDivisor})`}
                        </small>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="ps-3 fw-bold">
                      <span className="badge text-bg-light border text-secondary me-2">WD</span>
                      WEEKDAY DAILY TARGET
                    </td>
                    <td className="text-center fw-semibold">{msrMonthWorksheet.weekdayDays}d</td>
                    <td className="text-center">{pct(msrMonthWorksheet.weekdaySalesPct, 1)}</td>
                    <td className="text-end fw-bold text-primary">
                      ₱{money(msrMonthWorksheet.dailyTargetSalesWeekday)}
                    </td>
                    <td className="text-end fw-semibold">
                      {qty(msrMonthWorksheet.dailyCustomerCountWeekday, 1)}
                    </td>
                    <td className="text-end">₱{money(msrMonthWorksheet.avgPerCheckWeekday)}</td>
                    {msrMonthWorksheet.categories.map((c) => (
                      <td key={`refwd-${c.categoryCode}`} className="text-end fw-semibold">
                        {msrCategoryMode === 'sales'
                          ? `₱${money(c.dailySalesWeekday)}`
                          : `${qty(c.dailyQtyWeekday, 1)} ${c.qtyUom}`}
                      </td>
                    ))}
                  </tr>
                  <tr className="bg-warning bg-opacity-10">
                    <td className="ps-3 fw-bold">
                      <span className="badge text-bg-warning text-dark me-2">WE/HD</span>
                      WEEKEND / HOLIDAY DAILY TARGET
                    </td>
                    <td className="text-center fw-semibold">{msrMonthWorksheet.weekendHdDays}d</td>
                    <td className="text-center">{pct(msrMonthWorksheet.weekendHdSalesPct, 1)}</td>
                    <td className="text-end fw-bold text-primary">
                      ₱{money(msrMonthWorksheet.dailyTargetSalesWeekendHd)}
                    </td>
                    <td className="text-end fw-semibold">
                      {qty(msrMonthWorksheet.dailyCustomerCountWeekendHd, 1)}
                    </td>
                    <td className="text-end">₱{money(msrMonthWorksheet.avgPerCheckWeekendHd)}</td>
                    {msrMonthWorksheet.categories.map((c) => (
                      <td key={`refwe-${c.categoryCode}`} className="text-end fw-semibold">
                        {msrCategoryMode === 'sales'
                          ? `₱${money(c.dailySalesWeekendHd)}`
                          : `${qty(c.dailyQtyWeekendHd, 1)} ${c.qtyUom}`}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Main MSR Per-Day & Per-Category Breakdown Matrix */}
          <div className="salestarget-panel-card mb-3">
            <div className="salestarget-panel-header d-flex flex-wrap align-items-center justify-content-between gap-2">
              <div>
                <h5 className="h6 fw-bold mb-0">
                  MSR Daily Itemized Breakdown — {msrMonthWorksheet.monthName} {targetYear} (Day 1 – Day{' '}
                  {msrMonthDailyRows.length})
                </h5>
                <small className="text-secondary" style={{ fontSize: '0.73rem' }}>
                  Daily Store Target vs. Actual ({salesMetric === 'gross' ? 'Gross' : 'Net'} Sales), Actual Customer Count &amp; APC, and itemized Category{' '}
                  {msrCategoryMode === 'sales' ? 'Sales (₱)' : 'Quantity (PCS / BOXES)'}.
                </small>
              </div>
              <div className="d-flex align-items-center gap-2 flex-shrink-0">
                <span className="salestarget-filter-label mb-0">Category Display</span>
                <div className="btn-group btn-group-sm salestarget-seg-group">
                  <button
                    type="button"
                    className={`btn ${
                      msrCategoryMode === 'qty'
                        ? 'salestarget-seg-btn-active'
                        : 'salestarget-seg-btn'
                    }`}
                    onClick={() => setMsrCategoryMode('qty')}
                  >
                    Qty (PCS / BOXES)
                  </button>
                  <button
                    type="button"
                    className={`btn ${
                      msrCategoryMode === 'sales'
                        ? 'salestarget-seg-btn-active'
                        : 'salestarget-seg-btn'
                    }`}
                    onClick={() => setMsrCategoryMode('sales')}
                  >
                    Sales (₱)
                  </button>
                </div>
              </div>
            </div>

            <div className="salestarget-msr-scroll-container">
              <table className="table table-bordered table-hover table-sm align-middle mb-0 salestarget-msr-table">
                <thead>
                  <tr className="msr-header-tier1">
                    <th rowSpan={2} className="msr-sticky-col msr-sticky-col-1 text-start ps-2">
                      Date
                    </th>
                    <th rowSpan={2} className="msr-sticky-col msr-sticky-col-2 text-center">
                      Day
                    </th>
                    <th rowSpan={2} className="msr-sticky-col msr-sticky-col-3 text-center">
                      Type
                    </th>
                    <th colSpan={3} className="text-center msr-group-header-store">
                      Store Daily Sales (₱)
                    </th>
                    <th colSpan={3} className="text-center msr-group-header-cc">
                      Customer Count &amp; APC
                    </th>
                    {msrMonthWorksheet.categories.map((c) => (
                      <th
                        key={`msrhdr1-${c.categoryCode}`}
                        colSpan={3}
                        className="text-center msr-group-header-cat"
                      >
                        {c.categoryName} ({msrCategoryMode === 'sales' ? '₱' : c.qtyUom})
                      </th>
                    ))}
                  </tr>
                  <tr className="msr-header-tier2">
                    <th className="text-end msr-group-start">Target</th>
                    <th className="text-end">Actual</th>
                    <th className="text-center">Achv %</th>
                    <th className="text-end msr-group-start">Tgt CC</th>
                    <th className="text-end">Act CC</th>
                    <th className="text-end">Act APC</th>
                    {msrMonthWorksheet.categories.map((c) => (
                      <Fragment key={`msrhdr2-${c.categoryCode}`}>
                        <th className="text-end msr-group-start">Tgt</th>
                        <th className="text-end">Act</th>
                        <th className="text-center">%</th>
                      </Fragment>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {msrMonthDailyRows.map((d) => {
                    const actDaySales =
                      salesMetric === 'gross' ? d.actualGrossSales : d.actualNetSales
                    const daySalesAchv =
                      d.targetNetSales > 0 ? (actDaySales / d.targetNetSales) * 100 : 0
                    const shortDateLabel = `${msrMonthWorksheet.monthName.slice(0, 3)} ${String(
                      d.dayOfMonth,
                    ).padStart(2, '0')}`

                    return (
                      <tr
                        key={d.businessDate}
                        className={d.isWeekendOrHd ? 'msr-row-weekend' : ''}
                      >
                        <td className="msr-sticky-col msr-sticky-col-1 fw-semibold ps-2">
                          {shortDateLabel}
                        </td>
                        <td className="msr-sticky-col msr-sticky-col-2 text-center text-secondary">
                          {d.dayNameShort}
                        </td>
                        <td
                          className="msr-sticky-col msr-sticky-col-3 text-center"
                          title={d.holidayName ? `Holiday: ${d.holidayName}` : undefined}
                        >
                          <span
                            className={`badge ${
                              d.isWeekendOrHd
                                ? 'text-bg-warning text-dark'
                                : 'text-bg-light border text-secondary'
                            }`}
                            style={{ fontSize: '0.67rem' }}
                          >
                            {d.dayTypeLabel}
                          </span>
                        </td>

                        {/* Store Daily Sales */}
                        <td className="text-end msr-group-start text-secondary">
                          ₱{money(d.targetNetSales)}
                        </td>
                        <td
                          className={`text-end fw-bold ${
                            actDaySales > 0 ? 'text-primary' : 'text-muted'
                          }`}
                        >
                          ₱{money(actDaySales)}
                        </td>
                        <td className="text-center">
                          {actDaySales > 0 ? (
                            <span
                              className={`badge ${
                                daySalesAchv >= 100
                                  ? 'text-bg-success'
                                  : daySalesAchv >= 85
                                    ? 'text-bg-warning'
                                    : 'text-bg-secondary'
                              }`}
                              style={{ fontSize: '0.67rem' }}
                            >
                              {daySalesAchv.toFixed(0)}%
                            </span>
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>

                        {/* Customer Count & APC */}
                        <td className="text-end msr-group-start text-secondary">
                          {qty(d.targetCustomerCount, 0)}
                        </td>
                        <td className="text-end fw-bold">
                          {d.actualCustomerCount > 0 ? qty(d.actualCustomerCount, 0) : '0'}
                        </td>
                        <td className="text-end fw-semibold">
                          {d.actualApc > 0 ? `₱${money(d.actualApc)}` : '—'}
                        </td>

                        {/* Itemized Categories */}
                        {msrMonthWorksheet.categories.map((c) => {
                          const cell = d.categories[c.categoryCode]
                          const tgtVal =
                            msrCategoryMode === 'sales'
                              ? (cell?.targetSales ?? 0)
                              : (cell?.targetQty ?? 0)
                          const actVal =
                            msrCategoryMode === 'sales'
                              ? salesMetric === 'gross'
                                ? (cell?.actualGrossSales ?? 0)
                                : (cell?.actualNetSales ?? 0)
                              : (cell?.actualQty ?? 0)
                          const achvVal = tgtVal > 0 ? (actVal / tgtVal) * 100 : 0

                          return (
                            <Fragment key={`msrcell-${d.businessDate}-${c.categoryCode}`}>
                              <td className="text-end msr-group-start text-secondary">
                                {msrCategoryMode === 'sales'
                                  ? money(tgtVal)
                                  : qty(tgtVal, 1)}
                              </td>
                              <td
                                className={`text-end fw-bold ${
                                  actVal > 0 ? 'text-dark' : 'text-muted'
                                }`}
                              >
                                {msrCategoryMode === 'sales'
                                  ? money(actVal)
                                  : qty(actVal, 1)}
                              </td>
                              <td className="text-center">
                                {actVal > 0 && tgtVal > 0 ? (
                                  <span
                                    className={`small fw-semibold ${
                                      achvVal >= 100
                                        ? 'text-success'
                                        : achvVal >= 80
                                          ? 'text-warning-emphasis'
                                          : 'text-danger'
                                    }`}
                                  >
                                    {achvVal.toFixed(0)}%
                                  </span>
                                ) : (
                                  <span className="text-muted">—</span>
                                )}
                              </td>
                            </Fragment>
                          )
                        })}
                      </tr>
                    )
                  })}
                </tbody>
                <tfoot>
                  <tr className="msr-total-footer">
                    <td className="msr-sticky-col msr-sticky-col-1 fw-bold ps-2">
                      TOTAL
                    </td>
                    <td className="msr-sticky-col msr-sticky-col-2 text-center fw-bold">
                      {msrMonthDailyRows.length}d
                    </td>
                    <td className="msr-sticky-col msr-sticky-col-3 text-center fw-bold">
                      MTD
                    </td>
                    <td className="text-end msr-group-start fw-bold">
                      ₱{money(msrMonthTotals.targetSales)}
                    </td>
                    <td className="text-end fw-bold text-primary">
                      ₱{money(msrMonthTotals.actualSales)}
                    </td>
                    <td className="text-center fw-bold">
                      {msrMonthTotals.achievementPct.toFixed(1)}%
                    </td>
                    <td className="text-end msr-group-start fw-bold">
                      {qty(msrMonthTotals.targetCc, 0)}
                    </td>
                    <td className="text-end fw-bold">
                      {qty(msrMonthTotals.actualCc, 0)}
                    </td>
                    <td className="text-end fw-bold">
                      ₱{money(msrMonthTotals.actualApc)}
                    </td>
                    {msrMonthWorksheet.categories.map((c) => {
                      const ct = msrMonthTotals.catTotals[c.categoryCode]
                      const tgtTot =
                        msrCategoryMode === 'sales'
                          ? (ct?.targetSales ?? 0)
                          : (ct?.targetQty ?? 0)
                      const actTot =
                        msrCategoryMode === 'sales'
                          ? (ct?.actualSales ?? 0)
                          : (ct?.actualQty ?? 0)
                      const achvTot = tgtTot > 0 ? (actTot / tgtTot) * 100 : 0

                      return (
                        <Fragment key={`msrtot-${c.categoryCode}`}>
                          <td className="text-end msr-group-start fw-bold">
                            {msrCategoryMode === 'sales'
                              ? money(tgtTot)
                              : qty(tgtTot, 0)}
                          </td>
                          <td className="text-end fw-bold text-primary">
                            {msrCategoryMode === 'sales'
                              ? money(actTot)
                              : qty(actTot, 0)}
                          </td>
                          <td className="text-center fw-bold">
                            {tgtTot > 0 ? `${achvTot.toFixed(0)}%` : '—'}
                          </td>
                        </Fragment>
                      )
                    })}
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </>
      )}

      {/* TAB 4: SALES (MENU ITEM BY SALES TYPE — 2-TIER PIVOT MATRIX) */}
      {activeTab === 'sales' && (
        <>
          {salesLoading && !salesData ? (
            <div className="salestarget-panel-card p-5 text-center text-secondary">
              <LoaderCircle size={24} className="spin text-primary mb-2" />
              <div className="small fw-semibold">
                Generating Menu Item by Sales Type Pivot Matrix...
              </div>
            </div>
          ) : salesData ? (
            <>
              {/* 4 Summary KPI Cards */}
              <div className="salestarget-kpi-grid mb-2">
                <div className="salestarget-kpi-card">
                  <div className="salestarget-kpi-label">Total Qty Sold</div>
                  <div className="salestarget-kpi-value">{qty(pivotGrandTotal.qty, 2)}</div>
                  <div className="salestarget-kpi-subtext">
                    Across <strong>{pivotedSalesRows.length}</strong> unique menu item(s)
                  </div>
                </div>

                <div className="salestarget-kpi-card">
                  <div className="salestarget-kpi-label">Amt Total (Gross)</div>
                  <div className="salestarget-kpi-value">
                    ₱{money(pivotGrandTotal.grossAmount)}
                  </div>
                  <div className="salestarget-kpi-subtext">
                    Line total before VAT/discount split
                  </div>
                </div>

                <div className="salestarget-kpi-card">
                  <div className="salestarget-kpi-label">Total Item Discount</div>
                  <div className="salestarget-kpi-value">
                    ₱{money(pivotGrandTotal.itemDiscount)}
                  </div>
                  <div className="salestarget-kpi-subtext">
                    VAT, SC, PWD, Emp &amp; Nat&apos;l Athlete
                  </div>
                </div>

                <div className="salestarget-kpi-card">
                  <div className="salestarget-kpi-label">Total Net Sales</div>
                  <div className="salestarget-kpi-value text-primary">
                    ₱{money(pivotGrandTotal.netSales)}
                  </div>
                  <div className="salestarget-kpi-subtext">
                    <strong>{visibleSalesTypes.length}</strong> active sales type channel(s)
                  </div>
                </div>
              </div>

              {/* 2-Tier Pivot Matrix Card */}
              <div className="salestarget-panel-card mb-3">
                <div className="salestarget-panel-header d-flex flex-wrap align-items-center justify-content-between gap-2">
                  <div>
                    <h5 className="h6 fw-bold mb-0">
                      Menu Item by Sales Type — Pivot Matrix
                    </h5>
                    <div className="d-flex flex-wrap align-items-center gap-2 mt-1">
                      <span className="badge text-bg-light border text-secondary">
                        Period: <strong>{salesData.dateFrom}</strong> to{' '}
                        <strong>{salesData.dateTo}</strong>
                      </span>
                      <span className="badge text-bg-light border text-secondary">
                        Items: <strong>{pivotedSalesRows.length}</strong>
                      </span>
                      <span
                        className="badge text-bg-light border text-secondary"
                        title={visibleSalesTypes.join(', ') || 'None'}
                      >
                        Channels: <strong>{visibleSalesTypes.join(', ') || 'None'}</strong>
                      </span>
                      <span className="badge text-bg-light border text-secondary">
                        Source:{' '}
                        <strong>
                          {salesData.dataSource === 'hq'
                            ? 'HQDB'
                            : salesData.dataSource === 'hybrid'
                              ? `Hybrid (${salesData.hqDaysCount}d HQ + ${salesData.localDaysCount}d Local)`
                              : 'Local POS'}
                        </strong>
                      </span>
                    </div>
                  </div>

                  {/* Pivot Toolbar Controls */}
                  <div className="d-flex flex-wrap align-items-center gap-2">
                    <button
                      type="button"
                      className={`btn btn-sm salestarget-zero-toggle d-inline-flex align-items-center gap-1 ${
                        hideZeroItems ? 'active' : ''
                      }`}
                      onClick={() => setHideZeroItems((v) => !v)}
                      title="Hide items with zero qty and zero net sales in the selected period"
                    >
                      <EyeOff size={13} />
                      <span>{hideZeroItems ? 'Zero Hidden' : 'Hide Zero'}</span>
                    </button>

                    <SalesTypeChannelMultiSelect
                      salesTypes={availableSalesTypes}
                      value={selectedSalesTypes}
                      onChange={setSelectedSalesTypes}
                      disabled={availableSalesTypes.length === 0}
                    />

                    <div className="salestarget-search-wrap">
                      <Search size={13} className="salestarget-search-icon" />
                      <input
                        type="text"
                        className="form-control form-control-sm salestarget-search-input"
                        placeholder="Search item # or name..."
                        value={salesSearch}
                        onChange={(e) => setSalesSearch(e.target.value)}
                      />
                      {salesSearch && (
                        <button
                          type="button"
                          className="salestarget-search-clear"
                          onClick={() => setSalesSearch('')}
                          title="Clear search"
                          aria-label="Clear search"
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="salestarget-msr-scroll-container">
                  <table className="table table-bordered table-hover table-sm align-middle mb-0 salestarget-msr-table salestarget-sales-pivot-table">
                    <thead>
                      <tr className="msr-header-tier1">
                        <th
                          rowSpan={2}
                          className="sales-pivot-sticky-col sales-pivot-sticky-1 text-start ps-2"
                        >
                          ITEM NUMBER
                        </th>
                        <th
                          rowSpan={2}
                          className="sales-pivot-sticky-col sales-pivot-sticky-2 text-start"
                        >
                          ITEM NAME
                        </th>
                        {visibleSalesTypes.map((st) => (
                          <th
                            key={`st-hdr-${st}`}
                            colSpan={4}
                            className="text-center msr-group-start sales-pivot-group-hdr"
                          >
                            {st}
                          </th>
                        ))}
                        <th
                          colSpan={4}
                          className="text-center msr-group-start sales-pivot-total-hdr"
                        >
                          TOTAL
                        </th>
                      </tr>
                      <tr className="msr-header-tier2">
                        {visibleSalesTypes.map((st) => (
                          <Fragment key={`st-sub-${st}`}>
                            <th className="text-end msr-group-start">QTY</th>
                            <th className="text-end">AMT TOTAL</th>
                            <th className="text-end">DISCOUNT</th>
                            <th className="text-end">NET SALES</th>
                          </Fragment>
                        ))}
                        <th className="text-end msr-group-start sales-pivot-total-subhdr">QTY</th>
                        <th className="text-end sales-pivot-total-subhdr">AMT TOTAL</th>
                        <th className="text-end sales-pivot-total-subhdr">DISCOUNT</th>
                        <th className="text-end sales-pivot-total-subhdr">NET SALES</th>
                      </tr>
                    </thead>

                    <tbody>
                      {pivotedSalesRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={2 + (visibleSalesTypes.length + 1) * 4}
                            className="text-center py-5 text-secondary"
                          >
                            No Menu Item by Sales Type records found for the selected date range and filters.
                          </td>
                        </tr>
                      ) : (
                        pivotedSalesRows.map((item) => (
                          <tr key={`${item.itemNumber}-${item.itemName}`}>
                            <td className="sales-pivot-sticky-col sales-pivot-sticky-1 ps-2">
                              <span className="salestarget-code-badge">{item.itemNumber}</span>
                            </td>
                            <td
                              className="sales-pivot-sticky-col sales-pivot-sticky-2 text-truncate fw-medium"
                              title={item.itemName}
                            >
                              {item.itemName}
                            </td>
                            {visibleSalesTypes.map((st) => {
                              const m = item.bySalesType[st] ?? EMPTY_PIVOT_METRICS
                              return (
                                <Fragment key={`cell-${item.itemNumber}-${st}`}>
                                  <td
                                    className={`text-end msr-group-start ${
                                      isZeroVal(m.qty) ? 'sales-pivot-zero' : ''
                                    }`}
                                  >
                                    {qty(m.qty, 2)}
                                  </td>
                                  <td
                                    className={`text-end ${
                                      isZeroVal(m.grossAmount) ? 'sales-pivot-zero' : ''
                                    }`}
                                  >
                                    ₱{money(m.grossAmount)}
                                  </td>
                                  <td
                                    className={`text-end ${
                                      isZeroVal(m.itemDiscount) ? 'sales-pivot-zero' : ''
                                    }`}
                                  >
                                    ₱{money(m.itemDiscount)}
                                  </td>
                                  <td
                                    className={`text-end ${
                                      isZeroVal(m.netSales)
                                        ? 'sales-pivot-zero'
                                        : 'fw-semibold text-primary'
                                    }`}
                                  >
                                    ₱{money(m.netSales)}
                                  </td>
                                </Fragment>
                              )
                            })}
                            <td
                              className={`text-end msr-group-start sales-pivot-row-total ${
                                isZeroVal(item.rowTotal.qty) ? 'sales-pivot-zero' : 'fw-semibold'
                              }`}
                            >
                              {qty(item.rowTotal.qty, 2)}
                            </td>
                            <td
                              className={`text-end sales-pivot-row-total ${
                                isZeroVal(item.rowTotal.grossAmount) ? 'sales-pivot-zero' : ''
                              }`}
                            >
                              ₱{money(item.rowTotal.grossAmount)}
                            </td>
                            <td
                              className={`text-end sales-pivot-row-total ${
                                isZeroVal(item.rowTotal.itemDiscount) ? 'sales-pivot-zero' : ''
                              }`}
                            >
                              ₱{money(item.rowTotal.itemDiscount)}
                            </td>
                            <td
                              className={`text-end sales-pivot-row-total ${
                                isZeroVal(item.rowTotal.netSales)
                                  ? 'sales-pivot-zero'
                                  : 'fw-bold text-primary'
                              }`}
                            >
                              ₱{money(item.rowTotal.netSales)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>

                    {pivotedSalesRows.length > 0 && (
                      <tfoot>
                        <tr className="msr-total-footer">
                          <td className="sales-pivot-sticky-col sales-pivot-sticky-1 fw-bold ps-2">
                            TOTAL
                          </td>
                          <td className="sales-pivot-sticky-col sales-pivot-sticky-2 fw-semibold text-secondary">
                            {pivotedSalesRows.length} Item(s)
                          </td>
                          {visibleSalesTypes.map((st) => {
                            const m = pivotColumnTotals[st] ?? EMPTY_PIVOT_METRICS
                            return (
                              <Fragment key={`tot-${st}`}>
                                <td className="text-end msr-group-start fw-bold">
                                  {qty(m.qty, 2)}
                                </td>
                                <td className="text-end fw-bold">₱{money(m.grossAmount)}</td>
                                <td className="text-end fw-bold">₱{money(m.itemDiscount)}</td>
                                <td className="text-end fw-bold text-primary">
                                  ₱{money(m.netSales)}
                                </td>
                              </Fragment>
                            )
                          })}
                          <td className="text-end msr-group-start fw-bold sales-pivot-row-total">
                            {qty(pivotGrandTotal.qty, 2)}
                          </td>
                          <td className="text-end fw-bold sales-pivot-row-total">
                            ₱{money(pivotGrandTotal.grossAmount)}
                          </td>
                          <td className="text-end fw-bold sales-pivot-row-total">
                            ₱{money(pivotGrandTotal.itemDiscount)}
                          </td>
                          <td className="text-end fw-bold text-primary sales-pivot-row-total">
                            ₱{money(pivotGrandTotal.netSales)}
                          </td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>
            </>
          ) : null}
        </>
      )}
    </div>
  )
}

function SalesTypeChannelMultiSelect({
  salesTypes,
  value,
  onChange,
  disabled = false,
}: {
  salesTypes: string[]
  value: string[]
  onChange: (next: string[]) => void
  disabled?: boolean
}) {
  const [isOpen, setIsOpen] = useState(false)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const selectedSet = useMemo(() => new Set(value), [value])
  const validSelected = useMemo(
    () => salesTypes.filter((st) => selectedSet.has(st)),
    [salesTypes, selectedSet],
  )

  useEffect(() => {
    if (!isOpen) return
    const handleMouseDown = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleMouseDown)
    return () => document.removeEventListener('mousedown', handleMouseDown)
  }, [isOpen])

  const toggleSalesType = (st: string) => {
    if (selectedSet.has(st)) {
      onChange(validSelected.filter((item) => item !== st))
    } else {
      const nextSet = new Set([...validSelected, st])
      if (nextSet.size === salesTypes.length) {
        onChange([])
      } else {
        onChange(salesTypes.filter((item) => nextSet.has(item)))
      }
    }
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      setIsOpen(false)
    }
  }

  const summaryLabel =
    validSelected.length === 0
      ? `All Sales Types (${salesTypes.length})`
      : validSelected.length === 1
        ? validSelected[0]
        : `${validSelected.length} Sales Types`

  return (
    <div className="salestarget-multiselect" ref={wrapperRef} onKeyDown={handleKeyDown}>
      <div className="salestarget-multiselect-trigger-wrap">
        <button
          type="button"
          role="combobox"
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          aria-label="Filter by Sales Type"
          disabled={disabled}
          className={`form-select form-select-sm salestarget-multiselect-trigger ${
            validSelected.length > 0 ? 'has-selection' : ''
          }`}
          onClick={() => !disabled && setIsOpen((prev) => !prev)}
          title={
            validSelected.length > 0
              ? `Selected: ${validSelected.join(', ')}`
              : `All Sales Types (${salesTypes.length})`
          }
        >
          <span className="text-truncate">{summaryLabel}</span>
          <ChevronDown size={13} className={isOpen ? 'salestarget-chevron-open' : ''} />
        </button>

        {validSelected.length > 0 && !disabled && (
          <button
            type="button"
            className="salestarget-multiselect-clear"
            onClick={(e) => {
              e.stopPropagation()
              onChange([])
            }}
            title="Reset to All Sales Types"
            aria-label="Clear Sales Types filter"
          >
            <X size={11} />
          </button>
        )}
      </div>

      {isOpen && (
        <div className="salestarget-multiselect-menu" role="listbox" aria-multiselectable="true">
          <div className="salestarget-multiselect-menu-head">
            <button
              type="button"
              className={`btn btn-link btn-sm p-0 text-decoration-none ${
                validSelected.length === 0 ? 'fw-bold text-primary' : 'text-secondary'
              }`}
              onClick={() => onChange([])}
            >
              All Sales Types ({salesTypes.length})
            </button>
            {validSelected.length > 0 && (
              <button
                type="button"
                className="btn btn-link btn-sm p-0 text-decoration-none text-danger"
                onClick={() => onChange([])}
              >
                Clear
              </button>
            )}
          </div>
          <ul className="salestarget-multiselect-list">
            {salesTypes.map((st) => {
              const isSelected = selectedSet.has(st)
              return (
                <li
                  key={st}
                  role="option"
                  aria-selected={isSelected}
                  className={`salestarget-multiselect-option ${isSelected ? 'selected' : ''}`}
                  onClick={() => toggleSalesType(st)}
                >
                  <span className={`salestarget-multiselect-box ${isSelected ? 'checked' : ''}`}>
                    {isSelected && <Check size={11} strokeWidth={3} />}
                  </span>
                  <span className="text-truncate">{st}</span>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}
