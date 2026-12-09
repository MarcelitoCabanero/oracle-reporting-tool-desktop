import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  Lock,
  RefreshCw,
  Save,
  Store,
  Target,
  Unlock,
} from 'lucide-react'
import type {
  CsStatus,
  DailyBudgetData,
  ManpowerErrorCode,
} from '../../electron/manpower-budget/manpower-budget.types'
import { useAuth } from '../auth/useAuth'
import ConfirmDialog from '../components/common/ConfirmDialog'
import {
  MONTH_OPTIONS,
  formatPct,
  formatPhp,
  recalculateDailyBudget,
} from '../features/manpower-budget/manpowerMath'
import './ManpowerBudgetPage.css'

type GridMode = 'compact' | 'detailed'

type PendingGuardAction =
  | { type: 'month'; value: number }
  | { type: 'year'; value: number }
  | { type: 'refresh' }

function csPillClass(status: CsStatus): string {
  if (status === 'OK') return 'mp-pill mp-pill-ok'
  if (status === 'WARNING') return 'mp-pill mp-pill-warn'
  if (status === 'BREACH') return 'mp-pill mp-pill-breach'
  return 'mp-pill mp-pill-neutral'
}

function formatWeekdayShort(budgetDate: string): string {
  if (!budgetDate) return ''
  return new Date(`${budgetDate}T00:00:00`).toLocaleDateString('en-US', {
    weekday: 'short',
  })
}

function getMonthLabel(month: number): string {
  return MONTH_OPTIONS.find((m) => m.value === month)?.label ?? String(month)
}

