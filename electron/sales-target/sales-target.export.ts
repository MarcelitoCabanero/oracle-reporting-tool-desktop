import { BrowserWindow, dialog } from 'electron'
import ExcelJS from 'exceljs'
import fs from 'node:fs/promises'
import type {
  SalesTargetAnalyticsSummaryRow,
  SalesTargetCategoryRow,
  SalesTargetMsrDailyRow,
  SalesTargetWeekdayWeekendRow,
  SalesTargetWorksheet,
  SalesTargetWorksheetMonth,
} from './sales-target.repository.js'

export interface SalesTargetExportResult {
  success: boolean
  canceled: boolean
  message: string
  filePath?: string
}

export interface SalesTargetMsrExportInput {
  targetYear: number
  targetQuarter: number
  targetMonth: number
  monthName: string
  locationName: string
  orgLocationRef?: string
  salesMetric: 'net' | 'gross'
  categoryMode: 'qty' | 'sales'
  monthWorksheet: SalesTargetWorksheetMonth
  dailyRows: SalesTargetMsrDailyRow[]
}

export interface SalesTargetAnalyticsExportInput {
  targetYear: number
  targetQuarter: number
  locationName: string
  orgLocationRef?: string
  monthLabel?: string
  salesMetric: 'net' | 'gross'
  summary: SalesTargetAnalyticsSummaryRow[]
  weekdayWeekend: SalesTargetWeekdayWeekendRow[]
  categories: SalesTargetCategoryRow[]
}

const money = (amount: number) =>
  new Intl.NumberFormat('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(
    Number(amount || 0),
  )

const qty = (amount: number, decimals = 0) =>
  new Intl.NumberFormat('en-PH', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(Number(amount || 0))

const pct = (decimalVal: number, decimals = 1) =>
  `${(Number(decimalVal || 0) * 100).toFixed(decimals)}%`

const save = (
  parent: BrowserWindow | undefined,
  title: string,
  defaultPath: string,
  extension: 'xlsx' | 'pdf',
) => {
  const options = {
    title,
    defaultPath,
    filters: [
      {
        name: extension === 'xlsx' ? 'Excel Workbook' : 'PDF files',
        extensions: [extension],
      },
    ],
  }
  return parent ? dialog.showSaveDialog(parent, options) : dialog.showSaveDialog(options)
}

const result = (
  success: boolean,
  canceled: boolean,
  message: string,
  filePath?: string,
): SalesTargetExportResult => ({ success, canceled, message, filePath })

async function renderHtmlToPdf(html: string, filePath: string): Promise<void> {
  const window = new BrowserWindow({
    show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false },
  })
  try {
    await window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
    const pdfBytes = await window.webContents.printToPDF({
      printBackground: true,
      landscape: true,
      pageSize: 'A4',
    })
    await fs.writeFile(filePath, pdfBytes)
  } finally {
    if (!window.isDestroyed()) window.destroy()
  }
}

