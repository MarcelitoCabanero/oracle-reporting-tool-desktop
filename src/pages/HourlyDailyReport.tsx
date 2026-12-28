import {
  AlertCircle,
  ArrowRightLeft,
  Check,
} from 'lucide-react'
import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

import {
  bufferJpopsConversionFactor,
  manualFieldLabels,
  manualInputsFromDatabase,
  manualInputsToDatabase,
  readManualSummaryInputs,
} from './hourlySummaryInputs'
import type {
  ManualFieldKey,
  ManualSummaryInputs,
} from './hourlySummaryInputs'

import './HourlyDailyReport.css'

type HourlyDailyReportData = Awaited<
  ReturnType<typeof window.api.hourlySales.getDailyReport>
>

interface HourlyDailyReportProps {
  report: HourlyDailyReportData
}

function quantity(value: number) {
  return value.toLocaleString('en-PH', {
    maximumFractionDigits: 2,
  })
}

function percent(value: number) {
  return `${(value * 100).toFixed(2)}%`
}

function roundAwayFromZero(value: number) {
  return Math.sign(value) * Math.floor(Math.abs(value) + 0.5)
}

const jpopsProduceConversionFactor = (56 * 7) / 35

function jpopsTrayCount(shellConversion: number) {
  return Math.round(shellConversion / jpopsProduceConversionFactor)
}

function batchCount(ring: number, shell: number) {
  return Math.ceil((ring + shell) / 240)
}

function dailyBatchCount(report: HourlyDailyReportData) {
  return batchCount(report.retardingProduced.ring, report.retardingProduced.shell) +
    report.rows.reduce((total, row) => total + batchCount(row.produced.ring, row.produced.shell), 0)
}

function dailyBatchOutput(report: HourlyDailyReportData) {
  return dailyBatchCount(report) * 248
}

type ComparisonCategory = 'ring' | 'shell' | 'jpops'

const comparisonCategories: { key: ComparisonCategory; label: string }[] = [
  { key: 'ring', label: 'Ring' },
  { key: 'shell', label: 'Shell' },
  { key: 'jpops', label: 'JPops' },
]

function normalizeHourRange(value: string) {
  return value
    .trim()
    .toUpperCase()
    .replace(/NN/g, 'PM')
    .replace(/[\s–—-]+/g, '')
}

function getHourRangeOrder(value: string) {
  const startTime = value
    .trim()
    .toUpperCase()
    .replace(/NN/g, 'PM')
    .split(/\s*[–—-]\s*/)[0]
  const match = startTime?.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/)

  if (!match) return Number.MAX_SAFE_INTEGER

  const hour = Number(match[1])
  const minute = Number(match[2])
  if (hour < 1 || hour > 12 || minute > 59) return Number.MAX_SAFE_INTEGER

  return ((hour % 12) + (match[3] === 'PM' ? 12 : 0)) * 60 + minute
}