function ManpowerBudgetPage() {
  const { user } = useAuth()
  const now = useMemo(() => new Date(), [])

  const [year, setYear] = useState<number>(() => now.getFullYear())
  const [month, setMonth] = useState<number>(() => now.getMonth() + 1)
  const [gridMode, setGridMode] = useState<GridMode>('compact')

  const [data, setData] = useState<DailyBudgetData | null>(null)
  const [mrDraft, setMrDraft] = useState<Record<string, number>>({})
  const [remarksDraft, setRemarksDraft] = useState<Record<string, string>>({})
  const [dirty, setDirty] = useState(false)

  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [exporting, setExporting] = useState(false)

  const [errorCode, setErrorCode] = useState<ManpowerErrorCode | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  const [pendingGuard, setPendingGuard] = useState<PendingGuardAction | null>(null)

  const inputRefs = useRef<Map<string, HTMLInputElement>>(new Map())
  const remarksRefs = useRef<Map<number, HTMLInputElement>>(new Map())

  const years = useMemo(() => {
    const current = now.getFullYear()
    return [current - 2, current - 1, current, current + 1]
  }, [now])

  const hydrateDrafts = useCallback((res: DailyBudgetData) => {
    const nextMr: Record<string, number> = {}
    const nextRemarks: Record<string, string> = {}
    for (const day of res.days) {
      nextRemarks[day.budgetDate] = day.remarks
      for (const pos of res.positions) {
        const cell = day.cells[pos.positionCode]
        nextMr[`${day.budgetDate}|${pos.positionCode}`] = cell?.headcountMr ?? 0
      }
    }
    setMrDraft(nextMr)
    setRemarksDraft(nextRemarks)
    setDirty(false)
  }, [])

  const loadBudget = useCallback(
    async (targetYear: number, targetMonth: number, keepBannerError = false) => {
      if (!window.api?.manpowerBudget?.load) {
        setErrorCode('UNKNOWN')
        setErrorMessage('Manpower Budget IPC is unavailable. Please restart the application.')
        return
      }

      setLoading(true)
      if (!keepBannerError) {
        setErrorCode(null)
        setErrorMessage(null)
      }
      setSuccessMessage(null)

      try {
        const res = await window.api.manpowerBudget.load({
          year: targetYear,
          month: targetMonth,
        })

        if (!res.success) {
          setErrorCode(res.errorCode ?? 'UNKNOWN')
          setErrorMessage(res.message || 'Failed to load Daily Man-Hours Budget.')
          if (res.errorCode === 'SCHEMA_NOT_INSTALLED') {
            setData(null)
          }
          return
        }

        setData(res.data)
        hydrateDrafts(res.data)
      } catch (err) {
        setErrorCode('UNKNOWN')
        setErrorMessage(
          err instanceof Error ? err.message : 'Failed to load Daily Man-Hours Budget.',
        )
      } finally {
        setLoading(false)
      }
    },
    [hydrateDrafts],
  )

  useEffect(() => {
    let active = true
    const run = async () => {
      if (!active) return
      await loadBudget(year, month)
    }
    void run()
    return () => {
      active = false
    }
  }, [year, month, loadBudget])

  useEffect(() => {
    if (!dirty) return
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [dirty])

  const liveView = useMemo(() => {
    if (!data) return null
    return recalculateDailyBudget(data, mrDraft, remarksDraft, year, month)
  }, [data, mrDraft, remarksDraft, year, month])

  const summary = liveView?.summary ?? null
  const isLocked = Boolean(summary?.isLockedForDesktop)
  const canEdit = Boolean(liveView) && !isLocked && !saving

  const mandayWarnings = useMemo(() => {
    if (!liveView) return []
    const posMap = new Map(liveView.positions.map((p) => [p.positionCode, p.shortLabel]))
    const warnings: string[] = []
    for (const pt of liveView.positionTotals) {
      const label = posMap.get(pt.positionCode) ?? pt.positionCode
      if (pt.isOver26Mandays) {
        warnings.push(
          `${label}: ${pt.totalMr} man-days > ${pt.existingCount * 26} (Existing × 26)`,
        )
      } else if (pt.isUnderEncodedMandays) {
        warnings.push(
          `${label}: ${pt.totalMr} man-days < ${pt.existingCount * 20} (possible under-encoding)`,
        )
      }
    }
    return warnings
  }, [liveView])

  function updateCellMr(budgetDate: string, positionCode: string, rawValue: string) {
    if (isLocked) return
    const parsed = rawValue.trim() === '' ? 0 : Math.max(0, Math.floor(Number(rawValue) || 0))
    setMrDraft((prev) => ({ ...prev, [`${budgetDate}|${positionCode}`]: parsed }))
    setDirty(true)
    setSuccessMessage(null)
  }

  function updateDayRemark(budgetDate: string, value: string) {
    if (isLocked) return
    setRemarksDraft((prev) => ({ ...prev, [budgetDate]: value }))
    setDirty(true)
    setSuccessMessage(null)
  }

  function requestMonthChange(nextMonth: number) {
    if (nextMonth === month) return
    if (dirty) {
      setPendingGuard({ type: 'month', value: nextMonth })
      return
    }
    setMonth(nextMonth)
  }

  function requestYearChange(nextYear: number) {
    if (nextYear === year) return
    if (dirty) {
      setPendingGuard({ type: 'year', value: nextYear })
      return
    }
    setYear(nextYear)
  }

  function requestRefresh() {
    if (dirty) {
      setPendingGuard({ type: 'refresh' })
      return
    }
    void loadBudget(year, month)
  }

  function confirmPendingGuard() {
    if (!pendingGuard) return
    const action = pendingGuard
    setPendingGuard(null)
    setDirty(false)
    if (action.type === 'month') {
      setMonth(action.value)
    } else if (action.type === 'year') {
      setYear(action.value)
    } else {
      void loadBudget(year, month)
    }
  }

  function handleCellKeyDown(
    event: KeyboardEvent<HTMLInputElement>,
    dayIndex: number,
    positionCode: string,
    totalDays: number,
  ) {
    if (event.key === 'Enter' || event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const delta = event.key === 'ArrowUp' || (event.key === 'Enter' && event.shiftKey) ? -1 : 1
      const nextDayIndex = dayIndex + delta
      if (nextDayIndex >= 0 && nextDayIndex < totalDays) {
        const nextInput = inputRefs.current.get(`${nextDayIndex}|${positionCode}`)
        if (nextInput) {
          nextInput.focus()
          nextInput.select()
        }
      }
    }
  }

  function handleRemarksKeyDown(
    event: KeyboardEvent<HTMLInputElement>,
    dayIndex: number,
    totalDays: number,
  ) {
    if (event.key === 'Enter') {
      event.preventDefault()
      const nextDayIndex = dayIndex + (event.shiftKey ? -1 : 1)
      if (nextDayIndex >= 0 && nextDayIndex < totalDays) {
        remarksRefs.current.get(nextDayIndex)?.focus()
      }
    }
  }

  async function handleSave() {
    if (!liveView || isLocked || saving) return
    if (!window.api?.manpowerBudget?.save) {
      setErrorCode('UNKNOWN')
      setErrorMessage('Manpower Budget save IPC is unavailable.')
      return
    }

    setSaving(true)
    setErrorCode(null)
    setErrorMessage(null)
    setSuccessMessage(null)

    try {
      const entries: Array<{ budgetDate: string; positionCode: string; headcountMr: number }> = []
      const remarks: Array<{ budgetDate: string; remarks: string }> = []

      for (const day of liveView.days) {
        remarks.push({ budgetDate: day.budgetDate, remarks: day.remarks })
        for (const pos of liveView.positions) {
          entries.push({
            budgetDate: day.budgetDate,
            positionCode: pos.positionCode,
            headcountMr: day.cells[pos.positionCode]?.headcountMr ?? 0,
          })
        }
      }

      const res = await window.api.manpowerBudget.save({
        year,
        month,
        entries,
        remarks,
      })

      if (!res.success) {
        setErrorCode(res.errorCode ?? 'UNKNOWN')
        setErrorMessage(res.message || 'Failed to save Daily Man-Hours schedule.')
        if (res.errorCode === 'MONTH_LOCKED') {
          await loadBudget(year, month, true)
        }
        return
      }

      setData(res.data)
      hydrateDrafts(res.data)
      setSuccessMessage('Daily Man-Hours schedule saved to OracleDB.')
    } catch (err) {
      setErrorCode('UNKNOWN')
      setErrorMessage(err instanceof Error ? err.message : 'Failed to save schedule.')
    } finally {
      setSaving(false)
    }
  }

  async function handleExportExcel() {
    if (!liveView || exporting) return
    if (!window.api?.manpowerBudget?.exportExcel) {
      setErrorCode('UNKNOWN')
      setErrorMessage('Manpower Budget export IPC is unavailable.')
      return
    }

    setExporting(true)
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      const res = await window.api.manpowerBudget.exportExcel(liveView)
      if (res.canceled) return
      if (!res.success) {
        setErrorCode('UNKNOWN')
        setErrorMessage(res.message || 'Excel export failed.')
        return
      }
      setSuccessMessage(res.message || 'Man Hours Budget Excel exported successfully.')
    } catch (err) {
      setErrorCode('UNKNOWN')
      setErrorMessage(err instanceof Error ? err.message : 'Excel export failed.')
    } finally {
      setExporting(false)
    }
  }

  const displayStoreName = summary?.locationName || user?.locationName || 'Assigned Store'

  if (errorCode === 'SCHEMA_NOT_INSTALLED' && !data) {
    return (
      <div className="mp-workspace">
        <div className="mp-setup-card">
          <div className="mp-setup-icon">
            <Database size={24} />
          </div>
          <h2 className="h5 fw-bold mb-2">Manpower Budget Setup Required</h2>
          <p className="text-secondary small mx-auto mb-3" style={{ maxWidth: 560 }}>
            {errorMessage}
          </p>
          <button
            type="button"
            className="btn btn-primary btn-sm d-inline-flex align-items-center gap-2"
            onClick={() => void loadBudget(year, month)}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
            Retry Connection
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="mp-workspace">
      {/* Top CS % Integrity Summary Bar */}
      <div className="mp-ledger-strip">
        <div className="mp-ledger-cell">
          <div className="mp-ledger-label">MTD Matched CS %</div>
          <div className="d-flex align-items-center gap-2">
            <span className="mp-ledger-value">
              {summary ? formatPct(summary.mtdCsPct) : '—'}
            </span>
            {summary && (
              <span className={csPillClass(summary.mtdCsStatus)}>{summary.mtdCsStatus}</span>
            )}
          </div>
          <div className="mp-ledger-sub">
            {summary
              ? `Target ≤ ${formatPct(summary.targetCsPct)} · Matched ${formatPhp(summary.matchedDaysCsPhp)} ÷ ${formatPhp(summary.matchedDaysNetSales)}`
              : 'Matched days with both POS sales & MR'}
          </div>
        </div>

        <div className="mp-ledger-cell">
          <div className="mp-ledger-label">Encoding Completeness</div>
          <div className="mp-ledger-value">
            {summary
              ? summary.totalSalesDays > 0
                ? `${summary.encodedSalesDays} / ${summary.totalSalesDays} days`
                : 'No POS sales'
              : '—'}
          </div>
          <div className="mp-ledger-sub">
            {summary ? (
              summary.unencodedSalesDays > 0 ? (
                <span className="text-danger fw-semibold">
                  {summary.unencodedSalesDays} sales day(s) missing MR encoding
                </span>
              ) : (
                'All POS sales days have MR encoded'
              )
            ) : (
              'Checking POS sales days...'
            )}
          </div>
        </div>

        <div className="mp-ledger-cell">
          <div className="mp-ledger-label">Full-Month Scheduled Labor</div>
          <div className="mp-ledger-value">
            {summary ? formatPhp(summary.fullMonthScheduledCsPhp) : '—'}
          </div>
          <div className="mp-ledger-sub">
            {summary
              ? `${summary.fullMonthMh.toLocaleString('en-PH')} MH · Actual Sales: ${formatPhp(summary.totalActualNetSales)}`
              : 'Total scheduled cost & man-hours'}
          </div>
        </div>

        <div className="mp-ledger-cell">
          <div className="mp-ledger-label">Encoding Status</div>
          <div className="d-flex align-items-center gap-2 mt-1">
            {summary ? (
              <span
                className={
                  summary.isLockedForDesktop ? 'mp-pill mp-pill-warn' : 'mp-pill mp-pill-ok'
                }
              >
                {summary.isLockedForDesktop ? (
                  <>
                    <Lock size={12} /> Locked (Read-Only)
                  </>
                ) : (
                  <>
                    <Unlock size={12} /> Open for Encoding
                  </>
                )}
              </span>
            ) : (
              <span className="mp-pill mp-pill-neutral">Loading...</span>
            )}
          </div>
          <div className="mp-ledger-sub">
            {summary
              ? `${summary.exceedsPlantillaCells} cell(s) > plantilla · ${mandayWarnings.length} man-day alert(s)`
              : 'Checking lock state...'}
          </div>
        </div>
      </div>

      {/* Main Controls & Grid Panel */}
      <div className="mp-panel">
        {/* Row 1: Locked Store Metadata + Primary Actions */}
        <div className="mp-panel-header">
          <div className="mp-store-meta">
            <span className="mp-store-badge" title="Locked to your assigned store">
              <Store size={14} className="text-primary" />
              <span>{displayStoreName}</span>
              <Lock size={12} className="text-secondary" />
            </span>

            {summary && (
              <>
                <span
                  className="mp-pill mp-pill-tier"
                  title={`Wage Tier: ${summary.tierName}`}
                >
                  Tier: {summary.tierCode}
                </span>
                <span
                  className="mp-pill mp-pill-neutral"
                  title="Store Target Cost-to-Sales %"
                >
                  <Target size={12} />
                  Target CS ≤ {formatPct(summary.targetCsPct)}
                </span>
              </>
            )}

            {dirty && !isLocked && (
              <span className="mp-pill mp-pill-warn">
                <span className="mp-dirty-dot" />
                Unsaved changes
              </span>
            )}
          </div>

          <div className="d-flex flex-wrap align-items-center gap-2">
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1"
              onClick={requestRefresh}
              disabled={loading || saving}
              title="Reload schedule, rates, and POS sales from OracleDB"
            >
              <RefreshCw size={13} className={loading ? 'spin' : ''} />
              Refresh
            </button>

            <button
              type="button"
              className="btn btn-sm btn-outline-success d-inline-flex align-items-center gap-1"
              onClick={() => void handleExportExcel()}
              disabled={!liveView || exporting}
              title="Export Man Hours Budget (.xlsx)"
            >
              <FileSpreadsheet size={13} />
              {exporting ? 'Exporting...' : 'Export Excel'}
            </button>

            <button
              type="button"
              className="btn btn-sm btn-primary d-inline-flex align-items-center gap-1"
              onClick={() => void handleSave()}
              disabled={!canEdit || !dirty}
              title={
                isLocked
                  ? 'This month is locked for Desktop encoding'
                  : !dirty
                    ? 'No unsaved changes'
                    : 'Save encoded MR schedule and remarks'
              }
            >
              <Save size={13} />
              {saving ? 'Saving...' : 'Save Schedule'}
            </button>
          </div>
        </div>

        {/* Row 2: Period Selector & Grid Mode Toggle */}
        <div className="mp-subtoolbar">
          <div className="d-flex flex-wrap align-items-center gap-2">
            <select
              className="form-select form-select-sm"
              style={{ width: 136 }}
              value={month}
              onChange={(e) => requestMonthChange(Number(e.target.value))}
              aria-label="Select budget month"
              disabled={loading || saving}
            >
              {MONTH_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>

            <select
              className="form-select form-select-sm"
              style={{ width: 92 }}
              value={year}
              onChange={(e) => requestYearChange(Number(e.target.value))}
              aria-label="Select budget year"
              disabled={loading || saving}
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            <div className="btn-group btn-group-sm" role="group" aria-label="Grid layout mode">
              <button
                type="button"
                className={`btn ${
                  gridMode === 'compact' ? 'btn-primary' : 'btn-outline-secondary'
                }`}
                onClick={() => setGridMode('compact')}
              >
                Compact MR
              </button>
              <button
                type="button"
                className={`btn ${
                  gridMode === 'detailed' ? 'btn-primary' : 'btn-outline-secondary'
                }`}
                onClick={() => setGridMode('detailed')}
              >
                Full Breakdown
              </button>
            </div>
          </div>

          <div className="text-secondary small">
            Use Tab / Enter / ↑↓ to move between cells
          </div>
        </div>

        {/* Banners: Lock, Error, Success, and 26-Day Sanity Warnings */}
        <div className="mp-banners">
          {isLocked && (
            <div className="mp-lock-banner" role="alert">
              <Lock size={16} className="flex-shrink-0 mt-1" />
              <div>
                <div className="fw-semibold">
                  This month is locked for Desktop encoding. Contact your Area Manager or Admin
                  to adjust or reopen it via Web.
                </div>
                {summary?.lockReason && (
                  <div className="small opacity-75 mt-1">Reason: {summary.lockReason}</div>
                )}
              </div>
            </div>
          )}

          {errorMessage && !(isLocked && errorCode === 'MONTH_LOCKED') && (
            <div
              className="alert alert-danger mb-0 py-2 px-3 small d-flex align-items-center justify-content-between gap-2"
              role="alert"
            >
              <span className="d-flex align-items-center gap-2">
                <AlertTriangle size={15} className="flex-shrink-0" />
                {errorMessage}
              </span>
              <button
                type="button"
                className="btn btn-sm btn-outline-danger py-0 px-2"
                onClick={() => void loadBudget(year, month)}
                disabled={loading}
              >
                Retry
              </button>
            </div>
          )}

          {successMessage && (
            <div
              className="alert alert-success mb-0 py-2 px-3 small d-flex align-items-center gap-2"
              role="status"
            >
              <CheckCircle2 size={15} className="flex-shrink-0" />
              {successMessage}
            </div>
          )}

          {mandayWarnings.length > 0 && (
            <div className="alert alert-warning mb-0 py-2 px-3 small" role="status">
              <div className="fw-semibold d-flex align-items-center gap-1 mb-1">
                <AlertTriangle size={14} />
                26-Day Man-Day Sanity Warnings
              </div>
              <div className="d-flex flex-wrap gap-2">
                {mandayWarnings.map((warning) => (
                  <span key={warning} className="mp-pill mp-pill-warn">
                    {warning}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Daily Man-Hours Grid */}
        <div className="mp-table-wrap">
          <table className="mp-table">
            <thead>
              <tr>
                <th className="mp-sticky-col" style={{ minWidth: 98 }}>
                  Day
                </th>
                <th className="mp-num">Total CS</th>
                <th className="mp-num">CS %</th>
                <th className="mp-num">MH</th>
                <th className="mp-num">Actual Sales</th>
                {liveView?.positions.map((pos) =>
                  gridMode === 'compact' ? (
                    <th key={pos.positionCode} className="mp-num" title={pos.positionName}>
                      {pos.shortLabel}
                    </th>
                  ) : (
                    <Fragment key={pos.positionCode}>
                      <th className="mp-num" title={`${pos.positionName} — Headcount (MR)`}>
                        {pos.shortLabel} MR
                      </th>
                      <th className="mp-num" title={`${pos.positionName} — Man-Hours (MH)`}>
                        {pos.shortLabel} MH
                      </th>
                      <th className="mp-num" title={`${pos.positionName} — Labor Cost (PHP)`}>
                        {pos.shortLabel} CS
                      </th>
                      <th className="mp-num" title={`${pos.positionName} — Cost-to-Sales %`}>
                        {pos.shortLabel} %
                      </th>
                    </Fragment>
                  ),
                )}
                <th>Src</th>
                <th style={{ minWidth: 165 }}>Remarks</th>
              </tr>
            </thead>

            <tbody>
              {loading && !liveView ? (
                <tr>
                  <td colSpan={20} className="text-center py-5 text-secondary">
                    <span className="spinner-border spinner-border-sm me-2" />
                    Loading Daily Man-Hours Budget for {getMonthLabel(month)} {year}...
                  </td>
                </tr>
              ) : !liveView || liveView.days.length === 0 ? (
                <tr>
                  <td colSpan={20} className="text-center py-5 text-secondary">
                    No schedule data available for {getMonthLabel(month)} {year}.
                  </td>
                </tr>
              ) : (
                liveView.days.map((day, dayIndex) => (
                  <tr
                    key={day.budgetDate}
                    className={day.isUnencodedSalesDay ? 'mp-row-unencoded' : undefined}
                  >
                    <td className="mp-sticky-col">
                      <div className="d-flex align-items-center justify-content-between gap-2">
                        <span className="fw-semibold tabular-nums">
                          {String(day.dayNum).padStart(2, '0')}
                        </span>
                        <span className="text-secondary" style={{ fontSize: '0.72rem' }}>
                          {formatWeekdayShort(day.budgetDate)}
                        </span>
                      </div>
                      {day.isUnencodedSalesDay && (
                        <div className="text-danger fw-semibold" style={{ fontSize: '0.66rem' }}>
                          Missing MR
                        </div>
                      )}
                    </td>

                    <td className="mp-num fw-semibold">{formatPhp(day.totalCsPhp, false)}</td>
                    <td className="mp-num">
                      <span className={csPillClass(day.csStatus)}>{formatPct(day.csPct)}</span>
                    </td>
                    <td className="mp-num text-secondary">{day.totalMh}</td>
                    <td
                      className="mp-num"
                      title={
                        day.isLiveLocalSales
                          ? 'Live Net Sales from Local POS (pending HQ end-of-day posting)'
                          : undefined
                      }
                    >
                      {day.actualNetSales > 0 ? (
                        <>
                          {formatPhp(day.actualNetSales, false)}
                          {day.isLiveLocalSales && (
                            <div
                              className="text-primary fw-semibold"
                              style={{ fontSize: '0.64rem', lineHeight: 1.1 }}
                            >
                              Live POS
                            </div>
                          )}
                        </>
                      ) : (
                        '—'
                      )}
                    </td>

                    {liveView.positions.map((pos) => {
                      const cell = day.cells[pos.positionCode]
                      const mr = cell?.headcountMr ?? 0
                      const cellCsPct =
                        day.actualNetSales > 0 && (cell?.csPhp ?? 0) > 0
                          ? (cell?.csPhp ?? 0) / day.actualNetSales
                          : null

                      const limitLabel =
                        cell && cell.plantillaCount > 0
                          ? `Approved Plantilla: ${cell.plantillaCount}`
                          : `Existing Count: ${cell?.existingCount ?? 0}`
                      const cellTooltip = cell?.exceedsPlantilla
                        ? `${pos.positionName}: Exceeds Plantilla (${limitLabel}) · Rate ₱${cell.dailyRate.toFixed(2)}/day`
                        : `${pos.positionName}: ₱${(cell?.dailyRate ?? 0).toFixed(2)}/day · ${limitLabel}`

                      const mrInput = (
                        <input
                          ref={(el) => {
                            const key = `${dayIndex}|${pos.positionCode}`
                            if (el) {
                              inputRefs.current.set(key, el)
                            } else {
                              inputRefs.current.delete(key)
                            }
                          }}
                          type="number"
                          inputMode="numeric"
                          min={0}
                          step={1}
                          className="mp-num-input"
                          disabled={!canEdit}
                          value={mr}
                          aria-label={`Day ${day.dayNum} ${pos.shortLabel} MR`}
                          onFocus={(e) => e.currentTarget.select()}
                          onWheel={(e) => e.currentTarget.blur()}
                          onKeyDown={(e) =>
                            handleCellKeyDown(e, dayIndex, pos.positionCode, liveView.days.length)
                          }
                          onChange={(e) =>
                            updateCellMr(day.budgetDate, pos.positionCode, e.target.value)
                          }
                        />
                      )

                      if (gridMode === 'compact') {
                        return (
                          <td
                            key={pos.positionCode}
                            className={`mp-num ${cell?.exceedsPlantilla ? 'mp-cell-exceeds' : ''}`}
                            title={cellTooltip}
                          >
                            {mrInput}
                          </td>
                        )
                      }

                      return (
                        <Fragment key={pos.positionCode}>
                          <td
                            className={`mp-num ${cell?.exceedsPlantilla ? 'mp-cell-exceeds' : ''}`}
                            title={cellTooltip}
                          >
                            {mrInput}
                          </td>
                          <td className="mp-num text-secondary">{cell?.manHours ?? 0}</td>
                          <td className="mp-num">{formatPhp(cell?.csPhp ?? 0, false)}</td>
                          <td className="mp-num text-secondary">{formatPct(cellCsPct)}</td>
                        </Fragment>
                      )
                    })}

                    <td>
                      {day.primarySourceApp ? (
                        <span className="mp-pill mp-pill-neutral">
                          {day.primarySourceApp === 'desktop' ? 'Desktop' : 'Web'}
                        </span>
                      ) : (
                        <span className="text-secondary small">—</span>
                      )}
                    </td>

                    <td>
                      <input
                        ref={(el) => {
                          if (el) {
                            remarksRefs.current.set(dayIndex, el)
                          } else {
                            remarksRefs.current.delete(dayIndex)
                          }
                        }}
                        type="text"
                        maxLength={250}
                        className="form-control form-control-sm mp-remarks-input"
                        disabled={!canEdit}
                        value={day.remarks}
                        placeholder="Note..."
                        aria-label={`Day ${day.dayNum} remarks`}
                        onKeyDown={(e) =>
                          handleRemarksKeyDown(e, dayIndex, liveView.days.length)
                        }
                        onChange={(e) => updateDayRemark(day.budgetDate, e.target.value)}
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>

            {liveView && (
              <tfoot>
                <tr>
                  <td className="mp-sticky-col">TOTAL</td>
                  <td className="mp-num">
                    {formatPhp(liveView.summary.fullMonthScheduledCsPhp, false)}
                  </td>
                  <td className="mp-num" title="Matched-Days MTD CS %">
                    {formatPct(liveView.summary.mtdCsPct)}
                  </td>
                  <td className="mp-num">{liveView.summary.fullMonthMh}</td>
                  <td className="mp-num">
                    {liveView.summary.totalActualNetSales > 0
                      ? formatPhp(liveView.summary.totalActualNetSales, false)
                      : '—'}
                  </td>

                  {liveView.positionTotals.map((pt) =>
                    gridMode === 'compact' ? (
                      <td
                        key={pt.positionCode}
                        className={`mp-num ${
                          pt.isOver26Mandays || pt.isUnderEncodedMandays
                            ? 'mp-cell-exceeds'
                            : ''
                        }`}
                        title={`Total MR: ${pt.totalMr} | MH: ${pt.totalMh} | Cost: ${formatPhp(pt.totalCsPhp)} | Plantilla: ${pt.plantillaCount} | Existing: ${pt.existingCount}`}
                      >
                        {pt.totalMr}
                      </td>
                    ) : (
                      <Fragment key={pt.positionCode}>
                        <td
                          className={`mp-num ${
                            pt.isOver26Mandays || pt.isUnderEncodedMandays
                              ? 'mp-cell-exceeds'
                              : ''
                          }`}
                        >
                          {pt.totalMr}
                        </td>
                        <td className="mp-num">{pt.totalMh}</td>
                        <td className="mp-num">{formatPhp(pt.totalCsPhp, false)}</td>
                        <td className="mp-num">
                          {formatPct(
                            liveView.summary.totalActualNetSales > 0 && pt.totalCsPhp > 0
                              ? pt.totalCsPhp / liveView.summary.totalActualNetSales
                              : null,
                          )}
                        </td>
                      </Fragment>
                    ),
                  )}

                  <td colSpan={2} className="text-secondary small">
                    Matched MTD: {formatPct(liveView.summary.mtdCsPct)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Unsaved-changes guard when switching month/year or refreshing */}
      <ConfirmDialog
        open={pendingGuard !== null}
        title="Discard unsaved changes?"
        message={`You have unsaved schedule edits for ${getMonthLabel(month)} ${year}. Continuing will discard those edits.`}
        confirmText="Discard & Continue"
        cancelText="Stay Here"
        variant="danger"
        onCancel={() => setPendingGuard(null)}
        onConfirm={confirmPendingGuard}
      />
    </div>
  )
}

export default ManpowerBudgetPage