export async function exportSalesTargetWorksheetExcel(
  worksheet: SalesTargetWorksheet,
  parent?: BrowserWindow,
): Promise<SalesTargetExportResult> {
  const safeLoc = worksheet.locationName.replace(/[^a-zA-Z0-9_-]/g, '_')
  const target = await save(
    parent,
    'Export Sales Target Worksheet Excel',
    `Sales_Target_${safeLoc}_${worksheet.targetYear}_Q${worksheet.targetQuarter}.xlsx`,
    'xlsx',
  )
  if (target.canceled || !target.filePath) return result(false, true, 'Excel export canceled.')

  const book = new ExcelJS.Workbook()
  const sheetName = `${worksheet.orgLocationRef || worksheet.locationName}_Q${worksheet.targetQuarter}`.slice(0, 31)
  const sheet = book.addWorksheet(sheetName)
  sheet.columns = [
    { width: 40 },
    { width: 15 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 28 },
  ]

  const [m0, m1, m2] = worksheet.months
  const qtrTargetSales = worksheet.months.reduce((s, m) => s + m.targetNetSales, 0)
  const qtrLastYearSales = worksheet.months.reduce((s, m) => s + m.lastYearNetSales, 0)
  const qtrTotalDays = worksheet.months.reduce((s, m) => s + m.totalOperatingDays, 0)
  const qtrWdDays = worksheet.months.reduce((s, m) => s + m.weekdayDays, 0)
  const qtrWeDays = worksheet.months.reduce((s, m) => s + m.weekendHdDays, 0)
  const qtrAds = qtrTotalDays > 0 ? qtrTargetSales / qtrTotalDays : 0
  const qtrCustomers = worksheet.months.reduce((s, m) => s + m.monthlyCustomerCount, 0)

  sheet.mergeCells('A1:I1')
  sheet.getCell('A1').value = `J.CO DONUTS & COFFEE — QUARTERLY SALES TARGET & CATEGORY WORKSHEET (Q${worksheet.targetQuarter} ${worksheet.targetYear})`
  sheet.getCell('A1').font = { bold: true, size: 14, color: { argb: 'FFF36C21' } }

  sheet.mergeCells('A2:I2')
  sheet.getCell('A2').value = `Store: ${worksheet.locationName} (${worksheet.orgLocationRef}) | Status: ${worksheet.status} | Basis: ${worksheet.suggestionBasis} | Default Avg Check: ₱${money(worksheet.avgPerCheckDefault)}`

  sheet.getRow(4).values = [
    'PARTICULARS',
    'PRICE / UOM',
    m0 ? `${m0.monthName.toUpperCase()} (WD)` : 'M1 WD',
    m0 ? `${m0.monthName.toUpperCase()} (WE/HD)` : 'M1 WE/HD',
    m1 ? `${m1.monthName.toUpperCase()} (WD)` : 'M2 WD',
    m1 ? `${m1.monthName.toUpperCase()} (WE/HD)` : 'M2 WE/HD',
    m2 ? `${m2.monthName.toUpperCase()} (WD)` : 'M3 WD',
    m2 ? `${m2.monthName.toUpperCase()} (WE/HD)` : 'M3 WE/HD',
    `Q${worksheet.targetQuarter} ${worksheet.targetYear} TOTAL / AVG`,
  ]
  sheet.getRow(4).font = { bold: true, color: { argb: 'FFFFFFFF' } }
  sheet.getRow(4).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F2937' } }

  let rowIdx = 5
  const addRow = (values: Array<string | number>, numCols: number[] = [], bold = false) => {
    const r = sheet.getRow(rowIdx)
    r.values = values
    if (bold) r.font = { bold: true }
    for (const c of numCols) {
      sheet.getCell(rowIdx, c).numFmt = '#,##0.00'
    }
    rowIdx += 1
  }

  addRow(
    [
      'MONTHLY TARGET NET SALES (₱)',
      'PHP',
      m0?.targetNetSales ?? 0,
      m0?.targetNetSales ?? 0,
      m1?.targetNetSales ?? 0,
      m1?.targetNetSales ?? 0,
      m2?.targetNetSales ?? 0,
      m2?.targetNetSales ?? 0,
      qtrTargetSales,
    ],
    [3, 4, 5, 6, 7, 8, 9],
    true,
  )
  addRow(
    [
      'Historical Reference (LY Sales | Basis ADS)',
      'Ref (₱)',
      m0?.lastYearNetSales ?? 0,
      m0?.basisMonthAds ?? 0,
      m1?.lastYearNetSales ?? 0,
      m1?.basisMonthAds ?? 0,
      m2?.lastYearNetSales ?? 0,
      m2?.basisMonthAds ?? 0,
      qtrLastYearSales,
    ],
    [3, 4, 5, 6, 7, 8, 9],
  )
  addRow(
    [
      'MONTHLY ADS (Target ÷ Total Days)',
      'PHP / Day',
      m0?.monthlyAds ?? 0,
      `${m0?.totalOperatingDays ?? 0} days`,
      m1?.monthlyAds ?? 0,
      `${m1?.totalOperatingDays ?? 0} days`,
      m2?.monthlyAds ?? 0,
      `${m2?.totalOperatingDays ?? 0} days`,
      qtrAds,
    ],
    [3, 5, 7, 9],
    true,
  )
  addRow(
    [
      'NUMBER OF OPERATING DAYS (WD vs. WE/HD)',
      'Days',
      m0?.weekdayDays ?? 0,
      m0?.weekendHdDays ?? 0,
      m1?.weekdayDays ?? 0,
      m1?.weekendHdDays ?? 0,
      m2?.weekdayDays ?? 0,
      m2?.weekendHdDays ?? 0,
      `${qtrWdDays} WD / ${qtrWeDays} WE (${qtrTotalDays}d)`,
    ],
    [],
    true,
  )
  addRow([
    '% SHARE OF MONTHLY SALES',
    '% Split',
    pct(m0?.weekdaySalesPct ?? 0.5, 2),
    pct(m0?.weekendHdSalesPct ?? 0.5, 2),
    pct(m1?.weekdaySalesPct ?? 0.5, 2),
    pct(m1?.weekendHdSalesPct ?? 0.5, 2),
    pct(m2?.weekdaySalesPct ?? 0.5, 2),
    pct(m2?.weekendHdSalesPct ?? 0.5, 2),
    '100.00%',
  ])
  addRow(
    [
      'DAILY TARGET SALES (₱ / Day)',
      'PHP / Day',
      m0?.dailyTargetSalesWeekday ?? 0,
      m0?.dailyTargetSalesWeekendHd ?? 0,
      m1?.dailyTargetSalesWeekday ?? 0,
      m1?.dailyTargetSalesWeekendHd ?? 0,
      m2?.dailyTargetSalesWeekday ?? 0,
      m2?.dailyTargetSalesWeekendHd ?? 0,
      qtrAds,
    ],
    [3, 4, 5, 6, 7, 8, 9],
    true,
  )
  addRow(
    [
      'AVERAGE PER CHECK',
      'PHP / Check',
      m0?.avgPerCheckWeekday ?? 470,
      m0?.avgPerCheckWeekendHd ?? 470,
      m1?.avgPerCheckWeekday ?? 470,
      m1?.avgPerCheckWeekendHd ?? 470,
      m2?.avgPerCheckWeekday ?? 470,
      m2?.avgPerCheckWeekendHd ?? 470,
      worksheet.avgPerCheckDefault,
    ],
    [3, 4, 5, 6, 7, 8, 9],
  )
  addRow(
    [
      'DAILY CUSTOMER COUNT (Checks / Day)',
      'Checks',
      m0?.dailyCustomerCountWeekday ?? 0,
      m0?.dailyCustomerCountWeekendHd ?? 0,
      m1?.dailyCustomerCountWeekday ?? 0,
      m1?.dailyCustomerCountWeekendHd ?? 0,
      m2?.dailyCustomerCountWeekday ?? 0,
      m2?.dailyCustomerCountWeekendHd ?? 0,
      Math.round(qtrCustomers),
    ],
    [3, 4, 5, 6, 7, 8],
    true,
  )

  const cats = m0?.categories ?? []
  addRow(['--- PER CATEGORY % MIX ---', 'Unit Price (₱)', '', '', '', '', '', '', ''], [], true)
  for (let i = 0; i < cats.length; i += 1) {
    const c0 = m0?.categories[i]
    const c1 = m1?.categories[i]
    const c2 = m2?.categories[i]
    if (!c0) continue
    addRow(
      [
        `${c0.categoryName} (${c0.qtyUom})`,
        c0.unitPriceDivisor,
        pct(c0.weekdayMixPct, 2),
        pct(c0.weekendHdMixPct, 2),
        pct(c1?.weekdayMixPct ?? 0, 2),
        pct(c1?.weekendHdMixPct ?? 0, 2),
        pct(c2?.weekdayMixPct ?? 0, 2),
        pct(c2?.weekendHdMixPct ?? 0, 2),
        pct(c0.weekdayMixPct, 2),
      ],
      [2],
    )
  }

  addRow(['--- DAILY TARGET SALES PER CATEGORY (₱) ---', 'Unit Price (₱)', '', '', '', '', '', '', ''], [], true)
  for (let i = 0; i < cats.length; i += 1) {
    const c0 = m0?.categories[i]
    const c1 = m1?.categories[i]
    const c2 = m2?.categories[i]
    if (!c0) continue
    const qtrSales = (c0.monthlySales ?? 0) + (c1?.monthlySales ?? 0) + (c2?.monthlySales ?? 0)
    addRow(
      [
        c0.categoryName,
        c0.unitPriceDivisor,
        c0.dailySalesWeekday,
        c0.dailySalesWeekendHd,
        c1?.dailySalesWeekday ?? 0,
        c1?.dailySalesWeekendHd ?? 0,
        c2?.dailySalesWeekday ?? 0,
        c2?.dailySalesWeekendHd ?? 0,
        qtrSales,
      ],
      [2, 3, 4, 5, 6, 7, 8, 9],
    )
  }

  addRow(['--- DAILY TARGET QUANTITY PER CATEGORY ---', 'UOM / Day', '', '', '', '', '', '', ''], [], true)
  for (let i = 0; i < cats.length; i += 1) {
    const c0 = m0?.categories[i]
    const c1 = m1?.categories[i]
    const c2 = m2?.categories[i]
    if (!c0) continue
    const qtrQty = (c0.monthlyQty ?? 0) + (c1?.monthlyQty ?? 0) + (c2?.monthlyQty ?? 0)
    addRow(
      [
        `${c0.categoryName} (${c0.qtyUom})`,
        `${c0.qtyUom} / Day`,
        c0.dailyQtyWeekday,
        c0.dailyQtyWeekendHd,
        c1?.dailyQtyWeekday ?? 0,
        c1?.dailyQtyWeekendHd ?? 0,
        c2?.dailyQtyWeekday ?? 0,
        c2?.dailyQtyWeekendHd ?? 0,
        Math.round(qtrQty),
      ],
      [3, 4, 5, 6, 7, 8],
    )
  }

  addRow(['--- MONTHLY TOTAL CATEGORY TARGETS (Sales ₱ | Qty) ---', 'Sales / UOM', '', '', '', '', '', '', ''], [], true)
  for (let i = 0; i < cats.length; i += 1) {
    const c0 = m0?.categories[i]
    const c1 = m1?.categories[i]
    const c2 = m2?.categories[i]
    if (!c0) continue
    const qtrSales = (c0.monthlySales ?? 0) + (c1?.monthlySales ?? 0) + (c2?.monthlySales ?? 0)
    const qtrQty = Math.round((c0.monthlyQty ?? 0) + (c1?.monthlyQty ?? 0) + (c2?.monthlyQty ?? 0))
    addRow(
      [
        `${c0.categoryName} (Monthly Total)`,
        `Sales / ${c0.qtyUom}`,
        c0.monthlySales,
        `${qty(c0.monthlyQty, 0)} ${c0.qtyUom}`,
        c1?.monthlySales ?? 0,
        `${qty(c1?.monthlyQty ?? 0, 0)} ${c0.qtyUom}`,
        c2?.monthlySales ?? 0,
        `${qty(c2?.monthlyQty ?? 0, 0)} ${c0.qtyUom}`,
        `₱${money(qtrSales)} (${qty(qtrQty, 0)} ${c0.qtyUom})`,
      ],
      [3, 5, 7],
      true,
    )
  }

  await book.xlsx.writeFile(target.filePath)
  return result(true, false, 'Sales Target Worksheet Excel exported successfully.', target.filePath)
}