function HourlyPosComparison({ report }: HourlyDailyReportProps) {
  const [category, setCategory] = useState<ComparisonCategory>('ring')
  const posSalesByHour = new Map<string, number>()

  for (const sale of report.posSales ?? []) {
    const key = normalizeHourRange(sale.hourRange)
    const sold = category === 'shell'
      ? sale.shellSold + sale.jclubSold
      : sale[`${category}Sold`]
    posSalesByHour.set(
      key,
      (posSalesByHour.get(key) ?? 0) + sold,
    )
  }

  const rows = report.rows.map((row) => {
    const processWaste =
      row.proofingWaste[category] +
      row.fryingWaste[category] +
      row.toppingWaste[category]

    return {
      hourRange: row.hourRange,
      produced: row.produced[category],
      sold: posSalesByHour.get(normalizeHourRange(row.hourRange)) ?? 0,
      waste: processWaste,
    }
  }).filter((row) => row.produced > 0 || row.sold > 0 || row.waste > 0)
  const maxValue = Math.max(
    1,
    ...rows.flatMap((row) => [row.produced, row.sold, row.waste]),
  )
  const categoryLabel = comparisonCategories.find((item) => item.key === category)?.label ?? category

  function renderQuantityCell(value: number, label: string) {
    return (
      <td>
        <div className="hourly-pos-comparison-value">
          <span>{quantity(value)}</span>
          <span className="hourly-pos-comparison-track" aria-hidden="true">
            <span
              className={`hourly-pos-comparison-bar ${label}`}
              style={{ width: `${(value / maxValue) * 100}%` }}
            />
          </span>
        </div>
      </td>
    )
  }

  return (
    <section className="hourly-pos-comparison" aria-label="Hourly POS sales, production, and waste comparison">
      <div className="hourly-pos-comparison-heading">
        <div>
          <h2>POS sold vs production &amp; waste</h2>
          <p>
            {categoryLabel} quantities by hour · POS actuals compared with hourly production and recorded process waste
          </p>
        </div>
        <div className="hourly-pos-comparison-categories" role="group" aria-label="Product category">
          {comparisonCategories.map((item) => (
            <button
              key={item.key}
              type="button"
              aria-pressed={category === item.key}
              className={category === item.key ? 'active' : ''}
              onClick={() => setCategory(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="hourly-pos-comparison-scroll">
        <table className="hourly-pos-comparison-table">
          <thead>
            <tr>
              <th scope="col">Hour</th>
              <th scope="col">Produced</th>
              <th scope="col">POS sold</th>
              <th scope="col">Process waste</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.hourRange}>
                <th scope="row">{row.hourRange}</th>
                {renderQuantityCell(row.produced, 'produced')}
                {renderQuantityCell(row.sold, 'sold')}
                {renderQuantityCell(row.waste, 'waste')}
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={4} className="hourly-pos-comparison-empty">
                  No {categoryLabel.toLowerCase()} production, POS sales, or process waste recorded for this date.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="hourly-pos-comparison-note">
        Bars use a shared scale for the selected product. Hours with no activity are hidden. Shell POS sales include J.Club. JPops POS sales show raw counts; production and waste may use shell-equivalent quantities.
      </p>
    </section>
  )
}

interface SummaryQuantities {
  ring: number | null
  shell: number | null
  total: number | null
}

interface SummaryLine {
  label: string
  quantities: SummaryQuantities
  percentage?: number | null
  kind?: 'subtotal' | 'emphasis'
  manualKey?: ManualFieldKey
  posSalesKey?: 'jclubSold' | 'jpopsSold'
}

interface HourlyPercentageAllocation {
  sold: number
  foc: number
  waste: number
  buffer: number
  variance: number
  transfer: number
  produced: number
}

function addQuantities(
  left: HourlyDailyReportData['summary']['produced'],
  right: HourlyDailyReportData['summary']['produced'],
) {
  return {
    ring: left.ring + right.ring,
    shell: left.shell + right.shell,
    jpops: left.jpops + right.jpops,
    total: left.total + right.total,
  }
}

const manuallyEnteredBufferKeys: ManualFieldKey[] = ['bufferWe', 'bufferWpl', 'bufferWs']

export function HourlyProductionSummary({ reports }: { reports: HourlyDailyReportData[] }) {
  const orderedReports = useMemo(
    () => [...reports].sort((first, second) => first.businessDate.localeCompare(second.businessDate)),
    [reports],
  )
  const firstReport = orderedReports[0]!
  const lastReport = orderedReports[orderedReports.length - 1]!
  const dateRange = orderedReports.length === 1
    ? firstReport.businessDate
    : `${firstReport.businessDate} – ${lastReport.businessDate}`
  const storageDate = orderedReports.length === 1
    ? firstReport.businessDate
    : `${firstReport.businessDate}..${lastReport.businessDate}`
  const storageKey = `hourly-sales-summary:${firstReport.locationName}:${storageDate}`
  const [storedInputs, setStoredInputs] = useState(() => readManualSummaryInputs(storageKey, orderedReports))
  const [loadedStorageKey, setLoadedStorageKey] = useState<string | null>(null)
  const databaseLoaded = loadedStorageKey === storageKey
  const [inputsEdited, setInputsEdited] = useState(false)
  const [syncMessage, setSyncMessage] = useState('')
  const editVersion = useRef(0)
  const manualInputs = storedInputs.values
  const manualError = storedInputs.error

  useEffect(() => {
    let active = true
    void window.api.hourlySales.getSummaryInput({
      dateFrom: firstReport.businessDate,
      dateTo: lastReport.businessDate,
      locationName: firstReport.locationName,
    }).then(async (saved) => {
      if (!active) return
      if (saved.found) {
        const values = manualInputsFromDatabase(saved.values)
        setStoredInputs({ values, error: '' })
        try { window.localStorage.setItem(storageKey, JSON.stringify(values)) } catch { /* database remains the saved copy */ }
      } else {
        const legacy = readManualSummaryInputs(storageKey, orderedReports)
        setStoredInputs(legacy)
        const hasLegacyValues = (Object.keys(manualFieldLabels) as ManualFieldKey[]).some((field) => {
          const parts = legacy.values[field]
          return parts.ring !== '' || parts.shell !== ''
        })
        if (hasLegacyValues) {
          try {
            const error = await window.api.hourlySales.saveSummaryInput({
              dateFrom: firstReport.businessDate,
              dateTo: lastReport.businessDate,
              locationName: firstReport.locationName,
              values: manualInputsToDatabase(legacy.values),
            })
            if (active && error) setSyncMessage(`Saved locally; OracleDB sync is pending: ${error}`)
          } catch (error) {
            if (active) setStoredInputs({ ...legacy, error: error instanceof Error ? error.message : 'Unable to migrate saved inputs to the database.' })
          }
        }
      }
      if (active) setLoadedStorageKey(storageKey)
    }).catch((error: unknown) => {
      if (active) {
        setStoredInputs((current) => ({ ...current, error: error instanceof Error ? error.message : 'Unable to load Donut Summary inputs from CheckPostingDB.' }))
        setLoadedStorageKey(storageKey)
      }
    })
    return () => { active = false }
  }, [firstReport.businessDate, firstReport.locationName, lastReport.businessDate, orderedReports, storageKey])

  useEffect(() => {
    if (!databaseLoaded || !inputsEdited) return
    const version = editVersion.current
    const timer = window.setTimeout(() => {
      void window.api.hourlySales.saveSummaryInput({
        dateFrom: firstReport.businessDate,
        dateTo: lastReport.businessDate,
        locationName: firstReport.locationName,
        values: manualInputsToDatabase(manualInputs),
      }).then((error) => {
        setSyncMessage(error ? `Saved locally; OracleDB sync is pending: ${error}` : 'Donut Summary inputs saved and synced.')
        setStoredInputs((current) => ({ ...current, error: error ?? '' }))
        try { window.localStorage.setItem(storageKey, JSON.stringify(manualInputs)) } catch { /* database is authoritative */ }
        if (editVersion.current === version) setInputsEdited(false)
      }).catch((error: unknown) => {
        setSyncMessage('Unable to save Donut Summary inputs to CheckPostingDB.')
        setStoredInputs((current) => ({ ...current, error: error instanceof Error ? error.message : 'Unable to save Donut Summary inputs.' }))
      })
    }, 450)
    return () => window.clearTimeout(timer)
  }, [databaseLoaded, firstReport.businessDate, firstReport.locationName, inputsEdited, lastReport.businessDate, manualInputs, storageKey])
  const rangeSummary = orderedReports.reduce((total, report) => ({
    produced: addQuantities(total.produced, report.summary.produced),
    received: addQuantities(total.received, report.summary.received),
    sold: addQuantities(total.sold, report.summary.sold),
    transferred: addQuantities(total.transferred, report.summary.transferred),
    netProducedSales: addQuantities(total.netProducedSales, report.summary.netProducedSales),
    variance: addQuantities(total.variance, report.summary.variance),
    tolerableVariance: total.tolerableVariance + report.summary.tolerableVariance,
    proofingWaste: addQuantities(total.proofingWaste, report.summary.proofingWaste),
    fryingWaste: addQuantities(total.fryingWaste, report.summary.fryingWaste),
    toppingWaste: addQuantities(total.toppingWaste, report.summary.toppingWaste),
    totalWaste: addQuantities(total.totalWaste, report.summary.totalWaste),
    tolerableWaste: total.tolerableWaste + report.summary.tolerableWaste,
    excessWaste: total.excessWaste + report.summary.excessWaste,
    excessWasteEquivalent: total.excessWasteEquivalent + report.summary.excessWasteEquivalent,
    endingInventory: report.summary.endingInventory,
    salesAllocation: 0,
    wasteAllocation: 0,
    varianceAllocation: 0,
  }), {
    produced: { ring: 0, shell: 0, jpops: 0, total: 0 },
    received: { ring: 0, shell: 0, jpops: 0, total: 0 },
    sold: { ring: 0, shell: 0, jpops: 0, total: 0 },
    transferred: { ring: 0, shell: 0, jpops: 0, total: 0 },
    netProducedSales: { ring: 0, shell: 0, jpops: 0, total: 0 },
    variance: { ring: 0, shell: 0, jpops: 0, total: 0 },
    tolerableVariance: 0,
    proofingWaste: { ring: 0, shell: 0, jpops: 0, total: 0 },
    fryingWaste: { ring: 0, shell: 0, jpops: 0, total: 0 },
    toppingWaste: { ring: 0, shell: 0, jpops: 0, total: 0 },
    totalWaste: { ring: 0, shell: 0, jpops: 0, total: 0 },
    tolerableWaste: 0,
    excessWaste: 0,
    excessWasteEquivalent: 0,
    endingInventory: firstReport.summary.endingInventory,
    salesAllocation: 0,
    wasteAllocation: 0,
    varianceAllocation: 0,
  })
  rangeSummary.salesAllocation = rangeSummary.produced.total === 0 ? 0 : rangeSummary.netProducedSales.total / rangeSummary.produced.total
  rangeSummary.wasteAllocation = rangeSummary.produced.total === 0 ? 0 : rangeSummary.totalWaste.total / rangeSummary.produced.total
  rangeSummary.varianceAllocation = rangeSummary.produced.total === 0 ? 0 : rangeSummary.variance.total / rangeSummary.produced.total
  const report = {
    ...firstReport,
    businessDate: dateRange,
    summary: rangeSummary,
    posSales: orderedReports.flatMap((dailyReport) => dailyReport.posSales ?? []),
    posWaste: orderedReports.reduce((total, dailyReport) => ({
      ring: total.ring + (dailyReport.posWaste?.ring ?? 0),
      shell: total.shell + (dailyReport.posWaste?.shell ?? 0),
      jpops: total.jpops + (dailyReport.posWaste?.jpops ?? 0),
    }), { ring: 0, shell: 0, jpops: 0 }),
    posFoc: orderedReports.reduce((total, dailyReport) => ({
      ring: total.ring + (dailyReport.posFoc?.ring ?? 0),
      shell: total.shell + (dailyReport.posFoc?.shell ?? 0),
      jpops: total.jpops + (dailyReport.posFoc?.jpops ?? 0),
      jclub: total.jclub + (dailyReport.posFoc?.jclub ?? 0),
    }), { ring: 0, shell: 0, jpops: 0, jclub: 0 }),
  }

  function updateManualInput(
    field: ManualFieldKey,
    part: 'ring' | 'shell',
    value: string,
    bufferJpopsConverted = false,
  ) {
    const numericValue = value === '' ? null : Number(value)
    if (
      numericValue !== null &&
      (!Number.isFinite(numericValue) || numericValue < 0)
    ) {
      setStoredInputs((current) => ({
        ...current,
        error: 'Manual quantities must be zero or greater.',
      }))
      return
    }

    const updated: ManualSummaryInputs = {
      ...manualInputs,
      [field]: { ...manualInputs[field], [part]: value },
      bufferJpopsConverted: field === 'bufferJpops'
        ? bufferJpopsConverted
        : manualInputs.bufferJpopsConverted,
    }
    editVersion.current += 1
    setStoredInputs({ values: updated, error: '' })
    setInputsEdited(true)
    setSyncMessage('Saving Donut Summary inputs...')
  }

  function convertBufferJpops() {
    const enteredQuantity = manualValue('bufferJpops', 'shell')
    if (enteredQuantity === null || !Number.isFinite(enteredQuantity) || enteredQuantity < 0) {
      return
    }

    updateManualInput(
      'bufferJpops',
      'shell',
      String(Math.round(enteredQuantity * bufferJpopsConversionFactor)),
      true,
    )
  }

  function manualValue(key: ManualFieldKey, part: 'ring' | 'shell') {
    const value = manualInputs[key][part]
    return value === '' ? null : Number(value)
  }

  function manualTotal(key: ManualFieldKey) {
    const ring = manualValue(key, 'ring')
    const shell = manualValue(key, 'shell')
    return ring === null && shell === null ? null : (ring ?? 0) + (shell ?? 0)
  }

  const { summary } = report
  const batchResult = orderedReports.reduce((total, dailyReport) => total + dailyBatchOutput(dailyReport), 0)
  const posSales = report.posSales ?? []
  const posRingSold = posSales.reduce((total, row) => total + row.ringSold, 0)
  const posShellSold = posSales.reduce((total, row) => total + row.shellSold, 0)
  const posJclubSold = posSales.reduce((total, row) => total + row.jclubSold, 0)
  const posJpopsSold = posSales.reduce((total, row) => total + row.jpopsSold, 0)
  const posNetSoldRing = posRingSold - summary.received.ring
  const posNetSoldShell =
    posShellSold + posJclubSold + posJpopsSold - summary.received.shell - summary.received.jpops
  const posNetSoldTotal = posNetSoldRing + posNetSoldShell
  const quantities = (
    ring: number,
    shell: number,
    total: number,
  ): SummaryQuantities => ({ ring, shell, total })
  const unavailable: SummaryQuantities = { ring: null, shell: null, total: null }
  const manualFocKeys: ManualFieldKey[] = ['promotions', 'training', 'staffMeal']

  function sumManual(keys: ManualFieldKey[], part: 'ring' | 'shell'): number | null {
    const values = keys.map((key) => manualValue(key, part))
    return values.every((value) => value === null)
      ? null
      : values.reduce<number>((total, value) => total + (value ?? 0), 0)
  }

  const bufferJpopsValue = manualValue('bufferJpops', 'shell') ?? 0
  const bufferJpopsShell = manualInputs.bufferJpopsConverted
    ? bufferJpopsValue
    : Math.round(bufferJpopsValue * bufferJpopsConversionFactor)
  const bufferRing = sumManual(manuallyEnteredBufferKeys, 'ring') ?? 0
  const bufferShell = (sumManual(manuallyEnteredBufferKeys, 'shell') ?? 0) + bufferJpopsShell
  const bufferTotals = quantities(
    bufferRing,
    bufferShell,
    bufferRing + bufferShell,
  )
  const manualWasteRing =
    (manualValue('wasteDoughGrams', 'ring') ?? 0) +
    (manualValue('wasteFrozenDough', 'ring') ?? 0)
  const manualWasteShell =
    (manualValue('wasteDoughGrams', 'shell') ?? 0) +
    (manualValue('wasteFrozenDough', 'shell') ?? 0)
  const trackedWasteRing =
    summary.fryingWaste.ring + summary.toppingWaste.ring + summary.proofingWaste.ring + manualWasteRing
  const trackedWasteShell =
    summary.fryingWaste.shell + summary.fryingWaste.jpops +
    summary.toppingWaste.shell + summary.toppingWaste.jpops +
    summary.proofingWaste.shell + summary.proofingWaste.jpops + manualWasteShell
  const trackedWasteTotal = trackedWasteRing + trackedWasteShell
  const trackedExcessWaste = Math.max(0, trackedWasteTotal - summary.tolerableWaste)
  const trackedExcessWasteEquivalent = trackedExcessWaste * 27
  const focRing = (sumManual(manualFocKeys, 'ring') ?? 0) + report.posFoc.ring
  const focShell = (sumManual(manualFocKeys, 'shell') ?? 0) +
    report.posFoc.shell + report.posFoc.jpops + report.posFoc.jclub
  const transferredRing = summary.transferred.ring
  const transferredShell = summary.transferred.shell + summary.transferred.jpops
  const totalRing =
    posNetSoldRing +
    focRing +
    trackedWasteRing +
    (bufferTotals.ring ?? 0) +
    transferredRing
  const totalShell =
    posNetSoldShell +
    focShell +
    trackedWasteShell +
    (bufferTotals.shell ?? 0) +
    transferredShell
  const summaryRangeTotal = totalRing + totalShell
  const sections: { title: string; lines: SummaryLine[] }[] = [
    {
      title: 'SALES',
      lines: [
        {
          label: 'POS donuts sold',
          quantities: quantities(posRingSold, posShellSold, posRingSold + posShellSold),
        },
        {
          label: 'J.Club sold',
          quantities: { ring: null, shell: posJclubSold, total: posJclubSold },
          posSalesKey: 'jclubSold',
        },
        {
          label: 'J.Pops sold',
          quantities: { ring: null, shell: posJpopsSold, total: posJpopsSold },
          posSalesKey: 'jpopsSold',
        },
        { label: 'J.Pops KIT sold', quantities: unavailable },
        {
          label: 'Received donuts (less)',
          quantities: quantities(-summary.received.ring, -(summary.received.shell + summary.received.jpops), -summary.received.total),
        },
        {
          label: 'Total produced sold',
          quantities: quantities(posNetSoldRing, posNetSoldShell, posNetSoldTotal),
          kind: 'subtotal',
        },
      ],
    },
    {
      title: 'FOC',
      lines: [
        ...(['promotions', 'training', 'staffMeal'] as const).map((key) => ({
          label: manualFieldLabels[key],
          quantities: unavailable,
          manualKey: key,
        })),
        {
          label: 'FOC - Donuts',
          quantities: quantities(
            report.posFoc.ring,
            report.posFoc.shell,
            report.posFoc.ring + report.posFoc.shell,
          ),
        },
        {
          label: 'FOC - J.Pops',
          quantities: { ring: null, shell: report.posFoc.jpops, total: report.posFoc.jpops },
        },
        {
          label: 'FOC - J.Club',
          quantities: { ring: null, shell: report.posFoc.jclub, total: report.posFoc.jclub },
        },
        {
          label: 'Total free of charge',
          quantities: quantities(focRing, focShell, focRing + focShell),
          kind: 'subtotal',
        },
      ],
    },
    {
      title: 'WASTE',
      lines: [
        {
          label: 'WP',
          quantities: quantities(summary.fryingWaste.ring, summary.fryingWaste.shell + summary.fryingWaste.jpops, summary.fryingWaste.total),
        },
        {
          label: 'WT',
          quantities: quantities(summary.toppingWaste.ring, summary.toppingWaste.shell + summary.toppingWaste.jpops, summary.toppingWaste.total),
        },
        { label: manualFieldLabels.wasteDoughGrams, quantities: unavailable, manualKey: 'wasteDoughGrams' },
        {
          label: 'Raw Waste',
          quantities: quantities(summary.proofingWaste.ring, summary.proofingWaste.shell + summary.proofingWaste.jpops, summary.proofingWaste.total),
        },
        { label: manualFieldLabels.wasteFrozenDough, quantities: unavailable, manualKey: 'wasteFrozenDough' },
        {
          label: 'Total actual wastages (tracked)',
          quantities: quantities(trackedWasteRing, trackedWasteShell, trackedWasteTotal),
          kind: 'subtotal',
        },
      ],
    },
    {
      title: 'BUFFER',
      lines: [
        { label: manualFieldLabels.bufferWe, quantities: unavailable, manualKey: 'bufferWe' },
        { label: manualFieldLabels.bufferWpl, quantities: unavailable, manualKey: 'bufferWpl' },
        { label: manualFieldLabels.bufferWs, quantities: unavailable, manualKey: 'bufferWs' },
        { label: manualFieldLabels.bufferJpops, quantities: unavailable, manualKey: 'bufferJpops' },
        { label: 'Total buffer', quantities: bufferTotals, kind: 'subtotal' },
      ],
    },
    {
      title: 'TRANSFER',
      lines: [
        { label: 'Transferred to other stores', quantities: quantities(transferredRing, transferredShell, transferredRing + transferredShell) },
        { label: 'Total', quantities: quantities(totalRing, totalShell, summaryRangeTotal), kind: 'subtotal' },
      ],
    },
  ]
  const metrics: SummaryLine[] = [
    {
      label: 'Produced donuts',
      quantities: quantities(summary.produced.ring, summary.produced.shell + summary.produced.jpops, summary.produced.total),
      kind: 'emphasis',
    },
    {
      label: 'Variance (produced versus sold)',
      quantities: { ring: null, shell: null, total: summary.produced.total - summaryRangeTotal },
      kind: 'emphasis',
    },
    {
      label: 'Tolerable variance (3%)',
      quantities: { ring: null, shell: null, total: summary.produced.total * 0.03 },
    },
    {
      label: 'Efficiency of baker',
      quantities: unavailable,
      percentage: batchResult === 0 ? null : summary.produced.total / batchResult,
    },
    {
      label: 'Tolerable wastages (1%)',
      quantities: { ring: null, shell: null, total: summary.tolerableWaste },
    },
    {
      label: 'Total actual wastages',
      quantities: quantities(trackedWasteRing, trackedWasteShell, trackedWasteTotal),
    },
    {
      label: 'Excess wastages',
      quantities: { ring: null, shell: null, total: trackedExcessWaste },
    },
    {
      label: 'Excess waste equivalent (₱27 per piece)',
      quantities: { ring: null, shell: null, total: trackedExcessWasteEquivalent },
    },
  ]

  function display(value: number | null) {
    return value === null ? '—' : quantity(value)
  }

  function renderLine(line: SummaryLine) {
    const manual = line.manualKey
      ? {
        ring: manualValue(line.manualKey, 'ring'),
        shell: manualValue(line.manualKey, 'shell'),
        total: manualTotal(line.manualKey),
      }
      : null

    function renderManualInput(
      key: ManualFieldKey,
      part: 'ring' | 'shell',
      value: string,
      label: string,
    ) {
      return (
        <input
          aria-label={`${line.label} ${label}`}
          className="hourly-production-manual-input"
          type="number"
          min="0"
          step="any"
          disabled={!databaseLoaded}
          value={value}
          onChange={(event) => updateManualInput(key, part, event.target.value)}
        />
      )
    }

    function renderBufferJpopsInput() {
      const value = manualInputs.bufferJpops.shell
      return (
        <div>
          <div className="hourly-production-jpops-control">
            {renderManualInput('bufferJpops', 'shell', value, 'quantity')}
            <button
              className="hourly-production-jpops-convert"
              type="button"
              onClick={convertBufferJpops}
              disabled={
                !databaseLoaded ||
                manualInputs.bufferJpopsConverted ||
                value === '' ||
                !Number.isFinite(Number(value)) ||
                Number(value) < 0
              }
              aria-label={manualInputs.bufferJpopsConverted
                ? 'Waste JPops already converted to shell equivalent'
                : 'Convert Waste JPops quantity to shell equivalent'}
              title={manualInputs.bufferJpopsConverted
                ? 'Already converted; edit the quantity to convert it again'
                : 'Convert JPops to shell equivalent'}
            >
              {manualInputs.bufferJpopsConverted
                ? <Check size={15} aria-hidden="true" />
                : <ArrowRightLeft size={15} aria-hidden="true" />}
            </button>
          </div>
        </div>
      )
    }

    const posSalesValue = line.posSalesKey === 'jclubSold'
      ? posJclubSold
      : line.posSalesKey === 'jpopsSold'
        ? posJpopsSold
        : null

    return (
      <tr className={line.kind ? `hourly-production-summary-${line.kind}` : undefined} key={line.label}>
        <th scope="row">{line.label}</th>
        {line.posSalesKey ? (
          <>
            <td></td>
            <td>{quantity(posSalesValue ?? 0)}</td>
            <td>{quantity(posSalesValue ?? 0)}</td>
          </>
        ) : manual && line.manualKey === 'bufferJpops' ? (
          <>
            <td>—</td>
            <td className="hourly-production-jpops-cell">{renderBufferJpopsInput()}</td>
            <td>{display(manual.shell === null
              ? null
              : manualInputs.bufferJpopsConverted
                ? manual.shell
                : Math.round(manual.shell * bufferJpopsConversionFactor))}</td>
          </>
        ) : manual && line.manualKey ? (
          <>
            <td>{renderManualInput(line.manualKey, 'ring', manualInputs[line.manualKey].ring, 'Ring')}</td>
            <td>{renderManualInput(line.manualKey, 'shell', manualInputs[line.manualKey].shell, 'Shell')}</td>
            <td>{display(manual.total)}</td>
          </>
        ) : line.percentage !== undefined ? (
          <>
            <td>—</td>
            <td>—</td>
            <td>{line.percentage === null ? '—' : `${Math.round(line.percentage * 100)}%`}</td>
          </>
        ) : (
          <>
            <td>{display(line.quantities.ring)}</td>
            <td>{display(line.quantities.shell)}</td>
            <td>{display(line.quantities.total)}</td>
          </>
        )}
      </tr>
    )
  }

  return (
    <div className="hourly-production-summary-layout">
      <section className="hourly-production-summary" aria-label="Donut production summary">
      <div className="hourly-production-summary-heading">
        <div>
          <h2>Donut production summary</h2>
          <p>{report.locationName} · {dateRange}</p>
        </div>
        <span>Date-range summary · manual rows are saved per location and selected range</span>
      </div>
      <div className="hourly-production-summary-scroll">
        <table className="hourly-production-summary-table">
          <thead>
            <tr>
              <th scope="col">Category</th>
              <th scope="col">Ring</th>
              <th scope="col">Shell</th>
              <th scope="col">Total</th>
            </tr>
          </thead>
          {sections.map((section) => (
            <tbody key={section.title}>
              <tr className="hourly-production-summary-section">
                <th scope="rowgroup" colSpan={4}>{section.title}</th>
              </tr>
              {section.lines.map(renderLine)}
            </tbody>
          ))}
          <tbody className="hourly-production-summary-totals">
            {metrics.map(renderLine)}
          </tbody>
        </table>
      </div>
      </section>
      <HourlyPosReport
        reports={orderedReports}
        allocation={{
          sold: posNetSoldTotal,
          foc: focRing + focShell,
          waste: trackedWasteTotal,
          buffer: bufferTotals.total ?? 0,
          variance: summary.produced.total - summaryRangeTotal,
          transfer: transferredRing + transferredShell,
          produced: summary.produced.total,
        }}
      />
      <p className="hourly-production-summary-note">

      </p>
      {syncMessage && <p className="hourly-production-summary-note" role="status">{syncMessage}</p>}
      {manualError && <p className="hourly-production-summary-note error" role="alert">{manualError}</p>}
    </div>
  )
}

export function HourlyPosReport({
  reports,
  allocation,
}: {
  reports: HourlyDailyReportData[]
  allocation: HourlyPercentageAllocation
}) {
  const orderedReports = [...reports].sort((first, second) => first.businessDate.localeCompare(second.businessDate))
  const productionTotals = orderedReports.reduce((total, report) => ({
    producedRing: total.producedRing + report.summary.produced.ring,
    producedShell: total.producedShell + report.summary.produced.shell,
    producedJpops: total.producedJpops + report.summary.produced.jpops,
    receivedRing: total.receivedRing + report.summary.received.ring,
    receivedShell: total.receivedShell + report.summary.received.shell,
    receivedJpops: total.receivedJpops + report.summary.received.jpops,
    wasteRing: total.wasteRing + report.summary.totalWaste.ring,
    wasteShell: total.wasteShell + report.summary.totalWaste.shell,
    wasteJpops: total.wasteJpops + report.summary.totalWaste.jpops,
    posWasteRing: total.posWasteRing + (report.posWaste?.ring ?? 0),
    posWasteShell: total.posWasteShell + (report.posWaste?.shell ?? 0),
    posWasteJpops: total.posWasteJpops + (report.posWaste?.jpops ?? 0),
  }), {
    producedRing: 0,
    producedShell: 0,
    producedJpops: 0,
    receivedRing: 0,
    receivedShell: 0,
    receivedJpops: 0,
    wasteRing: 0,
    wasteShell: 0,
    wasteJpops: 0,
    posWasteRing: 0,
    posWasteShell: 0,
    posWasteJpops: 0,
  })
  const posSales = orderedReports.flatMap((report) =>
    (report.posSales ?? []).map((sale, index) => ({
      ...sale,
      businessDate: report.businessDate,
      rowKey: `${report.businessDate}-${sale.hourRange}-${index}`,
    })),
  ).sort((first, second) =>
    first.businessDate.localeCompare(second.businessDate) ||
    getHourRangeOrder(first.hourRange) - getHourRangeOrder(second.hourRange) ||
    first.hourRange.localeCompare(second.hourRange, undefined, { numeric: true }),
  )
  const posSalesTotals = posSales.reduce((total, row) => ({
    ring: total.ring + row.ringSold,
    shell: total.shell + row.shellSold,
    jpops: total.jpops + row.jpopsSold,
    jclub: total.jclub + row.jclubSold,
  }), { ring: 0, shell: 0, jpops: 0, jclub: 0 })
  const posWasteJpops = roundAwayFromZero(productionTotals.posWasteJpops * 24 * 7 / 35)
  const dateRange = orderedReports.length === 0
    ? ''
    : orderedReports.length === 1
      ? orderedReports[0].businessDate
      : `${orderedReports[0].businessDate} – ${orderedReports[orderedReports.length - 1].businessDate}`
  const productionReceivedRows = orderedReports.flatMap((report) => {
    const rows: {
      key: string
      dateTime: string
      type: 'PRODUCED' | 'RECEIVED'
      ring: number
      shell: number
      jpops: number
    }[] = []

    function appendRow(
      dateTime: string,
      type: 'PRODUCED' | 'RECEIVED',
      values: HourlyDailyReportData['summary']['produced'],
    ) {
      if (values.total === 0) return
      rows.push({
        key: `${report.businessDate}-${dateTime}-${type}`,
        dateTime: `${report.businessDate} · ${dateTime}`,
        type,
        ring: values.ring,
        shell: values.shell,
        jpops: values.jpops,
      })
    }

    appendRow('Retarding', 'PRODUCED', report.retardingProduced)
    appendRow('Retarding', 'RECEIVED', report.retardingReceived)
    for (const row of report.rows) {
      appendRow(row.hourRange, 'PRODUCED', row.produced)
      appendRow(row.hourRange, 'RECEIVED', row.received)
    }

    return rows
  })

  return (
    <div className="hourly-production-pos-report">
      <aside className="hourly-production-pos" aria-label="POS report">
        <div className="hourly-production-pos-heading">
          <div>
            <h2>POS &amp; waste report</h2>
            <span>{orderedReports[0]?.locationName}</span>
          </div>
          <span>{dateRange}</span>
        </div>
        <section className="hourly-production-pos-section" aria-label="Production and received totals">
          <h3>Production &amp; received</h3>
          <div className="hourly-production-summary-scroll">
            <table className="hourly-production-pos-table">
              <thead>
                <tr>
                  <th scope="col">Date / time</th>
                  <th scope="col">Type</th>
                  <th scope="col">Ring Qty</th>
                  <th scope="col">Shell Qty</th>
                  <th scope="col">JPops Qty</th>
                </tr>
              </thead>
              <tbody>
                {productionReceivedRows.map((row) => (
                  <tr key={row.key}>
                    <th scope="row">{row.dateTime}</th>
                    <td>{row.type}</td>
                    <td>{quantity(row.ring)}</td>
                    <td>{quantity(row.shell)}</td>
                    <td>{quantity(row.jpops)}</td>
                  </tr>
                ))}
                {productionReceivedRows.length === 0 && (
                  <tr>
                    <td colSpan={5} className="hourly-production-pos-empty">
                      No production or received records for this date range.
                    </td>
                  </tr>
                )}
                <tr className="hourly-production-pos-total hourly-production-pos-waste-total">
                  <th scope="row" colSpan={2}>TOTAL PRODUCED</th>
                  <td>{quantity(productionTotals.producedRing)}</td>
                  <td>{quantity(productionTotals.producedShell)}</td>
                  <td>{quantity(productionTotals.producedJpops)}</td>
                </tr>
                <tr className="hourly-production-pos-total">
                  <th scope="row" colSpan={2}>TOTAL RECEIVED</th>
                  <td>{quantity(productionTotals.receivedRing)}</td>
                  <td>{quantity(productionTotals.receivedShell)}</td>
                  <td>{quantity(productionTotals.receivedJpops)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
        <section className="hourly-production-pos-section" aria-label="Waste totals">
          <h3>Waste totals</h3>
          <p>Process waste is from hourly waste entries. POS waste is from dbo.v_itemdetail records with rvc_type = FOC Waste; its JPops is converted to shell-equivalent pieces.</p>
          <div className="hourly-production-summary-scroll">
            <table className="hourly-production-pos-table">
              <thead>
                <tr>
                  <th scope="col">Category</th>
                  <th scope="col">Ring Qty</th>
                  <th scope="col">Shell Qty</th>
                  <th scope="col">JPops Qty / eq.</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">PROCESS WASTE</th>
                  <td>{quantity(productionTotals.wasteRing)}</td>
                  <td>{quantity(productionTotals.wasteShell)}</td>
                  <td>{quantity(productionTotals.wasteJpops)}</td>
                </tr>
                <tr className="hourly-production-pos-total">
                  <th scope="row">POS WASTE</th>
                  <td>{quantity(productionTotals.posWasteRing)}</td>
                  <td>{quantity(productionTotals.posWasteShell)}</td>
                  <td>{quantity(posWasteJpops)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
        <section className="hourly-production-pos-section hourly-production-pos-sales" aria-label="POS donuts sold">
          <h3>POS donuts sold</h3>
          <div className="hourly-production-summary-scroll">
            <table className="hourly-production-pos-table">
              <thead>
                <tr>
                  <th scope="col">Date / time sold</th>
                  <th scope="col">Ring Qty</th>
                  <th scope="col">Shell Qty</th>
                  <th scope="col">JPops Qty</th>
                  <th scope="col">J.Club Qty</th>
                </tr>
              </thead>
              <tbody>
                {posSales.map((row) => (
                  <tr key={row.rowKey}>
                    <th scope="row">{row.businessDate} · {row.hourRange}</th>
                    <td>{quantity(row.ringSold)}</td>
                    <td>{quantity(row.shellSold)}</td>
                    <td>{quantity(row.jpopsSold)}</td>
                    <td>{quantity(row.jclubSold)}</td>
                  </tr>
                ))}
                {posSales.length === 0 && (
                  <tr><td colSpan={5} className="hourly-production-pos-empty">No POS sales for this date range.</td></tr>
                )}
                <tr className="hourly-production-pos-total">
                  <th scope="row">TOTAL SOLD</th>
                  <td>{quantity(posSalesTotals.ring)}</td>
                  <td>{quantity(posSalesTotals.shell)}</td>
                  <td>{quantity(posSalesTotals.jpops)}</td>
                  <td>{quantity(posSalesTotals.jclub)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
        <section className="hourly-production-pos-section" aria-label="Percentage allocation">
          <h3>Percentage Allocation</h3>
          <div className="hourly-production-summary-scroll">
            <table className="hourly-production-pos-table hourly-production-allocation-table">
              <thead>
                <tr>
                  <th scope="col">Category</th>
                  <th scope="col">Total</th>
                  <th scope="col">Allocation</th>
                  <th scope="col">Calculation</th>
                </tr>
              </thead>
              <tbody>
                {([
                  ['SOLD', allocation.sold, 'Total produced sold / Produced donuts × 100'],
                  ['FOC', allocation.foc, 'Sum of FOC donuts / Produced donuts × 100'],
                  ['WASTE', allocation.waste, 'Sum of waste donuts / Produced donuts × 100'],
                  ['BUFFER', allocation.buffer, 'Sum of buffer donuts / Produced donuts × 100'],
                  ['VARIANCE', allocation.variance, 'Variance / Produced donuts × 100'],
                  ['TRANSFER', allocation.transfer, 'Transferred donuts / Produced × 100'],
                  ['PRODUCED', allocation.produced, 'Total actual donuts produced'],
                ] as const).map(([label, value, calculation]) => (
                  <tr
                    className={label === 'PRODUCED' ? 'hourly-production-allocation-produced' : undefined}
                    key={label}
                  >
                    <th scope="row">{label}</th>
                    <td>{quantity(value)}</td>
                    <td>
                      {allocation.produced === 0
                        ? '0.00%'
                        : `${((value / allocation.produced) * 100).toFixed(2)}%`}
                    </td>
                    <td className="hourly-production-allocation-calculation">{calculation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </aside>
    </div>
  )
}

function HourlyDailyReportView({ report }: HourlyDailyReportProps) {
  const { summary } = report
  const rows = report.rows
  const posDonutsSold = (report.posSales ?? []).reduce(
    (total, sale) => total + sale.ringSold + sale.shellSold + sale.jclubSold + sale.jpopsSold,
    0,
  )
  const producedExcludingJpops = summary.produced.total - summary.produced.jpops
  const receivedExcludingJpops = summary.received.total - summary.received.jpops
  const transferredExcludingJpops = summary.transferred.total - summary.transferred.jpops
  const netProducedSalesForKpi = posDonutsSold - receivedExcludingJpops
  const varianceForKpi =
    producedExcludingJpops - netProducedSalesForKpi - transferredExcludingJpops
  const varianceAllocationForKpi = producedExcludingJpops === 0
    ? 0
    : varianceForKpi / producedExcludingJpops
  const processWasteExcludingJpops = summary.totalWaste.total - summary.totalWaste.jpops
  const wasteAllocationExcludingJpops = producedExcludingJpops === 0
    ? 0
    : processWasteExcludingJpops / producedExcludingJpops
  const excessWasteExcludingJpops = Math.max(
    0,
    processWasteExcludingJpops - producedExcludingJpops * 0.01,
  )
  const summaryInputKey = `${report.locationName}:${report.businessDate}`
  const [bufferWasteInputs, setBufferWasteInputs] = useState<{
    key: string
    values: {
      we: { ring: number; shell: number }
      wpl: { ring: number; shell: number }
      ws: { ring: number; shell: number }
    }
    error: string
  } | null>(null)
  // Keep the comparison available to re-enable when the section is needed again.
  const showPosSoldProductionWaste = false
  const showNetProducedSales = false
  const activeBufferWasteInputs = bufferWasteInputs?.key === summaryInputKey
    ? bufferWasteInputs
    : null

  useEffect(() => {
    let active = true

    void window.api.hourlySales.getSummaryInput({
      dateFrom: report.businessDate,
      dateTo: report.businessDate,
      locationName: report.locationName,
    }).then((saved) => {
      if (!active) return
      const inputs = manualInputsFromDatabase(saved.values)
      const readQuantity = (value: string) => value === '' ? 0 : Number(value)
      setBufferWasteInputs({
        key: summaryInputKey,
        values: {
          we: { ring: readQuantity(inputs.bufferWe.ring), shell: readQuantity(inputs.bufferWe.shell) },
          wpl: { ring: readQuantity(inputs.bufferWpl.ring), shell: readQuantity(inputs.bufferWpl.shell) },
          ws: { ring: readQuantity(inputs.bufferWs.ring), shell: readQuantity(inputs.bufferWs.shell) },
        },
        error: '',
      })
    }).catch((error: unknown) => {
      if (!active) return
      setBufferWasteInputs({
        key: summaryInputKey,
        values: {
          we: { ring: 0, shell: 0 },
          wpl: { ring: 0, shell: 0 },
          ws: { ring: 0, shell: 0 },
        },
        error: error instanceof Error ? error.message : 'Unable to load saved buffer values.',
      })
    })

    return () => {
      active = false
    }
  }, [report.businessDate, report.locationName, summaryInputKey])

  const proofingGoodRing = rows.reduce((total, row) => total + row.proofingGood.ring, 0)
  const proofingGoodShell = rows.reduce((total, row) => total + row.proofingGood.shell, 0)
  const proofingGood = rows.reduce((total, row) => total + row.proofingGood.total, 0)
  const fryingGoodRing = rows.reduce((total, row) => total + row.fryingGood.ring, 0)
  const fryingGoodShell = rows.reduce((total, row) => total + row.fryingGood.shell, 0)
  const fryingGood = rows.reduce((total, row) => total + row.fryingGood.total, 0)
  const toppingGoodRing = rows.reduce((total, row) => total + row.toppingGood.ring, 0)
  const toppingGoodShell = rows.reduce((total, row) => total + row.toppingGood.shell, 0)
  const toppingGood = rows.reduce((total, row) => total + row.toppingGood.total, 0)
  const totalBatches = dailyBatchCount(report)

  return (
    <section className="hourly-report" aria-label="Hourly production monitoring report">
      <div className="hourly-report-kpis">
        <article className="hourly-report-kpi produced">
          <span>Produced donuts</span>
          <strong>{quantity(producedExcludingJpops)}</strong>
          <small>Ring and Shell; JPops excluded</small>
        </article>
        <article className="hourly-report-kpi sold">
          <span>POS donuts sold</span>
          <strong>{quantity(posDonutsSold)}</strong>
          <small>Ring, Shell, J.Club, and raw JPops</small>
        </article>
        <article className="hourly-report-kpi variance">
          <span>Variance vs. produced</span>
          <strong>{quantity(varianceForKpi)}</strong>
          <small>{percent(varianceAllocationForKpi)} of production;</small>
        </article>
        <article className="hourly-report-kpi waste">
          <span>Total process waste</span>
          <strong>{quantity(processWasteExcludingJpops)}</strong>
          <small>{percent(wasteAllocationExcludingJpops)} of production; JPops excluded</small>
        </article>
      </div>

      {showPosSoldProductionWaste && <HourlyPosComparison report={report} />}

      <div className="hourly-report-retarding">
        <div>
          <span>Retarding start</span>
          <small>Opening balance from the Retarding entry</small>
        </div>
        <div><span>Produced</span><strong>{quantity(report.retardingProduced.ring)} ring</strong><strong>{quantity(report.retardingProduced.shell + report.retardingProduced.jpops)} shell eq.</strong></div>
        <div><span>Received</span><strong>{quantity(report.retardingReceived.ring)} ring</strong><strong>{quantity(report.retardingReceived.shell + report.retardingReceived.jpops)} shell eq.</strong></div>
        <div><span>Tolerable variance (3%)</span><strong>{quantity(summary.tolerableVariance)}</strong></div>
        <div><span>Tolerable waste (1%)</span><strong>{quantity(summary.tolerableWaste)}</strong></div>
        <div><span>Excess waste × ₱27</span><strong>₱{quantity(summary.excessWasteEquivalent)}</strong></div>
      </div>

      <div className="hourly-report-manual-note" role="note">
        <AlertCircle size={16} aria-hidden="true" />
        <span>Transfers recorded in the Transactions tab are deducted from hourly ending stock. FOC and buffer remain manual fields in the Excel template.</span>
      </div>
      {activeBufferWasteInputs?.error && (
        <div className="hourly-report-manual-note error" role="alert">
          <AlertCircle size={16} aria-hidden="true" />
          <span>Unable to load saved WE/WPL/WS buffer values: {activeBufferWasteInputs.error}</span>
        </div>
      )}

      <div className="hourly-report-table-wrap">
        <table className="hourly-report-table">
          <thead>
            <tr className="hourly-report-groups">
              <th rowSpan={3} scope="col">Hour</th>
              <th colSpan={2} scope="colgroup">Opening</th>
              <th colSpan={2} scope="colgroup">Received</th>
              <th colSpan={2} scope="colgroup">Produced</th>
              <th rowSpan={3} scope="col">JPOPS Tray</th>
              <th rowSpan={3} scope="col">SHELL Conversion</th>
              <th rowSpan={3} scope="col">Batch</th>
              <th colSpan={5} scope="colgroup">Proofing</th>
              <th colSpan={5} scope="colgroup">Frying</th>
              <th colSpan={5} scope="colgroup">Topping</th>
              <th colSpan={3} scope="colgroup">POS sold</th>
              <th colSpan={2} scope="colgroup">Transfers</th>
              <th colSpan={2} scope="colgroup">Ending balance</th>
            </tr>
            <tr>
              <th rowSpan={2} scope="col">Ring</th>
              <th rowSpan={2} scope="col">Shell eq.</th>
              <th rowSpan={2} scope="col">Ring</th>
              <th rowSpan={2} scope="col">Shell eq.</th>
              <th rowSpan={2} scope="col">Ring</th>
              <th rowSpan={2} scope="col">Shell eq.</th>
              <th className="hourly-report-good-heading" colSpan={2} scope="colgroup">Good</th>
              <th className="hourly-report-waste-heading" colSpan={2} scope="colgroup">Bad/Waste</th>
              <th className="hourly-report-waste-heading" rowSpan={2} scope="col">Waste %</th>
              <th className="hourly-report-good-heading" colSpan={2} scope="colgroup">Good</th>
              <th className="hourly-report-waste-heading" colSpan={2} scope="colgroup">Bad/Waste</th>
              <th className="hourly-report-waste-heading" rowSpan={2} scope="col">Waste %</th>
              <th className="hourly-report-good-heading" colSpan={2} scope="colgroup">Good</th>
              <th className="hourly-report-waste-heading" colSpan={2} scope="colgroup">Bad/Waste</th>
              <th className="hourly-report-waste-heading" rowSpan={2} scope="col">Waste %</th>
              <th rowSpan={2} scope="col">Ring</th>
              <th rowSpan={2} scope="col">Shell</th>
              <th rowSpan={2} scope="col">JPops</th>
              <th rowSpan={2} scope="col">Ring</th>
              <th rowSpan={2} scope="col">Shell eq.</th>
              <th rowSpan={2} scope="col">Ring</th>
              <th rowSpan={2} scope="col">Shell eq.</th>
            </tr>
            <tr>
              {Array.from({ length: 6 }, (_, index) => (
                <Fragment key={`waste-stage-${index}`}>
                  <th className={index % 2 === 1 ? 'hourly-report-waste-subheader' : 'hourly-report-good-subheader'} scope="col">Ring</th>
                  <th className={index % 2 === 1 ? 'hourly-report-waste-subheader' : 'hourly-report-good-subheader'} scope="col">Shell</th>
                </Fragment>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="hourly-report-retarding-row">
              <th scope="row">Retarding balance</th>
              <td>—</td>
              <td>—</td>
              <td>{quantity(report.retardingReceived.ring)}</td>
              <td>{quantity(report.retardingReceived.shell + report.retardingReceived.jpops)}</td>
              <td>{quantity(report.retardingProduced.ring)}</td>
              <td>{quantity(report.retardingProduced.shell)}</td>
              <td>{quantity(jpopsTrayCount(report.retardingProduced.jpops))}</td>
              <td>{quantity(report.retardingProduced.jpops)}</td>
              <td>{quantity(Math.ceil((report.retardingProduced.ring + report.retardingProduced.shell) / 240))}</td>
              <td>—</td>
              <td>—</td>
              <td>—</td>
              <td>—</td>
              <td>—</td>
              <td>—</td>
              <td>—</td>
              <td>—</td>
              <td>—</td>
              <td>—</td>
              <td>—</td>
              <td>—</td>
              <td>—</td>
              <td>—</td>
              <td>—</td>
              <td>—</td>
              <td>—</td>
              <td>—</td>
              <td>—</td>
              <td>—</td>
              <td>{quantity(report.retardingProduced.ring)}</td>
              <td>{quantity(report.retardingProduced.shell + report.retardingProduced.jpops)}</td>
            </tr>
            {rows.map((row) => (
              <tr key={row.hourRange}>
                <th scope="row">{row.hourRange}</th>
                <td>{quantity(row.opening.ring)}</td>
                <td>{quantity(row.opening.shell)}</td>
                <td>{quantity(row.received.ring)}</td>
                <td>{quantity(row.received.shell + row.received.jpops)}</td>
                <td>{quantity(row.produced.ring)}</td>
                <td>{quantity(row.produced.shell)}</td>
                <td>{quantity(jpopsTrayCount(row.produced.jpops))}</td>
                <td>{quantity(row.produced.jpops)}</td>
                <td>{quantity(Math.ceil((row.produced.ring + row.produced.shell) / 240))}</td>
                <td className="hourly-report-good-cell">{quantity(row.proofingGood.ring)}</td>
                <td className="hourly-report-good-cell">{quantity(row.proofingGood.shell)}</td>
                <td className="hourly-report-waste-cell">{quantity(row.proofingWaste.ring)}</td>
                <td className="hourly-report-waste-cell">{quantity(row.proofingWaste.shell + row.proofingWaste.jpops)}</td>
                <td className="hourly-report-waste-cell">{percent(row.proofingWasteRate)}</td>
                <td className="hourly-report-good-cell">{quantity(row.fryingGood.ring)}</td>
                <td className="hourly-report-good-cell">{quantity(row.fryingGood.shell)}</td>
                <td className="hourly-report-waste-cell">{quantity(row.fryingWaste.ring)}</td>
                <td className="hourly-report-waste-cell">{quantity(row.fryingWaste.shell + row.fryingWaste.jpops)}</td>
                <td className="hourly-report-waste-cell">{percent(row.fryingWasteRate)}</td>
                <td className="hourly-report-good-cell">{quantity(row.toppingGood.ring)}</td>
                <td className="hourly-report-good-cell">{quantity(row.toppingGood.shell)}</td>
                <td className="hourly-report-waste-cell">{quantity(row.toppingWaste.ring)}</td>
                <td className="hourly-report-waste-cell">{quantity(row.toppingWaste.shell + row.toppingWaste.jpops)}</td>
                <td className="hourly-report-waste-cell">{percent(row.toppingWasteRate)}</td>
                <td>{quantity(row.sold.ring)}</td>
                <td>{quantity(row.sold.shell)}</td>
                <td>{quantity(row.sold.jpops)}</td>
                <td>{quantity(row.transfers.ring)}</td>
                <td>{quantity(row.transfers.shell + row.transfers.jpops)}</td>
                <td>{quantity(row.ending.ring)}</td>
                <td>{quantity(row.ending.shell)}</td>
              </tr>
            ))}
            <tr className="hourly-report-buffer-waste-row">
              <th scope="row">Waste</th>
              {Array.from({ length: 9 }, (_, index) => <td key={`opening-${index}`}>—</td>)}
              <td className="hourly-report-good-cell">—</td>
              <td className="hourly-report-good-cell">—</td>
              <td className="hourly-report-waste-cell">
                {activeBufferWasteInputs ? quantity(activeBufferWasteInputs.values.we.ring) : '—'}
              </td>
              <td className="hourly-report-waste-cell">
                {activeBufferWasteInputs ? quantity(activeBufferWasteInputs.values.we.shell) : '—'}
              </td>
              <td className="hourly-report-waste-cell">—</td>
              <td className="hourly-report-good-cell">—</td>
              <td className="hourly-report-good-cell">—</td>
              <td className="hourly-report-waste-cell">
                {activeBufferWasteInputs ? quantity(activeBufferWasteInputs.values.wpl.ring) : '—'}
              </td>
              <td className="hourly-report-waste-cell">
                {activeBufferWasteInputs ? quantity(activeBufferWasteInputs.values.wpl.shell) : '—'}
              </td>
              <td className="hourly-report-waste-cell">—</td>
              <td className="hourly-report-good-cell">—</td>
              <td className="hourly-report-good-cell">—</td>
              <td className="hourly-report-waste-cell">
                {activeBufferWasteInputs ? quantity(activeBufferWasteInputs.values.ws.ring) : '—'}
              </td>
              <td className="hourly-report-waste-cell">
                {activeBufferWasteInputs ? quantity(activeBufferWasteInputs.values.ws.shell) : '—'}
              </td>
              <td className="hourly-report-waste-cell">—</td>
              {Array.from({ length: 7 }, (_, index) => <td key={`ending-${index}`}>—</td>)}
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Daily total / ending</th>
              <td>{quantity(rows[0]?.opening.ring ?? 0)}</td>
              <td>{quantity(rows[0]?.opening.shell ?? 0)}</td>
              <td>{quantity(summary.received.ring)}</td>
              <td>{quantity(summary.received.shell + summary.received.jpops)}</td>
              <td>{quantity(summary.produced.ring)}</td>
              <td>{quantity(summary.produced.shell)}</td>
              <td>{quantity(jpopsTrayCount(summary.produced.jpops))}</td>
              <td>{quantity(summary.produced.jpops)}</td>
              <td>{quantity(totalBatches * 248)}</td>
              <td className="hourly-report-good-cell">{quantity(proofingGoodRing)}</td>
              <td className="hourly-report-good-cell">{quantity(proofingGoodShell)}</td>
              <td className="hourly-report-waste-cell">{quantity(summary.proofingWaste.ring)}</td>
              <td className="hourly-report-waste-cell">{quantity(summary.proofingWaste.shell + summary.proofingWaste.jpops)}</td>
              <td className="hourly-report-waste-cell">{percent(summary.proofingWaste.total / (proofingGood + summary.proofingWaste.total || 1))}</td>
              <td className="hourly-report-good-cell">{quantity(fryingGoodRing)}</td>
              <td className="hourly-report-good-cell">{quantity(fryingGoodShell)}</td>
              <td className="hourly-report-waste-cell">{quantity(summary.fryingWaste.ring)}</td>
              <td className="hourly-report-waste-cell">{quantity(summary.fryingWaste.shell + summary.fryingWaste.jpops)}</td>
              <td className="hourly-report-waste-cell">{percent(summary.fryingWaste.total / (fryingGood + summary.fryingWaste.total || 1))}</td>
              <td className="hourly-report-good-cell">{quantity(toppingGoodRing)}</td>
              <td className="hourly-report-good-cell">{quantity(toppingGoodShell)}</td>
              <td className="hourly-report-waste-cell">{quantity(summary.toppingWaste.ring)}</td>
              <td className="hourly-report-waste-cell">{quantity(summary.toppingWaste.shell + summary.toppingWaste.jpops)}</td>
              <td className="hourly-report-waste-cell">{percent(summary.toppingWaste.total / (toppingGood + summary.toppingWaste.total || 1))}</td>
              <td>{quantity(summary.sold.ring)}</td>
              <td>{quantity(summary.sold.shell)}</td>
              <td>{quantity(summary.sold.jpops)}</td>
              <td>{quantity(rows.reduce((total, row) => total + row.transfers.ring, 0))}</td>
              <td>{quantity(rows.reduce((total, row) => total + row.transfers.shell + row.transfers.jpops, 0))}</td>
              <td>{quantity(summary.endingInventory.ring)}</td>
              <td>{quantity(summary.endingInventory.shell)}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div className="hourly-report-summary">
        {showNetProducedSales && <div><span>Net produced sales (POS less received)</span><strong>{quantity(netProducedSalesForKpi)}</strong><small>POS JPops are unconverted</small></div>}
        <div><span>Variance</span><strong>{quantity(varianceForKpi)}</strong><small>Produced less net sales and transfers; POS JPops unconverted</small></div>
        <div><span>Actual waste</span><strong>{quantity(processWasteExcludingJpops)}</strong><small>Proofing, frying, and topping; JPops excluded</small></div>
        <div><span>Excess waste</span><strong>{quantity(excessWasteExcludingJpops)}</strong><small>Above 1% allowance; JPops excluded</small></div>
        <div><span>Ending inventory</span><strong>{quantity(summary.endingInventory.total)}</strong><small>Ready quantity less POS sales and transfers; POS JPops unconverted</small></div>
      </div>
    </section>
  )
}

export default HourlyDailyReportView
