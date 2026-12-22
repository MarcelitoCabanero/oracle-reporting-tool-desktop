import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  CloudCheck,
  CloudOff,
  ImageDown,
  Lock,
  Percent,
  PieChart,
  RefreshCw,
  Send,
  ShoppingBag,
  Sparkles,
  Trash2,
  Truck,
  UserCheck,
} from 'lucide-react'
import { renderViberSalesPngDataUrl } from './viberSalesPng'
import './ViberSalesPage.css'

type ViberSalesLoadResult = Awaited<ReturnType<typeof window.api.viberSales.load>>

function todayLocalIso(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function formatHeadingDate(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate
  const [y, m, d] = isoDate.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  const month = dt.toLocaleString('en-US', { month: 'long', timeZone: 'UTC' }).toUpperCase()
  const weekday = dt.toLocaleString('en-US', { weekday: 'long', timeZone: 'UTC' }).toUpperCase()
  return `${month} ${d}, ${y} (${weekday})`
}

function fmtAmount(value: number): string {
  return Number(value || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function fmtQty(value: number, maxFraction = 2): string {
  return Number(value || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxFraction,
  })
}

function fmtPct(value: number): string {
  return `${Number(value || 0).toFixed(2)}%`
}

export default function ViberSalesPage() {
  const [businessDate, setBusinessDate] = useState<string>(todayLocalIso)
  const [report, setReport] = useState<ViberSalesLoadResult | null>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const [submitting, setSubmitting] = useState<boolean>(false)
  const [exportingPng, setExportingPng] = useState<boolean>(false)
  const [errorMessage, setErrorMessage] = useState<string>('')
  const [feedbackMessage, setFeedbackMessage] = useState<string>('')
  const [managerName, setManagerName] = useState<string>('')
  const [remarks, setRemarks] = useState<string>('')

  const loadReport = useCallback(async (targetDate: string) => {
    setLoading(true)
    setErrorMessage('')
    setFeedbackMessage('')
    try {
      const res = await window.api.viberSales.load({ businessDate: targetDate })
      if (!res.success) {
        setErrorMessage(res.message || 'Unable to load Viber Sales EOD report.')
        return
      }
      setReport(res)
      setManagerName(res.managerName ?? '')
      setRemarks(res.remarks ?? '')
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to load Viber Sales EOD report.',
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    void window.api.viberSales
      .load({ businessDate })
      .then((res) => {
        if (!active) return
        if (!res.success) {
          setErrorMessage(res.message || 'Unable to load Viber Sales EOD report.')
          return
        }
        setErrorMessage('')
        setReport(res)
        setManagerName(res.managerName ?? '')
        setRemarks(res.remarks ?? '')
      })
      .catch((error: unknown) => {
        if (!active) return
        setErrorMessage(
          error instanceof Error ? error.message : 'Unable to load Viber Sales EOD report.',
        )
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [businessDate])

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!report || report.isLocked) return

    const trimmedManager = managerName.trim()
    if (!trimmedManager) {
      setErrorMessage('Please enter the Manager name before submitting.')
      return
    }

    setSubmitting(true)
    setErrorMessage('')
    setFeedbackMessage('')
    try {
      const res = await window.api.viberSales.submit({
        businessDate,
        managerName: trimmedManager,
        remarks: remarks.trim(),
      })

      if (!res.success) {
        setErrorMessage(res.message || 'Unable to submit Viber Sales EOD report.')
        return
      }

      if (res.data) {
        setReport(res.data)
        setManagerName(res.data.managerName)
        setRemarks(res.data.remarks)
      }
      setFeedbackMessage(res.message)
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to submit Viber Sales EOD report.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  const metrics = report?.metrics
  const isLocked = Boolean(report?.isLocked)

  async function handleExportPng() {
    if (!report || !metrics) return
    setExportingPng(true)
    setErrorMessage('')
    setFeedbackMessage('')
    try {
      const pngDataUrl = renderViberSalesPngDataUrl({
        locationName: report.locationName,
        businessDate: report.businessDate,
        managerName: managerName.trim() || report.managerName,
        remarks,
        verifiedBy: report.verifiedBy,
        metrics,
      })

      const res = await window.api.viberSales.exportPng({
        locationName: report.locationName,
        businessDate: report.businessDate,
        pngDataUrl,
      })

      if (res.canceled) return
      if (!res.success) {
        setErrorMessage(res.message || 'Unable to export Viber Sales PNG.')
        return
      }
      setFeedbackMessage(res.message)
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to export Viber Sales PNG.',
      )
    } finally {
      setExportingPng(false)
    }
  }

  function renderStatusBadge() {
    if (!report) return null
    if (report.status === 'Verified') {
      return (
        <span className="vs-pill vs-pill-verified">
          <CheckCircle2 size={13} />
          Verified &amp; Locked
        </span>
      )
    }
    if (report.status === 'Pending') {
      return (
        <span className="vs-pill vs-pill-pending">
          <Clock size={13} />
          Pending Verification
        </span>
      )
    }
    return <span className="vs-pill vs-pill-draft">Draft (Not Submitted)</span>
  }

  function renderSyncBadge() {
    if (!report || report.syncStatus === 'not_submitted') return null
    if (report.syncStatus === 'synced') {
      return (
        <span className="vs-pill vs-pill-sync-ok">
          <CloudCheck size={13} />
          Synced to HQ
        </span>
      )
    }
    if (report.syncStatus === 'error') {
      return (
        <span className="vs-pill vs-pill-sync-err" title={report.syncError ?? undefined}>
          <CloudOff size={13} />
          HQ Sync Pending (Retry Queued)
        </span>
      )
    }
    return (
      <span className="vs-pill vs-pill-sync-warn">
        <CloudOff size={13} />
        Pending HQ Sync
      </span>
    )
  }

  return (
    <div className="vs-workspace">
      {/* Top Toolbar */}
      <section className="vs-toolbar" aria-label="Viber Sales EOD Controls">
        <div className="vs-title-block">
          <div className="vs-store-heading">
            <h2 className="vs-store-title">
              {report?.locationName || 'Store'}: {formatHeadingDate(businessDate)}
            </h2>
          </div>
          <div className="vs-meta-pills">
            {renderStatusBadge()}
            {renderSyncBadge()}
            {report?.submittedAt && (
              <span className="small text-secondary">
                Submitted: {report.submittedAt}
              </span>
            )}
          </div>
        </div>

        <div className="vs-controls">
          <label className="vs-date-field" aria-label="Business date">
            <CalendarDays size={15} />
            <input
              type="date"
              value={businessDate}
              onChange={(e) => {
                if (e.target.value && e.target.value !== businessDate) {
                  setLoading(true)
                  setFeedbackMessage('')
                  setErrorMessage('')
                  setBusinessDate(e.target.value)
                }
              }}
              disabled={loading || submitting}
            />
          </label>
          <button
            type="button"
            className="btn btn-outline-secondary btn-sm d-inline-flex align-items-center gap-2"
            onClick={() => void loadReport(businessDate)}
            disabled={loading || submitting || exportingPng}
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm d-inline-flex align-items-center gap-2"
            onClick={() => void handleExportPng()}
            disabled={!metrics || loading || submitting || exportingPng}
          >
            <ImageDown size={14} />
            <span>{exportingPng ? 'Exporting…' : 'Export PNG'}</span>
          </button>
        </div>
      </section>

      {/* Alerts & Banners */}
      {errorMessage && (
        <div className="vs-banner vs-banner-error" role="alert">
          <AlertTriangle size={16} className="flex-shrink-0 mt-1" />
          <div>{errorMessage}</div>
        </div>
      )}

      {feedbackMessage && (
        <div className="vs-banner vs-banner-success" role="status">
          <CheckCircle2 size={16} className="flex-shrink-0 mt-1" />
          <div>{feedbackMessage}</div>
        </div>
      )}

      {isLocked && report && (
        <div className="vs-banner vs-banner-locked" role="status">
          <Lock size={16} className="flex-shrink-0 mt-1" />
          <div>
            <strong>Verified &amp; Locked.</strong> This EOD report was verified on HQ
            {report.verifiedBy ? ` by ${report.verifiedBy}` : ''}
            {report.verifiedAt ? ` on ${report.verifiedAt}` : ''}. Values shown are the locked verified snapshot.
          </div>
        </div>
      )}

      {report && report.warnings.length > 0 && (
        <div className="vs-banner vs-banner-warning" role="alert">
          <AlertTriangle size={16} className="flex-shrink-0 mt-1" />
          <div className="d-flex flex-column gap-1">
            {report.warnings.map((warn, idx) => (
              <div key={idx}>{warn}</div>
            ))}
          </div>
        </div>
      )}

      {loading && !metrics ? (
        <div className="vs-loading-state" role="status">
          <div className="spinner-border text-primary" aria-hidden="true" />
          <span>Loading End-of-Day Viber Sales breakdown…</span>
        </div>
      ) : metrics ? (
        <>
          {/* Primary Sales & Manpower KPI Strip */}
          <section className="vs-ledger-strip" aria-label="Sales and Manpower KPIs">
            <div className="vs-ledger-cell">
              <span className="vs-ledger-label">Net Sales</span>
              <span className="vs-ledger-value">{fmtAmount(metrics.sales.netSales)}</span>
              <span className="vs-ledger-sub">
                <span className="vs-pct-tag">{fmtPct(metrics.sales.achievePct)}</span>
                <span>Target {fmtAmount(metrics.sales.targetNetSales)}</span>
              </span>
            </div>

            <div className="vs-ledger-cell">
              <span className="vs-ledger-label">Cum (MTD)</span>
              <span className="vs-ledger-value">{fmtAmount(metrics.sales.cumNetSales)}</span>
              <span className="vs-ledger-sub">
                <span className="vs-pct-tag">{fmtPct(metrics.sales.cumAchievePct)}</span>
                <span>Mo. Target {fmtAmount(metrics.sales.monthlyTargetNetSales)}</span>
              </span>
            </div>

            <div className="vs-ledger-cell">
              <span className="vs-ledger-label">CC</span>
              <span className="vs-ledger-value">{fmtQty(metrics.sales.customerCount, 0)}</span>
              <span className="vs-ledger-sub">Customer Count</span>
            </div>

            <div className="vs-ledger-cell">
              <span className="vs-ledger-label">APC</span>
              <span className="vs-ledger-value">{fmtAmount(metrics.sales.apc)}</span>
              <span className="vs-ledger-sub">Average Per Check</span>
            </div>

            <div className="vs-ledger-cell">
              <span className="vs-ledger-label">MH</span>
              <span className="vs-ledger-value">
                {fmtQty(metrics.manpower.manHours)}
                <span className="vs-unit">hrs</span>
              </span>
              <span className="vs-ledger-sub">Manpower Budget</span>
            </div>

            <div className="vs-ledger-cell">
              <span className="vs-ledger-label">CS</span>
              <span className="vs-ledger-value">{fmtAmount(metrics.manpower.costOfStaff)}</span>
              <span className="vs-ledger-sub">
                <span className="vs-pct-tag">{fmtPct(metrics.manpower.csPct)}</span>
                <span>Cost of Staff</span>
              </span>
            </div>
          </section>

          {/* Main Breakdown Grid */}
          <div className="vs-grid">
            {/* MSR Categories + Discounts */}
            <div className="d-flex flex-column gap-3">
              <section className="vs-card" aria-label="Discounts">
                <header className="vs-card-header">
                  <h3 className="vs-card-title">
                    <Percent size={15} />
                    Discounts
                  </h3>
                  <span className="vs-card-subtitle">Transactions &amp; Amount</span>
                </header>
                <table className="vs-table">
                  <thead>
                    <tr>
                      <th scope="col">Discount Type</th>
                      <th scope="col" className="vs-num">Qty</th>
                      <th scope="col" className="vs-num">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <th scope="row">Senior Citizen Disc</th>
                      <td className="vs-num">
                        {fmtQty(metrics.discounts.scQty, 0)}
                        <span className="vs-unit">trans</span>
                      </td>
                      <td className="vs-num">{fmtAmount(metrics.discounts.scAmt)}</td>
                    </tr>
                    <tr>
                      <th scope="row">PWD Disc</th>
                      <td className="vs-num">
                        {fmtQty(metrics.discounts.pwdQty, 0)}
                        <span className="vs-unit">trans</span>
                      </td>
                      <td className="vs-num">{fmtAmount(metrics.discounts.pwdAmt)}</td>
                    </tr>
                    <tr>
                      <th scope="row">
                        Other Disc
                        <div className="small text-secondary fw-normal">
                          Emp. Discount, National Athlete, Solo Parent
                        </div>
                      </th>
                      <td className="vs-num">
                        {fmtQty(metrics.discounts.empQty, 0)}
                        <span className="vs-unit">trans</span>
                      </td>
                      <td className="vs-num">{fmtAmount(metrics.discounts.empAmt)}</td>
                    </tr>
                  </tbody>
                </table>
              </section>

              <section className="vs-card" aria-label="MSR Category Sales">
                <header className="vs-card-header">
                  <h3 className="vs-card-title">
                    <ShoppingBag size={15} />
                    MSR Category Sales
                  </h3>
                  <span className="vs-card-subtitle">Actual Qty &amp; Net Sales</span>
                </header>
                <table className="vs-table">
                  <thead>
                    <tr>
                      <th scope="col">Category</th>
                      <th scope="col" className="vs-num">Actual Qty</th>
                      <th scope="col" className="vs-num">Net Sales</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <th scope="row">Donut</th>
                      <td className="vs-num">
                        {fmtQty(metrics.msrCategories.donutQty)}
                        <span className="vs-unit">pcs</span>
                      </td>
                      <td className="vs-num">{fmtAmount(metrics.msrCategories.donutAmt)}</td>
                    </tr>
                    <tr>
                      <th scope="row">Beverage</th>
                      <td className="vs-num">
                        {fmtQty(metrics.msrCategories.beverageQty)}
                        <span className="vs-unit">cups</span>
                      </td>
                      <td className="vs-num">{fmtAmount(metrics.msrCategories.beverageAmt)}</td>
                    </tr>
                    <tr>
                      <th scope="row">JPops</th>
                      <td className="vs-num">
                        {fmtQty(metrics.msrCategories.jpopsQty)}
                        <span className="vs-unit">boxes</span>
                      </td>
                      <td className="vs-num">{fmtAmount(metrics.msrCategories.jpopsAmt)}</td>
                    </tr>
                    <tr>
                      <th scope="row">JClub</th>
                      <td className="vs-num">
                        {fmtQty(metrics.msrCategories.jclubQty)}
                        <span className="vs-unit">pcs</span>
                      </td>
                      <td className="vs-num">{fmtAmount(metrics.msrCategories.jclubAmt)}</td>
                    </tr>
                    <tr>
                      <th scope="row">Pastry</th>
                      <td className="vs-num">
                        {fmtQty(metrics.msrCategories.pastryQty)}
                        <span className="vs-unit">pcs</span>
                      </td>
                      <td className="vs-num">{fmtAmount(metrics.msrCategories.pastryAmt)}</td>
                    </tr>
                    <tr>
                      <th scope="row">JCool</th>
                      <td className="vs-num">
                        {fmtQty(metrics.msrCategories.jcoolQty)}
                        <span className="vs-unit">cups</span>
                      </td>
                      <td className="vs-num">{fmtAmount(metrics.msrCategories.jcoolAmt)}</td>
                    </tr>
                  </tbody>
                </table>
              </section>

              <section className="vs-card" aria-label="Menu Item Highlights">
                <header className="vs-card-header">
                  <h3 className="vs-card-title">
                    <Sparkles size={15} />
                    Menu Item Highlights
                  </h3>
                  <span className="vs-card-subtitle">Menuitem Summary(Excl. FOC)</span>
                </header>
                <table className="vs-table">
                  <thead>
                    <tr>
                      <th scope="col">Item / Group</th>
                      <th scope="col" className="vs-num">Qty</th>
                      <th scope="col" className="vs-num">Net Sales</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <th scope="row">Family Treats</th>
                      <td className="vs-num">
                        {fmtQty(metrics.menuHighlights.familyTreatsQty)}
                        <span className="vs-unit">sets</span>
                      </td>
                      <td className="vs-num vs-muted">—</td>
                    </tr>
                    <tr>
                      <th scope="row">Hot Food</th>
                      <td className="vs-num">
                        {fmtQty(metrics.menuHighlights.hotFoodQty)}
                        <span className="vs-unit">orders</span>
                      </td>
                      <td className="vs-num vs-muted">—</td>
                    </tr>
                    <tr>
                      <th scope="row">Premium Donuts</th>
                      <td className="vs-num">
                        {fmtQty(metrics.menuHighlights.premiumDonutsQty)}
                        <span className="vs-unit">pcs</span>
                      </td>
                      <td className="vs-num vs-muted">—</td>
                    </tr>
                    <tr>
                      <th scope="row">Signature Drinks (20g)</th>
                      <td className="vs-num">
                        {fmtQty(metrics.menuHighlights.sigDrinks20gQty)}
                        <span className="vs-unit">pcs</span>
                      </td>
                      <td className="vs-num vs-muted">—</td>
                    </tr>
                    <tr>
                      <th scope="row">Signature Drinks (10g)</th>
                      <td className="vs-num">
                        {fmtQty(metrics.menuHighlights.sigDrinks10gQty)}
                        <span className="vs-unit">pcs</span>
                      </td>
                      <td className="vs-num vs-muted">—</td>
                    </tr>
                    <tr>
                      <th scope="row">Merchandise</th>
                      <td className="vs-num">
                        {fmtQty(metrics.menuHighlights.merchandiseQty)}
                        <span className="vs-unit">pcs</span>
                      </td>
                      <td className="vs-num">{fmtAmount(metrics.menuHighlights.merchandiseAmt)}</td>
                    </tr>
                    <tr>
                      <th scope="row">Eco Bag</th>
                      <td className="vs-num">
                        {fmtQty(metrics.menuHighlights.ecoBagQty)}
                        <span className="vs-unit">pcs</span>
                      </td>
                      <td className="vs-num">{fmtAmount(metrics.menuHighlights.ecoBagAmt)}</td>
                    </tr>
                  </tbody>
                </table>
              </section>

              <section className="vs-card" aria-label="Delivery and Channels">
                <header className="vs-card-header">
                  <h3 className="vs-card-title">
                    <Truck size={15} />
                    Delivery &amp; Channels
                  </h3>
                  <span className="vs-card-subtitle">Revenue Centers</span>
                </header>
                <table className="vs-table">
                  <thead>
                    <tr>
                      <th scope="col">Channel</th>
                      <th scope="col" className="vs-num">Qty</th>
                      <th scope="col" className="vs-num">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <th scope="row">Food Panda</th>
                      <td className="vs-num">
                        {fmtQty(metrics.channels.foodPandaQty, 0)}
                        <span className="vs-unit">trans</span>
                      </td>
                      <td className="vs-num">{fmtAmount(metrics.channels.foodPandaAmt)}</td>
                    </tr>
                    <tr>
                      <th scope="row">Grab</th>
                      <td className="vs-num">
                        {fmtQty(metrics.channels.grabQty, 0)}
                        <span className="vs-unit">trans</span>
                      </td>
                      <td className="vs-num">{fmtAmount(metrics.channels.grabAmt)}</td>
                    </tr>
                    <tr>
                      <th scope="row">Drive Thru</th>
                      <td className="vs-num">
                        {fmtQty(metrics.channels.driveThruQty, 0)}
                        <span className="vs-unit">trans</span>
                      </td>
                      <td className="vs-num">{fmtAmount(metrics.channels.driveThruAmt)}</td>
                    </tr>
                    <tr>
                      <th scope="row">SM Online</th>
                      <td className="vs-num">
                        {fmtQty(metrics.channels.smOnlineQty, 0)}
                        <span className="vs-unit">trans</span>
                      </td>
                      <td className="vs-num">{fmtAmount(metrics.channels.smOnlineAmt)}</td>
                    </tr>
                  </tbody>
                </table>
              </section>
            </div>

            {/* Right Column: Hourly Donut Summary, Percentage Allocation, Last 4 Hours */}
            <div className="d-flex flex-column gap-3">
              <section className="vs-card" aria-label="Donut Waste and Buffer Summary">
                <header className="vs-card-header">
                  <h3 className="vs-card-title">
                    <Trash2 size={15} />
                    Donut Waste &amp; Buffer Summary
                  </h3>
                  <span className="vs-card-subtitle">Hourly Sales Donut Summary</span>
                </header>
                <table className="vs-table">
                  <thead>
                    <tr>
                      <th scope="col">Metric</th>
                      <th scope="col" className="vs-num">Quantity</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="vs-section-divider">
                      <td colSpan={2}>Waste</td>
                    </tr>
                    <tr>
                      <th scope="row">WP (Waste Plain / Product)</th>
                      <td className="vs-num">
                        {fmtQty(metrics.donutWaste.wp)}
                        <span className="vs-unit">pcs</span>
                      </td>
                    </tr>
                    <tr>
                      <th scope="row">WT (Waste Topping)</th>
                      <td className="vs-num">
                        {fmtQty(metrics.donutWaste.wt)}
                        <span className="vs-unit">pcs</span>
                      </td>
                    </tr>
                    <tr>
                      <th scope="row">
                        Waste Dough
                        {metrics.donutWaste.wasteDoughGrams > 0 && (
                          <span className="small text-secondary ms-2">
                            ({fmtQty(metrics.donutWaste.wasteDoughGrams)} g ÷ 35)
                          </span>
                        )}
                      </th>
                      <td className="vs-num">
                        {fmtQty(metrics.donutWaste.wasteDoughPcs)}
                        <span className="vs-unit">pcs</span>
                      </td>
                    </tr>
                    <tr>
                      <th scope="row">Raw Waste</th>
                      <td className="vs-num">
                        {fmtQty(metrics.donutWaste.rawWaste)}
                        <span className="vs-unit">pcs</span>
                      </td>
                    </tr>
                    <tr>
                      <th scope="row">WFrozen Dough</th>
                      <td className="vs-num">
                        {fmtQty(metrics.donutWaste.wFrozenDough)}
                        <span className="vs-unit">pcs</span>
                      </td>
                    </tr>
                    <tr className="vs-section-divider">
                      <td colSpan={2}>Buffer &amp; Staff Meal</td>
                    </tr>
                    <tr>
                      <th scope="row">WE (Waste Estimate)</th>
                      <td className="vs-num">
                        {fmtQty(metrics.donutWaste.we)}
                        <span className="vs-unit">pcs</span>
                      </td>
                    </tr>
                    <tr>
                      <th scope="row">WPL (Waste Plain)</th>
                      <td className="vs-num">
                        {fmtQty(metrics.donutWaste.wpl)}
                        <span className="vs-unit">pcs</span>
                      </td>
                    </tr>
                    <tr>
                      <th scope="row">WS (Waste Sales)</th>
                      <td className="vs-num">
                        {fmtQty(metrics.donutWaste.ws)}
                        <span className="vs-unit">pcs</span>
                      </td>
                    </tr>
                    <tr>
                      <th scope="row">WJPops (Waste JPops)</th>
                      <td className="vs-num">
                        {fmtQty(metrics.donutWaste.wJpopsBoxes)}
                        <span className="vs-unit">boxes</span>
                      </td>
                    </tr>
                    <tr>
                      <th scope="row">Staff Meal</th>
                      <td className="vs-num">
                        {fmtQty(metrics.donutWaste.staffMealPcs)}
                        <span className="vs-unit">pcs</span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </section>

              <section className="vs-card" aria-label="Percentage Allocation">
                <header className="vs-card-header">
                  <h3 className="vs-card-title">
                    <PieChart size={15} />
                    Percentage Allocation
                  </h3>
                  <span className="vs-card-subtitle">Total &amp; % of Produced</span>
                </header>
                <table className="vs-table">
                  <thead>
                    <tr>
                      <th scope="col">Allocation</th>
                      <th scope="col" className="vs-num">Total</th>
                      <th scope="col" className="vs-num">Allocation %</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <th scope="row">Sold</th>
                      <td className="vs-num">
                        {fmtQty(metrics.allocation.soldQty)}
                        <span className="vs-unit">pcs</span>
                      </td>
                      <td className="vs-num">{fmtPct(metrics.allocation.soldPct)}</td>
                    </tr>
                    <tr>
                      <th scope="row">FOC</th>
                      <td className="vs-num">
                        {fmtQty(metrics.allocation.focQty)}
                        <span className="vs-unit">pcs</span>
                      </td>
                      <td className="vs-num">{fmtPct(metrics.allocation.focPct)}</td>
                    </tr>
                    <tr>
                      <th scope="row">Waste</th>
                      <td className="vs-num">
                        {fmtQty(metrics.allocation.wasteQty)}
                        <span className="vs-unit">pcs</span>
                      </td>
                      <td className="vs-num">{fmtPct(metrics.allocation.wastePct)}</td>
                    </tr>
                    <tr>
                      <th scope="row">Buffer</th>
                      <td className="vs-num">
                        {fmtQty(metrics.allocation.bufferQty)}
                        <span className="vs-unit">pcs</span>
                      </td>
                      <td className="vs-num">{fmtPct(metrics.allocation.bufferPct)}</td>
                    </tr>
                    <tr>
                      <th scope="row">Variance</th>
                      <td className="vs-num">
                        {fmtQty(metrics.allocation.varianceQty)}
                        <span className="vs-unit">pcs</span>
                      </td>
                      <td className="vs-num">{fmtPct(metrics.allocation.variancePct)}</td>
                    </tr>
                    <tr>
                      <th scope="row">Transfer</th>
                      <td className="vs-num">
                        {fmtQty(metrics.allocation.transferQty)}
                        <span className="vs-unit">pcs</span>
                      </td>
                      <td className="vs-num">{fmtPct(metrics.allocation.transferPct)}</td>
                    </tr>
                    <tr className="vs-row-highlight">
                      <th scope="row">Produced</th>
                      <td className="vs-num">
                        {fmtQty(metrics.allocation.producedQty)}
                        <span className="vs-unit">pcs</span>
                      </td>
                      <td className="vs-num">
                        {metrics.allocation.producedQty > 0 ? '100.00%' : '0.00%'}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </section>

              <section className="vs-card" aria-label="Last 4 Hours Sold Donuts">
                <header className="vs-card-header">
                  <h3 className="vs-card-title">
                    <Clock size={15} />
                    Last 4 Hours Sold Donuts
                  </h3>
                  <span className="vs-card-subtitle">Ring / Shell eq. (MSSD)</span>
                </header>
                <table className="vs-table">
                  <thead>
                    <tr>
                      <th scope="col">Hour</th>
                      <th scope="col" className="vs-num">Ring</th>
                      <th scope="col" className="vs-num">Shell eq.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {metrics.lastFourHours.length > 0 ? (
                      metrics.lastFourHours.map((slot) => (
                        <tr key={slot.hourLabel}>
                          <th scope="row">{slot.hourLabel}</th>
                          <td className="vs-num">
                            {fmtQty(slot.ringQty)}
                            <span className="vs-unit">pcs</span>
                          </td>
                          <td className="vs-num">
                            {fmtQty(slot.shellQty)}
                            <span className="vs-unit">pcs</span>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={3} className="vs-empty-cell">
                          No hourly donut sales recorded for this date yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
                <div className="vs-last-tx-row">
                  <span className="vs-last-tx-label">
                    <Clock size={15} />
                    Last Transaction
                  </span>
                  <span className="vs-last-tx-value">
                    {metrics.lastTransactionTime || '—'}
                  </span>
                </div>
              </section>
            </div>
          </div>

          {/* Manager Sign-off & HQ Verification Card */}
          <section className="vs-card" aria-label="Manager Sign-off and Verification">
            <header className="vs-card-header">
              <h3 className="vs-card-title">
                <UserCheck size={15} />
                Manager Sign-off &amp; HQ Verification
              </h3>
              <span className="vs-card-subtitle">
                {isLocked ? 'Locked by HQ Verification' : 'Submit EOD as Pending for HQ Verification'}
              </span>
            </header>

            <form className="vs-signoff-body" onSubmit={(e) => void handleSubmit(e)}>
              <div>
                <label className="vs-label" htmlFor="vs-manager-input">
                  Manager
                </label>
                <input
                  id="vs-manager-input"
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="Enter Duty Manager full name"
                  value={managerName}
                  maxLength={120}
                  disabled={isLocked || submitting}
                  onChange={(e) => setManagerName(e.target.value)}
                  required
                />
              </div>

              <div>
                <span className="vs-label">Verified By</span>
                <div className="vs-verified-box">
                  <span>
                    {report?.verifiedBy ? (
                      <strong>{report.verifiedBy}</strong>
                    ) : (
                      <span className="text-secondary">
                        {report?.status === 'Pending'
                          ? 'Awaiting HQ / Web verification'
                          : 'Not yet submitted'}
                      </span>
                    )}
                  </span>
                  {report?.verifiedAt && (
                    <span className="small text-secondary">{report.verifiedAt}</span>
                  )}
                </div>
              </div>

              <div className="vs-field-full">
                <label className="vs-label" htmlFor="vs-remarks-input">
                  Remarks
                </label>
                <textarea
                  id="vs-remarks-input"
                  className="form-control form-control-sm"
                  rows={3}
                  maxLength={1000}
                  placeholder="Optional EOD remarks (e.g., promo highlights, machine downtime, store notes)…"
                  value={remarks}
                  disabled={isLocked || submitting}
                  onChange={(e) => setRemarks(e.target.value)}
                />
              </div>

              <div className="vs-signoff-actions">
                <span className="vs-submit-hint">
                  {isLocked
                    ? 'This EOD report is verified and locked. No further changes can be submitted from Desktop.'
                    : report?.status === 'Pending'
                      ? 'You may refresh live figures and update your submission until HQ verifies this report.'
                      : 'Submitting saves this EOD snapshot locally and syncs it to HQ as Pending Verification.'}
                </span>

                <button
                  type="submit"
                  className="btn btn-primary btn-sm d-inline-flex align-items-center gap-2 px-3 py-2 fw-semibold"
                  disabled={isLocked || submitting || loading}
                >
                  {isLocked ? (
                    <>
                      <Lock size={14} />
                      <span>Verified &amp; Locked</span>
                    </>
                  ) : submitting ? (
                    <>
                      <RefreshCw size={14} className="spin" />
                      <span>Submitting…</span>
                    </>
                  ) : (
                    <>
                      <Send size={14} />
                      <span>
                        {report?.status === 'Pending' ? 'Update EOD Submission' : 'Submit EOD Report'}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </section>
        </>
      ) : null}
    </div>
  )
}