export async function exportSalesTargetWorksheetPdf(
  worksheet: SalesTargetWorksheet,
  parent?: BrowserWindow,
): Promise<SalesTargetExportResult> {
  const safeLoc = worksheet.locationName.replace(/[^a-zA-Z0-9_-]/g, '_')
  const target = await save(
    parent,
    'Export Sales Target Worksheet PDF',
    `Sales_Target_${safeLoc}_${worksheet.targetYear}_Q${worksheet.targetQuarter}.pdf`,
    'pdf',
  )
  if (target.canceled || !target.filePath) return result(false, true, 'PDF export canceled.')

  const [m0, m1, m2] = worksheet.months
  const qtrTargetSales = worksheet.months.reduce((s, m) => s + m.targetNetSales, 0)
  const qtrLastYearSales = worksheet.months.reduce((s, m) => s + m.lastYearNetSales, 0)
  const qtrTotalDays = worksheet.months.reduce((s, m) => s + m.totalOperatingDays, 0)
  const qtrAds = qtrTotalDays > 0 ? qtrTargetSales / qtrTotalDays : 0
  const qtrCustomers = worksheet.months.reduce((s, m) => s + m.monthlyCustomerCount, 0)
  const cats = m0?.categories ?? []

  const html = `<!doctype html>
  <style>
    @page { size: A4 landscape; margin: 7mm; }
    body { font: 8.5px Arial, sans-serif; color: #111827; }
    h1 { color: #f36c21; font-size: 14px; margin: 0 0 3px; }
    p { margin: 0 0 8px; color: #4b5563; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
    th, td { padding: 3.5px 5px; border: 1px solid #d1d5db; }
    th { background: #1f2937; color: #fff; text-align: center; }
    td.num { text-align: right; }
    td.center { text-align: center; }
    tr.sec td { background: #e5e7eb; font-weight: bold; }
    tr.tot td { background: #fff2e5; font-weight: bold; }
  </style>
  <h1>QUARTERLY SALES TARGET WORKSHEET — Q${worksheet.targetQuarter} ${worksheet.targetYear}</h1>
  <p>Store: <strong>${worksheet.locationName} (${worksheet.orgLocationRef})</strong> | Status: ${worksheet.status} | Qtr Target: <strong>₱${money(qtrTargetSales)}</strong> | Qtr ADS: <strong>₱${money(qtrAds)}</strong> | LY Same Qtr: <strong>₱${money(qtrLastYearSales)}</strong> | Qtr Checks: <strong>${qty(qtrCustomers, 0)}</strong></p>
  <table>
    <tr>
      <th>PARTICULARS</th>
      <th>PRICE / UOM</th>
      <th colspan="2">${m0?.monthName ?? 'Month 1'} (WD | WE/HD)</th>
      <th colspan="2">${m1?.monthName ?? 'Month 2'} (WD | WE/HD)</th>
      <th colspan="2">${m2?.monthName ?? 'Month 3'} (WD | WE/HD)</th>
      <th>Q${worksheet.targetQuarter} SUMMARY</th>
    </tr>
    <tr class="tot">
      <td>MONTHLY TARGET NET SALES (₱)</td>
      <td class="center">PHP</td>
      <td colspan="2" class="num">₱${money(m0?.targetNetSales ?? 0)}</td>
      <td colspan="2" class="num">₱${money(m1?.targetNetSales ?? 0)}</td>
      <td colspan="2" class="num">₱${money(m2?.targetNetSales ?? 0)}</td>
      <td class="num">₱${money(qtrTargetSales)}</td>
    </tr>
    <tr>
      <td>MONTHLY ADS / TOTAL DAYS</td>
      <td class="center">PHP / Day</td>
      <td class="num">₱${money(m0?.monthlyAds ?? 0)}</td>
      <td class="center">${m0?.totalOperatingDays ?? 0}d</td>
      <td class="num">₱${money(m1?.monthlyAds ?? 0)}</td>
      <td class="center">${m1?.totalOperatingDays ?? 0}d</td>
      <td class="num">₱${money(m2?.monthlyAds ?? 0)}</td>
      <td class="center">${m2?.totalOperatingDays ?? 0}d</td>
      <td class="num">₱${money(qtrAds)} (${qtrTotalDays}d)</td>
    </tr>
    <tr>
      <td>OPERATING DAYS (WD / WE)</td>
      <td class="center">Days</td>
      <td class="center">${m0?.weekdayDays ?? 0}</td>
      <td class="center">${m0?.weekendHdDays ?? 0}</td>
      <td class="center">${m1?.weekdayDays ?? 0}</td>
      <td class="center">${m1?.weekendHdDays ?? 0}</td>
      <td class="center">${m2?.weekdayDays ?? 0}</td>
      <td class="center">${m2?.weekendHdDays ?? 0}</td>
      <td class="center">${qtrTotalDays} days</td>
    </tr>
    <tr>
      <td>% SHARE OF MONTHLY SALES</td>
      <td class="center">% Split</td>
      <td class="num">${pct(m0?.weekdaySalesPct ?? 0.5, 1)}</td>
      <td class="num">${pct(m0?.weekendHdSalesPct ?? 0.5, 1)}</td>
      <td class="num">${pct(m1?.weekdaySalesPct ?? 0.5, 1)}</td>
      <td class="num">${pct(m1?.weekendHdSalesPct ?? 0.5, 1)}</td>
      <td class="num">${pct(m2?.weekdaySalesPct ?? 0.5, 1)}</td>
      <td class="num">${pct(m2?.weekendHdSalesPct ?? 0.5, 1)}</td>
      <td class="center">100%</td>
    </tr>
    <tr class="tot">
      <td>DAILY TARGET SALES (₱)</td>
      <td class="center">PHP / Day</td>
      <td class="num">₱${money(m0?.dailyTargetSalesWeekday ?? 0)}</td>
      <td class="num">₱${money(m0?.dailyTargetSalesWeekendHd ?? 0)}</td>
      <td class="num">₱${money(m1?.dailyTargetSalesWeekday ?? 0)}</td>
      <td class="num">₱${money(m1?.dailyTargetSalesWeekendHd ?? 0)}</td>
      <td class="num">₱${money(m2?.dailyTargetSalesWeekday ?? 0)}</td>
      <td class="num">₱${money(m2?.dailyTargetSalesWeekendHd ?? 0)}</td>
      <td class="num">₱${money(qtrAds)}</td>
    </tr>
    <tr>
      <td>DAILY CUSTOMER COUNT (@ ₱${money(worksheet.avgPerCheckDefault)})</td>
      <td class="center">Checks/Day</td>
      <td class="num">${qty(m0?.dailyCustomerCountWeekday ?? 0, 1)}</td>
      <td class="num">${qty(m0?.dailyCustomerCountWeekendHd ?? 0, 1)}</td>
      <td class="num">${qty(m1?.dailyCustomerCountWeekday ?? 0, 1)}</td>
      <td class="num">${qty(m1?.dailyCustomerCountWeekendHd ?? 0, 1)}</td>
      <td class="num">${qty(m2?.dailyCustomerCountWeekday ?? 0, 1)}</td>
      <td class="num">${qty(m2?.dailyCustomerCountWeekendHd ?? 0, 1)}</td>
      <td class="num">${qty(qtrCustomers, 0)} checks</td>
    </tr>
    <tr class="sec"><td colspan="9">DAILY TARGET QUANTITY PER CATEGORY (PCS / BOXES)</td></tr>
    ${cats
      .map((c0, i) => {
        const c1 = m1?.categories[i]
        const c2 = m2?.categories[i]
        const qtrQty = (c0.monthlyQty ?? 0) + (c1?.monthlyQty ?? 0) + (c2?.monthlyQty ?? 0)
        return `<tr>
          <td>${c0.categoryName} (${c0.qtyUom})</td>
          <td class="center">₱${money(c0.unitPriceDivisor)}</td>
          <td class="num">${qty(c0.dailyQtyWeekday, 1)}</td>
          <td class="num">${qty(c0.dailyQtyWeekendHd, 1)}</td>
          <td class="num">${qty(c1?.dailyQtyWeekday ?? 0, 1)}</td>
          <td class="num">${qty(c1?.dailyQtyWeekendHd ?? 0, 1)}</td>
          <td class="num">${qty(c2?.dailyQtyWeekday ?? 0, 1)}</td>
          <td class="num">${qty(c2?.dailyQtyWeekendHd ?? 0, 1)}</td>
          <td class="num">${qty(qtrQty, 0)} ${c0.qtyUom}</td>
        </tr>`
      })
      .join('')}
    <tr class="sec"><td colspan="9">MONTHLY TOTAL CATEGORY TARGETS (SALES ₱ &amp; QTY)</td></tr>
    ${cats
      .map((c0, i) => {
        const c1 = m1?.categories[i]
        const c2 = m2?.categories[i]
        const qtrSales = (c0.monthlySales ?? 0) + (c1?.monthlySales ?? 0) + (c2?.monthlySales ?? 0)
        const qtrQty = (c0.monthlyQty ?? 0) + (c1?.monthlyQty ?? 0) + (c2?.monthlyQty ?? 0)
        return `<tr>
          <td>${c0.categoryName}</td>
          <td class="center">Sales / ${c0.qtyUom}</td>
          <td class="num">₱${money(c0.monthlySales)}</td>
          <td class="num">${qty(c0.monthlyQty, 0)} ${c0.qtyUom}</td>
          <td class="num">₱${money(c1?.monthlySales ?? 0)}</td>
          <td class="num">${qty(c1?.monthlyQty ?? 0, 0)} ${c0.qtyUom}</td>
          <td class="num">₱${money(c2?.monthlySales ?? 0)}</td>
          <td class="num">${qty(c2?.monthlyQty ?? 0, 0)} ${c0.qtyUom}</td>
          <td class="num">₱${money(qtrSales)} (${qty(qtrQty, 0)} ${c0.qtyUom})</td>
        </tr>`
      })
      .join('')}
  </table>`

  await renderHtmlToPdf(html, target.filePath)
  return result(true, false, 'Sales Target Worksheet PDF exported successfully.', target.filePath)
}

export async function exportSalesTargetAnalyticsExcel(
  input: SalesTargetAnalyticsExportInput,
  parent?: BrowserWindow,
): Promise<SalesTargetExportResult> {
  const safeLoc = (input.locationName || 'Store').replace(/[^a-zA-Z0-9_-]/g, '_')
  const target = await save(
    parent,
    'Export Sales Target Analytics Excel',
    `Sales_Target_Analytics_${safeLoc}_${input.targetYear}_Q${input.targetQuarter}.xlsx`,
    'xlsx',
  )
  if (target.canceled || !target.filePath) return result(false, true, 'Excel export canceled.')

  const book = new ExcelJS.Workbook()
  const metricLabel = input.salesMetric === 'gross' ? 'Gross Sales' : 'Net Sales'
  const periodLabel = input.monthLabel
    ? `${input.monthLabel} (Q${input.targetQuarter} ${input.targetYear})`
    : `All 3 Months — Q${input.targetQuarter} ${input.targetYear}`

  // Sheet 1: Summary & YoY
  const s1 = book.addWorksheet('Summary & YoY')
  s1.columns = [22, 10, 14, 15, 18, 18, 18, 16, 14, 16, 16, 18, 18, 14, 16, 20].map((width) => ({ width }))
  s1.mergeCells('A1:P1')
  s1.getCell('A1').value = `QUARTERLY SALES TARGET VS. ACTUAL ANALYTICS (${periodLabel})`
  s1.getCell('A1').font = { bold: true, size: 14, color: { argb: 'FFF36C21' } }
  s1.mergeCells('A2:P2')
  s1.getCell('A2').value = `Store: ${input.locationName} | Period: ${periodLabel} | Basis: ${metricLabel}`

  s1.getRow(4).values = [
    'Store Location',
    'Code',
    'Month',
    'Days (Act / Tgt)',
    'Target Net Sales (₱)',
    'Actual Net Sales (₱)',
    'Actual Gross Sales (₱)',
    'Variance (₱)',
    'Achievement %',
    'Target ADS (₱)',
    'Actual ADS (₱)',
    'Req. Daily Run Rate (₱)',
    'Last Year Net Sales (₱)',
    'YoY Growth %',
    'Actual Avg Check (₱)',
    'Customer Checks (Act / Tgt)',
  ]
  s1.getRow(4).font = { bold: true, color: { argb: 'FFFFFFFF' } }
  s1.getRow(4).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F2937' } }

  let r1 = 5
  for (const r of input.summary) {
    const primaryAct = input.salesMetric === 'gross' ? r.ActualGrossSales : r.ActualNetSales
    const variance = primaryAct - r.TargetNetSales
    const achvPct = r.TargetNetSales > 0 ? (primaryAct / r.TargetNetSales) * 100 : 0
    s1.getRow(r1).values = [
      r.LocationName,
      r.OrgLocationRef,
      r.MonthName,
      `${r.ActualOperatingDays} / ${r.TotalOperatingDays}`,
      r.TargetNetSales,
      r.ActualNetSales,
      r.ActualGrossSales,
      variance,
      `${achvPct.toFixed(1)}%`,
      r.TargetADS,
      r.ActualADS,
      r.RequiredDailyRunRate,
      r.LastYearNetSales,
      `${r.YoYGrowthPct.toFixed(1)}%`,
      r.ActualAvgCheck,
      `${qty(r.ActualCustomerCount, 0)} / ${qty(r.TargetCustomerCount, 0)}`,
    ]
    ;[5, 6, 7, 8, 10, 11, 12, 13, 15].forEach((c) => {
      s1.getCell(r1, c).numFmt = '#,##0.00'
    })
    r1 += 1
  }

  // Sheet 2: Category Sales & Qty
  const s2 = book.addWorksheet('Category Sales & Qty')
  s2.columns = [22, 13, 18, 10, 15, 18, 18, 18, 14, 14, 14, 14, 14].map((width) => ({ width }))
  s2.mergeCells('A1:M1')
  s2.getCell('A1').value = `CATEGORY TARGET VS. ACTUAL PERFORMANCE (SALES ₱ & QTY)`
  s2.getCell('A1').font = { bold: true, size: 14, color: { argb: 'FFF36C21' } }
  s2.getRow(3).values = [
    'Store Location',
    'Month',
    'Category',
    'UOM',
    'Price Divisor (₱)',
    'Target Sales (₱)',
    'Actual Net Sales (₱)',
    'Sales Variance (₱)',
    'Sales Achv %',
    'Target Qty',
    'Actual Qty',
    'Qty Variance',
    'Qty Achv %',
  ]
  s2.getRow(3).font = { bold: true, color: { argb: 'FFFFFFFF' } }
  s2.getRow(3).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F2937' } }

  let r2 = 4
  for (const c of input.categories) {
    const primaryAct =
      input.salesMetric === 'gross' ? c.ActualCategoryGrossSales : c.ActualCategoryNetSales
    const salesVar = primaryAct - c.TargetCategorySales
    const salesAchv = c.TargetCategorySales > 0 ? (primaryAct / c.TargetCategorySales) * 100 : 0
    s2.getRow(r2).values = [
      c.LocationName,
      c.MonthName,
      c.CategoryName,
      c.QtyUOM,
      c.UnitPriceDivisor,
      c.TargetCategorySales,
      primaryAct,
      salesVar,
      `${salesAchv.toFixed(1)}%`,
      Math.round(c.TargetCategoryQty),
      Math.round(c.ActualCategoryQty),
      Math.round(c.VarianceCategoryQty),
      `${c.CategoryQtyAchievementPct.toFixed(1)}%`,
    ]
    ;[5, 6, 7, 8].forEach((col) => {
      s2.getCell(r2, col).numFmt = '#,##0.00'
    })
    r2 += 1
  }

  // Sheet 3: Weekday vs Weekend-HD
  const s3 = book.addWorksheet('Weekday vs Weekend-HD')
  s3.columns = [22, 14, 16, 18, 20, 20, 20, 20, 20, 20].map((width) => ({ width }))
  s3.mergeCells('A1:J1')
  s3.getCell('A1').value = `WEEKDAY VS. WEEKEND / HOLIDAY TARGET & ACTUAL BREAKDOWN`
  s3.getCell('A1').font = { bold: true, size: 14, color: { argb: 'FFF36C21' } }
  s3.getRow(3).values = [
    'Store Location',
    'Month',
    'WD Days (Act/Tgt)',
    'WE/HD Days (Act/Tgt)',
    'Target Daily (WD)',
    'Actual Daily (WD)',
    'Target Daily (WE/HD)',
    'Actual Daily (WE/HD)',
    'Planned Split (WD/WE)',
    'Actual Split (WD/WE)',
  ]
  s3.getRow(3).font = { bold: true, color: { argb: 'FFFFFFFF' } }
  s3.getRow(3).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F2937' } }

  let r3 = 4
  for (const w of input.weekdayWeekend) {
    s3.getRow(r3).values = [
      w.LocationName,
      w.MonthName,
      `${w.ActualWeekdayDays} / ${w.TargetWeekdayDays}`,
      `${w.ActualWeekendHdDays} / ${w.TargetWeekendHdDays}`,
      w.TargetDailySalesWeekday,
      w.ActualDailySalesWeekday,
      w.TargetDailySalesWeekendHd,
      w.ActualDailySalesWeekendHd,
      `${pct(w.TargetWeekdaySalesPct, 1)} / ${pct(w.TargetWeekendHdSalesPct, 1)}`,
      `${pct(w.ActualWeekdaySalesPct, 1)} / ${pct(w.ActualWeekendHdSalesPct, 1)}`,
    ]
    ;[5, 6, 7, 8].forEach((col) => {
      s3.getCell(r3, col).numFmt = '#,##0.00'
    })
    r3 += 1
  }

  await book.xlsx.writeFile(target.filePath)
  return result(true, false, 'Sales Target Analytics Excel exported successfully.', target.filePath)
}

export async function exportSalesTargetAnalyticsPdf(
  input: SalesTargetAnalyticsExportInput,
  parent?: BrowserWindow,
): Promise<SalesTargetExportResult> {
  const safeLoc = (input.locationName || 'Store').replace(/[^a-zA-Z0-9_-]/g, '_')
  const target = await save(
    parent,
    'Export Sales Target Analytics PDF',
    `Sales_Target_Analytics_${safeLoc}_${input.targetYear}_Q${input.targetQuarter}.pdf`,
    'pdf',
  )
  if (target.canceled || !target.filePath) return result(false, true, 'PDF export canceled.')

  const metricLabel = input.salesMetric === 'gross' ? 'Gross Sales' : 'Net Sales'
  const periodLabel = input.monthLabel
    ? `${input.monthLabel} (Q${input.targetQuarter} ${input.targetYear})`
    : `All 3 Months — Q${input.targetQuarter} ${input.targetYear}`

  // Roll up category breakdown across selected months
  const catRollup = new Map<
    string,
    {
      name: string
      uom: string
      sortOrder: number
      price: number
      tgtSales: number
      actSales: number
      tgtQty: number
      actQty: number
    }
  >()
  for (const c of input.categories) {
    const actVal =
      input.salesMetric === 'gross' ? c.ActualCategoryGrossSales : c.ActualCategoryNetSales
    const existing = catRollup.get(c.CategoryCode)
    if (!existing) {
      catRollup.set(c.CategoryCode, {
        name: c.CategoryName,
        uom: c.QtyUOM,
        sortOrder: c.CategorySortOrder,
        price: c.UnitPriceDivisor,
        tgtSales: c.TargetCategorySales,
        actSales: actVal,
        tgtQty: c.TargetCategoryQty,
        actQty: c.ActualCategoryQty,
      })
    } else {
      existing.tgtSales += c.TargetCategorySales
      existing.actSales += actVal
      existing.tgtQty += c.TargetCategoryQty
      existing.actQty += c.ActualCategoryQty
    }
  }
  const sortedCats = Array.from(catRollup.values()).sort((a, b) => a.sortOrder - b.sortOrder)

  const html = `<!doctype html>
  <style>
    @page { size: A4 landscape; margin: 7mm; }
    body { font: 8.5px Arial, sans-serif; color: #111827; }
    h1 { color: #f36c21; font-size: 14px; margin: 0 0 3px; }
    h2 { font-size: 10px; margin: 8px 0 4px; color: #1f2937; }
    p { margin: 0 0 6px; color: #4b5563; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 6px; }
    th, td { padding: 3.5px 5px; border: 1px solid #d1d5db; }
    th { background: #1f2937; color: #fff; text-align: center; }
    td.num { text-align: right; }
    td.center { text-align: center; }
  </style>
  <h1>QUARTERLY SALES TARGET VS. ACTUAL ANALYTICS (${periodLabel})</h1>
  <p>Store: <strong>${input.locationName}</strong> | Period: <strong>${periodLabel}</strong> | Metric Basis: <strong>${metricLabel}</strong></p>

  <h2>1. Store &amp; Monthly Target vs. Actual Summary</h2>
  <table>
    <tr>
      <th>Month</th>
      <th>Days (Act/Tgt)</th>
      <th>Target Sales (₱)</th>
      <th>Actual Net (₱)</th>
      <th>Actual Gross (₱)</th>
      <th>Variance (₱)</th>
      <th>Achv %</th>
      <th>Target ADS</th>
      <th>Actual ADS</th>
      <th>Req. Run Rate</th>
      <th>Last Year Net</th>
      <th>YoY %</th>
      <th>Actual Avg Check</th>
    </tr>
    ${input.summary
      .map((r) => {
        const primaryAct = input.salesMetric === 'gross' ? r.ActualGrossSales : r.ActualNetSales
        const variance = primaryAct - r.TargetNetSales
        const achv = r.TargetNetSales > 0 ? (primaryAct / r.TargetNetSales) * 100 : 0
        return `<tr>
          <td><strong>${r.MonthName}</strong></td>
          <td class="center">${r.ActualOperatingDays} / ${r.TotalOperatingDays}</td>
          <td class="num">₱${money(r.TargetNetSales)}</td>
          <td class="num">₱${money(r.ActualNetSales)}</td>
          <td class="num">₱${money(r.ActualGrossSales)}</td>
          <td class="num">${variance >= 0 ? '+' : ''}₱${money(variance)}</td>
          <td class="center"><strong>${achv.toFixed(1)}%</strong></td>
          <td class="num">₱${money(r.TargetADS)}</td>
          <td class="num">₱${money(r.ActualADS)}</td>
          <td class="num">₱${money(r.RequiredDailyRunRate)}</td>
          <td class="num">₱${money(r.LastYearNetSales)}</td>
          <td class="center">${r.LastYearNetSales > 0 ? `${r.YoYGrowthPct.toFixed(1)}%` : '—'}</td>
          <td class="num">₱${money(r.ActualAvgCheck)}</td>
        </tr>`
      })
      .join('')}
  </table>

  <h2>2. Consolidated Category Performance (Sales ₱ &amp; Quantity PCS/BOXES)</h2>
  <table>
    <tr>
      <th>Category</th>
      <th>UOM</th>
      <th>Price Divisor</th>
      <th>Target Sales (₱)</th>
      <th>Actual ${metricLabel} (₱)</th>
      <th>Sales Variance (₱)</th>
      <th>Sales Achv %</th>
      <th>Target Qty</th>
      <th>Actual Qty</th>
      <th>Qty Variance</th>
      <th>Qty Achv %</th>
    </tr>
    ${sortedCats
      .map((c) => {
        const sVar = c.actSales - c.tgtSales
        const sAchv = c.tgtSales > 0 ? (c.actSales / c.tgtSales) * 100 : 0
        const qVar = c.actQty - c.tgtQty
        const qAchv = c.tgtQty > 0 ? (c.actQty / c.tgtQty) * 100 : 0
        return `<tr>
          <td><strong>${c.name}</strong></td>
          <td class="center">${c.uom}</td>
          <td class="num">₱${money(c.price)}</td>
          <td class="num">₱${money(c.tgtSales)}</td>
          <td class="num">₱${money(c.actSales)}</td>
          <td class="num">${sVar >= 0 ? '+' : ''}₱${money(sVar)}</td>
          <td class="center"><strong>${sAchv.toFixed(1)}%</strong></td>
          <td class="num">${qty(c.tgtQty, 0)}</td>
          <td class="num">${qty(c.actQty, 0)}</td>
          <td class="num">${qVar >= 0 ? '+' : ''}${qty(qVar, 0)}</td>
          <td class="center"><strong>${qAchv.toFixed(1)}%</strong></td>
        </tr>`
      })
      .join('')}
  </table>

  <h2>3. Weekday vs. Weekend / Holiday Breakdown</h2>
  <table>
    <tr>
      <th>Month</th>
      <th>WD Days (Act/Tgt)</th>
      <th>WE/HD Days (Act/Tgt)</th>
      <th>Target Daily (WD)</th>
      <th>Actual Daily (WD)</th>
      <th>Target Daily (WE/HD)</th>
      <th>Actual Daily (WE/HD)</th>
      <th>Planned Split (WD/WE)</th>
      <th>Actual Split (WD/WE)</th>
    </tr>
    ${input.weekdayWeekend
      .map(
        (w) => `<tr>
          <td><strong>${w.MonthName}</strong></td>
          <td class="center">${w.ActualWeekdayDays} / ${w.TargetWeekdayDays}</td>
          <td class="center">${w.ActualWeekendHdDays} / ${w.TargetWeekendHdDays}</td>
          <td class="num">₱${money(w.TargetDailySalesWeekday)}</td>
          <td class="num">₱${money(w.ActualDailySalesWeekday)}</td>
          <td class="num">₱${money(w.TargetDailySalesWeekendHd)}</td>
          <td class="num">₱${money(w.ActualDailySalesWeekendHd)}</td>
          <td class="center">${pct(w.TargetWeekdaySalesPct, 1)} / ${pct(w.TargetWeekendHdSalesPct, 1)}</td>
          <td class="center">${pct(w.ActualWeekdaySalesPct, 1)} / ${pct(w.ActualWeekendHdSalesPct, 1)}</td>
        </tr>`,
      )
      .join('')}
  </table>`

  await renderHtmlToPdf(html, target.filePath)
  return result(true, false, 'Sales Target Analytics PDF exported successfully.', target.filePath)
}

export async function exportSalesTargetMsrExcel(
  input: SalesTargetMsrExportInput,
  parent?: BrowserWindow,
): Promise<SalesTargetExportResult> {
  const safeLoc = (input.locationName || 'Store').replace(/[^a-zA-Z0-9_-]/g, '_')
  const safeMon = (input.monthName || `M${input.targetMonth}`).replace(/[^a-zA-Z0-9_-]/g, '_')
  const target = await save(
    parent,
    'Export MSR Daily Breakdown Excel',
    `Sales_Target_MSR_${safeLoc}_${input.targetYear}_${safeMon}.xlsx`,
    'xlsx',
  )
  if (target.canceled || !target.filePath) return result(false, true, 'Excel export canceled.')

  const book = new ExcelJS.Workbook()
  const sheet = book.addWorksheet(`MSR ${input.monthName}`.slice(0, 31))
  const wm = input.monthWorksheet
  const cats = wm.categories
  const isSales = input.categoryMode === 'sales'
  const isGross = input.salesMetric === 'gross'
  const metricLabel = isGross ? 'Gross Sales' : 'Net Sales'

  // Columns: Date, Day, Type, Tgt Sales, Act Sales, Var Sales, Achv%, Tgt CC, Act CC, Tgt APC, Act APC, then 3 cols per category (Tgt, Act, Achv%)
  const totalCols = 11 + cats.length * 3
  const colWidths = [13, 8, 9, 16, 16, 15, 11, 11, 11, 13, 13]
  for (let i = 0; i < cats.length; i += 1) {
    colWidths.push(13, 13, 10)
  }
  sheet.columns = colWidths.map((width) => ({ width }))

  sheet.mergeCells(1, 1, 1, totalCols)
  sheet.getCell(1, 1).value = `J.CO DONUTS & COFFEE — MONTHLY SALES REPORT (MSR) DAILY CATEGORY & APC BREAKDOWN (${input.monthName.toUpperCase()} ${input.targetYear})`
  sheet.getCell(1, 1).font = { bold: true, size: 13, color: { argb: 'FFF36C21' } }

  sheet.mergeCells(2, 1, 2, totalCols)
  sheet.getCell(2, 1).value = `Store: ${input.locationName} (${input.orgLocationRef || 'Store'}) | Period: ${input.monthName} ${input.targetYear} (Q${input.targetQuarter}) | Sales Basis: ${metricLabel} | Category Mode: ${isSales ? 'Sales (₱)' : 'Quantity (PCS / BOXES)'}`

  // Row 4 & 5: Daily Target Reference Block (Weekday vs Weekend/HD)
  const rRefHdr = 4
  const refHeaders: Array<string | number> = [
    'DAILY TARGET BENCHMARK',
    'DAYS',
    'SPLIT %',
    'DAILY TARGET SALES (₱)',
    'DAILY TARGET CC',
    'TARGET APC (₱)',
    '',
    '',
    '',
    '',
    '',
  ]
  for (const c of cats) {
    refHeaders.push(
      `${c.categoryName} (${isSales ? '₱' : c.qtyUom})`,
      `Price ₱${money(c.unitPriceDivisor)}`,
      'Mix %',
    )
  }
  sheet.getRow(rRefHdr).values = refHeaders
  sheet.getRow(rRefHdr).font = { bold: true, color: { argb: 'FFFFFFFF' } }
  sheet.getRow(rRefHdr).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF334155' } }

  const wdRefRow: Array<string | number> = [
    'WEEKDAY (WD) DAILY TARGET',
    wm.weekdayDays,
    pct(wm.weekdaySalesPct, 1),
    wm.dailyTargetSalesWeekday,
    Number(wm.dailyCustomerCountWeekday.toFixed(1)),
    wm.avgPerCheckWeekday,
    '',
    '',
    '',
    '',
    '',
  ]
  for (const c of cats) {
    wdRefRow.push(
      isSales ? c.dailySalesWeekday : Number(c.dailyQtyWeekday.toFixed(1)),
      isSales ? `${qty(c.dailyQtyWeekday, 1)} ${c.qtyUom}` : `₱${money(c.dailySalesWeekday)}`,
      pct(c.weekdayMixPct, 1),
    )
  }
  sheet.getRow(5).values = wdRefRow
  sheet.getRow(5).font = { bold: true }
  sheet.getCell(5, 4).numFmt = '#,##0.00'
  sheet.getCell(5, 6).numFmt = '#,##0.00'

  const weRefRow: Array<string | number> = [
    'WEEKEND / HD (WE/HD) DAILY TARGET',
    wm.weekendHdDays,
    pct(wm.weekendHdSalesPct, 1),
    wm.dailyTargetSalesWeekendHd,
    Number(wm.dailyCustomerCountWeekendHd.toFixed(1)),
    wm.avgPerCheckWeekendHd,
    '',
    '',
    '',
    '',
    '',
  ]
  for (const c of cats) {
    weRefRow.push(
      isSales ? c.dailySalesWeekendHd : Number(c.dailyQtyWeekendHd.toFixed(1)),
      isSales ? `${qty(c.dailyQtyWeekendHd, 1)} ${c.qtyUom}` : `₱${money(c.dailySalesWeekendHd)}`,
      pct(c.weekendHdMixPct, 1),
    )
  }
  sheet.getRow(6).values = weRefRow
  sheet.getRow(6).font = { bold: true }
  sheet.getCell(6, 4).numFmt = '#,##0.00'
  sheet.getCell(6, 6).numFmt = '#,##0.00'

  // Row 8: Daily Table Header
  const rHdr = 8
  const hdrVals: string[] = [
    'Date',
    'Day',
    'Type',
    'Target Sales (₱)',
    `Actual ${metricLabel} (₱)`,
    'Variance (₱)',
    'Sales Achv %',
    'Target CC',
    'Actual CC',
    'Target APC (₱)',
    'Actual APC (₱)',
  ]
  for (const c of cats) {
    const unit = isSales ? '₱' : c.qtyUom
    hdrVals.push(`${c.categoryName} Tgt (${unit})`, `${c.categoryName} Act (${unit})`, `${c.categoryName} Achv %`)
  }
  sheet.getRow(rHdr).values = hdrVals
  sheet.getRow(rHdr).font = { bold: true, color: { argb: 'FFFFFFFF' } }
  sheet.getRow(rHdr).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F2937' } }

  let rowIdx = 9
  let totTgtSales = 0
  let totActSales = 0
  let totActNetForApc = 0
  let totTgtCc = 0
  let totActCc = 0
  const catTots = new Map<string, { tgt: number; act: number }>()
  for (const c of cats) {
    catTots.set(c.categoryCode, { tgt: 0, act: 0 })
  }

  for (const d of input.dailyRows) {
    const actSales = isGross ? d.actualGrossSales : d.actualNetSales
    const varSales = actSales - d.targetNetSales
    const achvPct = d.targetNetSales > 0 ? (actSales / d.targetNetSales) * 100 : 0

    totTgtSales += d.targetNetSales
    totActSales += actSales
    totActNetForApc += d.actualNetSales
    totTgtCc += d.targetCustomerCount
    totActCc += d.actualCustomerCount

    const rowVals: Array<string | number> = [
      d.businessDate,
      d.dayNameShort,
      d.holidayName ? `${d.dayTypeLabel} (${d.holidayName})` : d.dayTypeLabel,
      d.targetNetSales,
      actSales,
      varSales,
      `${achvPct.toFixed(1)}%`,
      Number(d.targetCustomerCount.toFixed(1)),
      d.actualCustomerCount,
      d.targetApc,
      d.actualApc,
    ]

    for (const c of cats) {
      const cell = d.categories[c.categoryCode]
      const tgtVal = isSales ? (cell?.targetSales ?? 0) : (cell?.targetQty ?? 0)
      const actVal = isSales
        ? isGross
          ? (cell?.actualGrossSales ?? 0)
          : (cell?.actualNetSales ?? 0)
        : (cell?.actualQty ?? 0)
      const catAchv = tgtVal > 0 ? (actVal / tgtVal) * 100 : 0
      const ct = catTots.get(c.categoryCode)!
      ct.tgt += tgtVal
      ct.act += actVal

      rowVals.push(
        isSales ? tgtVal : Number(tgtVal.toFixed(1)),
        isSales ? actVal : Number(actVal.toFixed(1)),
        `${catAchv.toFixed(1)}%`,
      )
    }

    sheet.getRow(rowIdx).values = rowVals
    ;[4, 5, 6, 10, 11].forEach((col) => {
      sheet.getCell(rowIdx, col).numFmt = '#,##0.00'
    })
    if (isSales) {
      for (let i = 0; i < cats.length; i += 1) {
        const base = 12 + i * 3
        sheet.getCell(rowIdx, base).numFmt = '#,##0.00'
        sheet.getCell(rowIdx, base + 1).numFmt = '#,##0.00'
      }
    }
    rowIdx += 1
  }

  // Footer Total Row
  const totVar = totActSales - totTgtSales
  const totAchv = totTgtSales > 0 ? (totActSales / totTgtSales) * 100 : 0
  const totActApc = totActCc > 0 ? totActNetForApc / totActCc : 0
  const totTgtApc = totTgtCc > 0 ? totTgtSales / totTgtCc : wm.avgPerCheckWeekday

  const totRowVals: Array<string | number> = [
    `MONTH TOTAL (${input.monthName.toUpperCase()})`,
    `${input.dailyRows.length}d`,
    `${wm.weekdayDays}WD / ${wm.weekendHdDays}WE`,
    totTgtSales,
    totActSales,
    totVar,
    `${totAchv.toFixed(1)}%`,
    Math.round(totTgtCc),
    Math.round(totActCc),
    totTgtApc,
    totActApc,
  ]
  for (const c of cats) {
    const ct = catTots.get(c.categoryCode)!
    const cAchv = ct.tgt > 0 ? (ct.act / ct.tgt) * 100 : 0
    totRowVals.push(
      isSales ? ct.tgt : Math.round(ct.tgt),
      isSales ? ct.act : Math.round(ct.act),
      `${cAchv.toFixed(1)}%`,
    )
  }
  sheet.getRow(rowIdx).values = totRowVals
  sheet.getRow(rowIdx).font = { bold: true }
  ;[4, 5, 6, 10, 11].forEach((col) => {
    sheet.getCell(rowIdx, col).numFmt = '#,##0.00'
  })

  await book.xlsx.writeFile(target.filePath)
  return result(true, false, 'Sales Target MSR Excel exported successfully.', target.filePath)
}

export async function exportSalesTargetMsrPdf(
  input: SalesTargetMsrExportInput,
  parent?: BrowserWindow,
): Promise<SalesTargetExportResult> {
  const safeLoc = (input.locationName || 'Store').replace(/[^a-zA-Z0-9_-]/g, '_')
  const safeMon = (input.monthName || `M${input.targetMonth}`).replace(/[^a-zA-Z0-9_-]/g, '_')
  const target = await save(
    parent,
    'Export MSR Daily Breakdown PDF',
    `Sales_Target_MSR_${safeLoc}_${input.targetYear}_${safeMon}.pdf`,
    'pdf',
  )
  if (target.canceled || !target.filePath) return result(false, true, 'PDF export canceled.')

  const wm = input.monthWorksheet
  const cats = wm.categories
  const isSales = input.categoryMode === 'sales'
  const isGross = input.salesMetric === 'gross'
  const metricLabel = isGross ? 'Gross' : 'Net'

  let totTgtSales = 0
  let totActSales = 0
  let totActNetForApc = 0
  let totTgtCc = 0
  let totActCc = 0
  const catTots = new Map<string, { tgt: number; act: number }>()
  for (const c of cats) {
    catTots.set(c.categoryCode, { tgt: 0, act: 0 })
  }

  const dailyHtmlRows = input.dailyRows
    .map((d) => {
      const actSales = isGross ? d.actualGrossSales : d.actualNetSales
      const achv = d.targetNetSales > 0 ? (actSales / d.targetNetSales) * 100 : 0
      totTgtSales += d.targetNetSales
      totActSales += actSales
      totActNetForApc += d.actualNetSales
      totTgtCc += d.targetCustomerCount
      totActCc += d.actualCustomerCount

      const catCellsHtml = cats
        .map((c) => {
          const cell = d.categories[c.categoryCode]
          const tgtVal = isSales ? (cell?.targetSales ?? 0) : (cell?.targetQty ?? 0)
          const actVal = isSales
            ? isGross
              ? (cell?.actualGrossSales ?? 0)
              : (cell?.actualNetSales ?? 0)
            : (cell?.actualQty ?? 0)
          const ct = catTots.get(c.categoryCode)!
          ct.tgt += tgtVal
          ct.act += actVal
          return `<td class="num">${isSales ? money(tgtVal) : qty(tgtVal, 1)}</td><td class="num"><strong>${isSales ? money(actVal) : qty(actVal, 1)}</strong></td>`
        })
        .join('')

      return `<tr class="${d.isWeekendOrHd ? 'we' : ''}">
        <td>${d.businessDate.slice(5)} (${d.dayNameShort})</td>
        <td class="center">${d.dayTypeLabel}</td>
        <td class="num">₱${money(d.targetNetSales)}</td>
        <td class="num"><strong>₱${money(actSales)}</strong></td>
        <td class="center">${achv.toFixed(0)}%</td>
        <td class="num">${qty(d.targetCustomerCount, 0)}</td>
        <td class="num"><strong>${qty(d.actualCustomerCount, 0)}</strong></td>
        <td class="num">₱${money(d.actualApc)}</td>
        ${catCellsHtml}
      </tr>`
    })
    .join('')

  const totAchv = totTgtSales > 0 ? (totActSales / totTgtSales) * 100 : 0
  const totActApc = totActCc > 0 ? totActNetForApc / totActCc : 0

  const html = `<!doctype html>
  <style>
    @page { size: A4 landscape; margin: 5mm; }
    body { font: 7px Arial, sans-serif; color: #111827; }
    h1 { color: #f36c21; font-size: 12px; margin: 0 0 2px; }
    p { margin: 0 0 5px; color: #4b5563; font-size: 7.5px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 5px; }
    th, td { padding: 2px 3px; border: 1px solid #d1d5db; }
    th { background: #1f2937; color: #fff; text-align: center; }
    td.num { text-align: right; }
    td.center { text-align: center; }
    tr.we td { background: #fffbeb; }
    tr.tot td { background: #fff2e5; font-weight: bold; }
  </style>
  <h1>MONTHLY SALES REPORT (MSR) DAILY CATEGORY &amp; APC BREAKDOWN — ${input.monthName.toUpperCase()} ${input.targetYear}</h1>
  <p>Store: <strong>${input.locationName} (${input.orgLocationRef || 'Store'})</strong> | Basis: <strong>${metricLabel} Sales</strong> | Categories: <strong>${isSales ? 'Sales (₱)' : 'Quantity (PCS / BOXES)'}</strong> | Daily Target WD: <strong>₱${money(wm.dailyTargetSalesWeekday)} (${qty(wm.dailyCustomerCountWeekday, 0)} CC @ ₱${money(wm.avgPerCheckWeekday)})</strong> | Daily Target WE/HD: <strong>₱${money(wm.dailyTargetSalesWeekendHd)} (${qty(wm.dailyCustomerCountWeekendHd, 0)} CC @ ₱${money(wm.avgPerCheckWeekendHd)})</strong></p>
  <table>
    <tr>
      <th rowspan="2">Date</th>
      <th rowspan="2">Type</th>
      <th colspan="3">Store Daily Sales (₱)</th>
      <th colspan="3">Customer Count &amp; APC</th>
      ${cats.map((c) => `<th colspan="2">${c.categoryName} (${isSales ? '₱' : c.qtyUom})</th>`).join('')}
    </tr>
    <tr>
      <th>Tgt</th>
      <th>Act</th>
      <th>%</th>
      <th>Tgt CC</th>
      <th>Act CC</th>
      <th>Act APC</th>
      ${cats.map(() => `<th>Tgt</th><th>Act</th>`).join('')}
    </tr>
    ${dailyHtmlRows}
    <tr class="tot">
      <td>MONTH TOTAL</td>
      <td class="center">${input.dailyRows.length}d</td>
      <td class="num">₱${money(totTgtSales)}</td>
      <td class="num">₱${money(totActSales)}</td>
      <td class="center">${totAchv.toFixed(1)}%</td>
      <td class="num">${qty(totTgtCc, 0)}</td>
      <td class="num">${qty(totActCc, 0)}</td>
      <td class="num">₱${money(totActApc)}</td>
      ${cats
        .map((c) => {
          const ct = catTots.get(c.categoryCode)!
          return `<td class="num">${isSales ? money(ct.tgt) : qty(ct.tgt, 0)}</td><td class="num">${isSales ? money(ct.act) : qty(ct.act, 0)}</td>`
        })
        .join('')}
    </tr>
  </table>`

  await renderHtmlToPdf(html, target.filePath)
  return result(true, false, 'Sales Target MSR PDF exported successfully.', target.filePath)
}

export interface SalesTargetPivotMetrics {
  qty: number
  grossAmount: number
  itemDiscount: number
  netSales: number
}

export interface SalesTargetPivotedItemRow {
  itemNumber: string
  itemName: string
  bySalesType: Record<string, SalesTargetPivotMetrics>
  rowTotal: SalesTargetPivotMetrics
}

export interface SalesTargetSalesPivotExportInput {
  locationName: string
  orgLocationRef?: string
  dateFrom: string
  dateTo: string
  selectedSalesTypeFilter?: string
  visibleSalesTypes: string[]
  pivotedRows: SalesTargetPivotedItemRow[]
  columnTotals: Record<string, SalesTargetPivotMetrics>
  grandTotal: SalesTargetPivotMetrics
}

const emptyPivotMetrics: SalesTargetPivotMetrics = {
  qty: 0,
  grossAmount: 0,
  itemDiscount: 0,
  netSales: 0,
}

function escapeHtml(val: string): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export async function exportSalesTargetSalesPivotExcel(
  input: SalesTargetSalesPivotExportInput,
  parent?: BrowserWindow,
): Promise<SalesTargetExportResult> {
  if (input.pivotedRows.length === 0) {
    return result(false, false, 'There are no Menu Item by Sales Type records to export.')
  }

  const safeLoc = input.locationName.replace(/[^a-zA-Z0-9_-]/g, '_')
  const target = await save(
    parent,
    'Export Sales Pivot Matrix Excel',
    `MenuItem_BySalesType_${safeLoc}_${input.dateFrom}_to_${input.dateTo}.xlsx`,
    'xlsx',
  )
  if (target.canceled || !target.filePath) return result(false, true, 'Excel export canceled.')

  const book = new ExcelJS.Workbook()
  book.creator = 'Oracle Reporting Tool Desktop'
  const ws = book.addWorksheet('Pivot by Sales Type', {
    views: [{ state: 'frozen', xSplit: 2, ySplit: 5 }],
  })

  const salesTypes = input.visibleSalesTypes
  const totalCols = 2 + (salesTypes.length + 1) * 4

  ws.columns = [
    { width: 15 },
    { width: 36 },
    ...Array.from({ length: salesTypes.length + 1 }, () => [
      { width: 11 },
      { width: 15 },
      { width: 13 },
      { width: 15 },
    ]).flat(),
  ]

  const lastColLetter = ws.getColumn(totalCols).letter

  ws.mergeCells(`A1:${lastColLetter}1`)
  ws.getCell('A1').value = 'MENU ITEM BY SALES TYPE — PIVOT MATRIX'
  ws.getCell('A1').font = { bold: true, size: 13, color: { argb: 'FFF36C21' } }

  ws.mergeCells(`A2:${lastColLetter}2`)
  ws.getCell('A2').value = `Store: ${input.locationName} (${input.orgLocationRef || 'Store'})   |   Period: ${input.dateFrom} to ${input.dateTo}   |   Sales Type Filter: ${input.selectedSalesTypeFilter || 'All Sales Types'}`
  ws.getCell('A2').font = { size: 10, color: { argb: 'FF4B5563' } }

  // Tier 1 Header (Row 4) & Tier 2 Header (Row 5)
  const tier1: (string | number)[] = ['Item Number', 'Item Name']
  const tier2: (string | number)[] = ['', '']
  for (const st of salesTypes) {
    tier1.push(st, '', '', '')
    tier2.push('Qty', 'Amt Total', 'Discount', 'Net Sales')
  }
  tier1.push('TOTAL', '', '', '')
  tier2.push('Qty', 'Amt Total', 'Discount', 'Net Sales')

  const r4 = ws.getRow(4)
  r4.values = tier1
  const r5 = ws.getRow(5)
  r5.values = tier2

  ws.mergeCells('A4:A5')
  ws.mergeCells('B4:B5')
  let colCursor = 3
  for (let i = 0; i <= salesTypes.length; i += 1) {
    const startCol = ws.getColumn(colCursor).letter
    const endCol = ws.getColumn(colCursor + 3).letter
    ws.mergeCells(`${startCol}4:${endCol}4`)
    colCursor += 4
  }

  for (const hdrRow of [r4, r5]) {
    hdrRow.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 }
    hdrRow.alignment = { horizontal: 'center', vertical: 'middle' }
    hdrRow.eachCell((cell, colNumber) => {
      const isTotalGroup = colNumber > totalCols - 4
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: isTotalGroup ? 'FFF36C21' : 'FF1F2937' },
      }
      cell.border = {
        top: { style: 'thin', color: { argb: 'FF374151' } },
        left: { style: 'thin', color: { argb: 'FF374151' } },
        bottom: { style: 'thin', color: { argb: 'FF374151' } },
        right: { style: 'thin', color: { argb: 'FF374151' } },
      }
    })
  }

  // Body rows
  let rowIdx = 6
  for (const item of input.pivotedRows) {
    const vals: (string | number)[] = [item.itemNumber, item.itemName]
    for (const st of salesTypes) {
      const m = item.bySalesType[st] ?? emptyPivotMetrics
      vals.push(m.qty, m.grossAmount, m.itemDiscount, m.netSales)
    }
    vals.push(
      item.rowTotal.qty,
      item.rowTotal.grossAmount,
      item.rowTotal.itemDiscount,
      item.rowTotal.netSales,
    )
    const row = ws.getRow(rowIdx)
    row.values = vals
    row.eachCell((cell, colNumber) => {
      if (colNumber >= 3) {
        const offset = (colNumber - 3) % 4
        cell.numFmt = offset === 0 ? '#,##0.##' : '#,##0.00'
        cell.alignment = { horizontal: 'right' }
        if (colNumber > totalCols - 4) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF7ED' } }
          if (offset === 3) cell.font = { bold: true }
        }
      }
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        left: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        right: { style: 'thin', color: { argb: 'FFE5E7EB' } },
      }
    })
    rowIdx += 1
  }

  // Grand Total row
  const totVals: (string | number)[] = ['TOTAL', `${input.pivotedRows.length} Item(s)`]
  for (const st of salesTypes) {
    const m = input.columnTotals[st] ?? emptyPivotMetrics
    totVals.push(m.qty, m.grossAmount, m.itemDiscount, m.netSales)
  }
  totVals.push(
    input.grandTotal.qty,
    input.grandTotal.grossAmount,
    input.grandTotal.itemDiscount,
    input.grandTotal.netSales,
  )
  const totRow = ws.getRow(rowIdx)
  totRow.values = totVals
  totRow.font = { bold: true }
  totRow.eachCell((cell, colNumber) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF2E5' } }
    if (colNumber >= 3) {
      const offset = (colNumber - 3) % 4
      cell.numFmt = offset === 0 ? '#,##0.##' : '#,##0.00'
      cell.alignment = { horizontal: 'right' }
    }
    cell.border = {
      top: { style: 'medium', color: { argb: 'FFF36C21' } },
      left: { style: 'thin', color: { argb: 'FFD1D5DB' } },
      bottom: { style: 'medium', color: { argb: 'FFF36C21' } },
      right: { style: 'thin', color: { argb: 'FFD1D5DB' } },
    }
  })

  await book.xlsx.writeFile(target.filePath)
  return result(true, false, 'Menu Item by Sales Type Excel exported successfully.', target.filePath)
}

export async function exportSalesTargetSalesPivotPdf(
  input: SalesTargetSalesPivotExportInput,
  parent?: BrowserWindow,
): Promise<SalesTargetExportResult> {
  if (input.pivotedRows.length === 0) {
    return result(false, false, 'There are no Menu Item by Sales Type records to export.')
  }

  const safeLoc = input.locationName.replace(/[^a-zA-Z0-9_-]/g, '_')
  const target = await save(
    parent,
    'Export Sales Pivot Matrix PDF',
    `MenuItem_BySalesType_${safeLoc}_${input.dateFrom}_to_${input.dateTo}.pdf`,
    'pdf',
  )
  if (target.canceled || !target.filePath) return result(false, true, 'PDF export canceled.')

  const salesTypes = input.visibleSalesTypes
  const renderMetricTds = (m: SalesTargetPivotMetrics | undefined, isTotal = false) => {
    const v = m ?? emptyPivotMetrics
    const cls = isTotal ? 'num totcol' : 'num'
    return `<td class="${cls}">${qty(v.qty, 2)}</td><td class="${cls}">${money(v.grossAmount)}</td><td class="${cls}">${money(v.itemDiscount)}</td><td class="${cls}"><strong>${money(v.netSales)}</strong></td>`
  }

  const bodyHtml = input.pivotedRows
    .map(
      (item) => `<tr>
        <td class="code">${escapeHtml(item.itemNumber)}</td>
        <td>${escapeHtml(item.itemName)}</td>
        ${salesTypes.map((st) => renderMetricTds(item.bySalesType[st])).join('')}
        ${renderMetricTds(item.rowTotal, true)}
      </tr>`,
    )
    .join('')

  const html = `<!doctype html>
  <style>
    @page { size: A4 landscape; margin: 5mm; }
    body { font: 7px Arial, sans-serif; color: #111827; }
    h1 { color: #f36c21; font-size: 12px; margin: 0 0 2px; }
    p { margin: 0 0 5px; color: #4b5563; font-size: 7.5px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { padding: 2px 3px; border: 1px solid #d1d5db; }
    th { background: #1f2937; color: #fff; text-align: center; }
    th.tothdr { background: #f36c21; }
    td.code { font-weight: bold; white-space: nowrap; }
    td.num { text-align: right; white-space: nowrap; }
    td.totcol { background: #fff7ed; }
    tr.tot td { background: #fff2e5; font-weight: bold; }
  </style>
  <h1>MENU ITEM BY SALES TYPE — PIVOT MATRIX</h1>
  <p>Store: <strong>${escapeHtml(input.locationName)} (${escapeHtml(input.orgLocationRef || 'Store')})</strong> | Period: <strong>${escapeHtml(input.dateFrom)} to ${escapeHtml(input.dateTo)}</strong> | Filter: <strong>${escapeHtml(input.selectedSalesTypeFilter || 'All Sales Types')}</strong> | Total Qty: <strong>${qty(input.grandTotal.qty, 2)}</strong> | Gross: <strong>₱${money(input.grandTotal.grossAmount)}</strong> | Discount: <strong>₱${money(input.grandTotal.itemDiscount)}</strong> | Net Sales: <strong>₱${money(input.grandTotal.netSales)}</strong></p>
  <table>
    <thead>
      <tr>
        <th rowspan="2">Item #</th>
        <th rowspan="2">Item Name</th>
        ${salesTypes.map((st) => `<th colspan="4">${escapeHtml(st)}</th>`).join('')}
        <th colspan="4" class="tothdr">TOTAL</th>
      </tr>
      <tr>
        ${salesTypes.map(() => `<th>Qty</th><th>Amt Total</th><th>Disc</th><th>Net</th>`).join('')}
        <th class="tothdr">Qty</th><th class="tothdr">Amt Total</th><th class="tothdr">Disc</th><th class="tothdr">Net</th>
      </tr>
    </thead>
    <tbody>
      ${bodyHtml}
      <tr class="tot">
        <td>TOTAL</td>
        <td>${input.pivotedRows.length} Item(s)</td>
        ${salesTypes.map((st) => renderMetricTds(input.columnTotals[st])).join('')}
        ${renderMetricTds(input.grandTotal, true)}
      </tr>
    </tbody>
  </table>`

  await renderHtmlToPdf(html, target.filePath)
  return result(true, false, 'Menu Item by Sales Type PDF exported successfully.', target.filePath)
}
