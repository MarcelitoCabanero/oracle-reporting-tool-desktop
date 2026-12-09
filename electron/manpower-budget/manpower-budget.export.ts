import { BrowserWindow, dialog } from 'electron'
import ExcelJS from 'exceljs'
import type {
  DailyBudgetData,
  ManpowerBudgetExportResult,
} from './manpower-budget.types.js'

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

const BRAND_ORANGE = 'FFF36C21'
const HEADER_DARK = 'FF1F2937'
const SUBHEADER_SLATE = 'FF374151'
const FOOTER_BG = 'FFF3F4F6'
const WHITE = 'FFFFFFFF'
const UNENCODED_FILL = 'FFFEE2E2'
const EXCEEDS_FILL = 'FFFEF3C7'
const BORDER_COLOR = 'FFD1D5DB'

const MONEY_FMT = '#,##0.00'
const PCT_FMT = '0.00%'
const INT_FMT = '#,##0'
const MH_FMT = '#,##0.##'

function safeFilePart(value: string): string {
  return value.replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'Store'
}

function pctLabel(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return 'N/A'
  return `${(val * 100).toFixed(2)}%`
}

function showSaveDialog(
  parent: BrowserWindow | undefined,
  options: Electron.SaveDialogOptions,
) {
  return parent ? dialog.showSaveDialog(parent, options) : dialog.showSaveDialog(options)
}

function thinBorder(): Partial<ExcelJS.Borders> {
  const edge: Partial<ExcelJS.Border> = { style: 'thin', color: { argb: BORDER_COLOR } }
  return { top: edge, left: edge, bottom: edge, right: edge }
}

export async function exportManpowerDailyExcel(
  data: DailyBudgetData,
  parent?: BrowserWindow,
): Promise<ManpowerBudgetExportResult> {
  const monthLabel = MONTH_NAMES[data.summary.month - 1] ?? String(data.summary.month)
  const defaultFileName = `ManHoursBudget_${safeFilePart(data.summary.locationName)}_${data.summary.year}_${String(data.summary.month).padStart(2, '0')}.xlsx`

  const save = await showSaveDialog(parent, {
    title: 'Export Man Hours Budget Excel',
    defaultPath: defaultFileName,
    filters: [{ name: 'Excel Workbook', extensions: ['xlsx'] }],
  })

  if (save.canceled || !save.filePath) {
    return {
      success: false,
      canceled: true,
      message: 'Excel export canceled.',
    }
  }

  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'Oracle Reporting Tool Desktop'
  workbook.created = new Date()

  const sheet = workbook.addWorksheet('Man Hours Budget', {
    views: [{ state: 'frozen', xSplit: 2, ySplit: 5 }],
  })

  // Row 1: Title
  sheet.getCell(1, 1).value = 'J.CO Donuts & Coffee Philippines — Man Hours Budget'
  sheet.getCell(1, 1).font = { bold: true, size: 14, color: { argb: BRAND_ORANGE } }

  // Row 2: Store & Period Metadata
  sheet.getRow(2).values = [
    `Store: ${data.summary.locationName}`,
    `Period: ${monthLabel} ${data.summary.year}`,
    `Tier: ${data.summary.tierCode}`,
    `Target CS%: ${pctLabel(data.summary.targetCsPct)}`,
    `MTD Matched CS%: ${pctLabel(data.summary.mtdCsPct)}`,
    `Status: ${data.summary.mtdCsStatus}`,
  ]
  sheet.getRow(2).font = { bold: true, size: 10 }

  // Rows 4 & 5: Grouped headers matching Man Hours Budget layout
  const topHeaders: string[] = ['Day', 'Date', 'TOTAL', '', '', 'ACTUAL']
  const subHeaders: string[] = ['', '', 'CS (PHP)', 'CS %', 'MH', 'NET SALES']

  for (const pos of data.positions) {
    topHeaders.push(pos.positionName.toUpperCase(), '', '', '')
    subHeaders.push('CS (PHP)', 'CS %', 'MH', 'MR')
  }
  topHeaders.push('Source', 'Remarks')
  subHeaders.push('', '')

  const headerTopRow = sheet.getRow(4)
  headerTopRow.values = topHeaders
  headerTopRow.height = 22
  const headerSubRow = sheet.getRow(5)
  headerSubRow.values = subHeaders
  headerSubRow.height = 20

  const totalColumns = topHeaders.length

  // Merge grouped header cells
  sheet.mergeCells(4, 1, 5, 1) // Day
  sheet.mergeCells(4, 2, 5, 2) // Date
  sheet.mergeCells(4, 3, 4, 5) // TOTAL
  let colCursor = 7
  for (let i = 0; i < data.positions.length; i += 1) {
    sheet.mergeCells(4, colCursor, 4, colCursor + 3)
    colCursor += 4
  }
  sheet.mergeCells(4, colCursor, 5, colCursor) // Source
  sheet.mergeCells(4, colCursor + 1, 5, colCursor + 1) // Remarks

  for (let c = 1; c <= totalColumns; c += 1) {
    const topCell = sheet.getCell(4, c)
    topCell.font = { bold: true, size: 10, color: { argb: WHITE } }
    topCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEADER_DARK } }
    topCell.alignment = { vertical: 'middle', horizontal: 'center' }
    topCell.border = thinBorder()

    const subCell = sheet.getCell(5, c)
    subCell.font = { bold: true, size: 9, color: { argb: WHITE } }
    subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SUBHEADER_SLATE } }
    subCell.alignment = { vertical: 'middle', horizontal: 'center' }
    subCell.border = thinBorder()
  }

  // Daily rows
  let rowIndex = 6
  for (const day of data.days) {
    const values: Array<string | number | null> = [
      day.dayNum,
      day.budgetDate,
      day.totalCsPhp,
      day.csPct !== null ? day.csPct : 'N/A',
      day.totalMh,
      day.actualNetSales,
    ]

    for (const pos of data.positions) {
      const cell = day.cells[pos.positionCode]
      const csPhp = cell?.csPhp ?? 0
      const cellCsPct =
        day.actualNetSales > 0 && csPhp > 0 ? csPhp / day.actualNetSales : null
      values.push(
        csPhp,
        cellCsPct !== null ? cellCsPct : 'N/A',
        cell?.manHours ?? 0,
        cell?.headcountMr ?? 0,
      )
    }

    values.push(day.primarySourceApp ?? '', day.remarks)

    const row = sheet.getRow(rowIndex)
    row.values = values

    for (let c = 1; c <= totalColumns; c += 1) {
      const excelCell = sheet.getCell(rowIndex, c)
      excelCell.border = thinBorder()
      if (day.isUnencodedSalesDay) {
        excelCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: UNENCODED_FILL } }
      }
    }

    sheet.getCell(rowIndex, 1).alignment = { horizontal: 'center' }
    sheet.getCell(rowIndex, 2).alignment = { horizontal: 'center' }
    sheet.getCell(rowIndex, 3).numFmt = MONEY_FMT
    if (day.csPct !== null) sheet.getCell(rowIndex, 4).numFmt = PCT_FMT
    sheet.getCell(rowIndex, 5).numFmt = MH_FMT
    sheet.getCell(rowIndex, 6).numFmt = MONEY_FMT

    let posCol = 7
    for (const pos of data.positions) {
      const cell = day.cells[pos.positionCode]
      const csPhp = cell?.csPhp ?? 0
      const hasPct = day.actualNetSales > 0 && csPhp > 0

      sheet.getCell(rowIndex, posCol).numFmt = MONEY_FMT
      if (hasPct) sheet.getCell(rowIndex, posCol + 1).numFmt = PCT_FMT
      sheet.getCell(rowIndex, posCol + 2).numFmt = MH_FMT
      sheet.getCell(rowIndex, posCol + 3).numFmt = INT_FMT

      if (cell?.exceedsPlantilla) {
        sheet.getCell(rowIndex, posCol + 3).fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: EXCEEDS_FILL },
        }
      }
      posCol += 4
    }

    rowIndex += 1
  }

  // Footer TOTAL row
  const posTotalMap = new Map(data.positionTotals.map((p) => [p.positionCode, p]))
  const totalValues: Array<string | number> = [
    'TOTAL',
    `${data.summary.encodedSalesDays}/${data.summary.totalSalesDays} sales days`,
    data.summary.fullMonthScheduledCsPhp,
    data.summary.mtdCsPct !== null ? data.summary.mtdCsPct : 'N/A',
    data.summary.fullMonthMh,
    data.summary.totalActualNetSales,
  ]

  for (const pos of data.positions) {
    const pt = posTotalMap.get(pos.positionCode)
    const totalCs = pt?.totalCsPhp ?? 0
    const posPct =
      data.summary.totalActualNetSales > 0 && totalCs > 0
        ? totalCs / data.summary.totalActualNetSales
        : null
    totalValues.push(
      totalCs,
      posPct !== null ? posPct : 'N/A',
      pt?.totalMh ?? 0,
      pt?.totalMr ?? 0,
    )
  }
  totalValues.push('', `Matched MTD CS%: ${pctLabel(data.summary.mtdCsPct)}`)

  const totalRow = sheet.getRow(rowIndex)
  totalRow.values = totalValues
  totalRow.font = { bold: true, size: 10 }
  for (let c = 1; c <= totalColumns; c += 1) {
    const cell = sheet.getCell(rowIndex, c)
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: FOOTER_BG } }
    cell.border = thinBorder()
  }
  sheet.getCell(rowIndex, 3).numFmt = MONEY_FMT
  if (data.summary.mtdCsPct !== null) sheet.getCell(rowIndex, 4).numFmt = PCT_FMT
  sheet.getCell(rowIndex, 5).numFmt = MH_FMT
  sheet.getCell(rowIndex, 6).numFmt = MONEY_FMT

  let footerCol = 7
  for (const pos of data.positions) {
    const pt = posTotalMap.get(pos.positionCode)
    const totalCs = pt?.totalCsPhp ?? 0
    const hasPct = data.summary.totalActualNetSales > 0 && totalCs > 0
    sheet.getCell(rowIndex, footerCol).numFmt = MONEY_FMT
    if (hasPct) sheet.getCell(rowIndex, footerCol + 1).numFmt = PCT_FMT
    sheet.getCell(rowIndex, footerCol + 2).numFmt = MH_FMT
    sheet.getCell(rowIndex, footerCol + 3).numFmt = INT_FMT
    footerCol += 4
  }

  // Column widths
  const colWidths = [8, 13, 14, 10, 10, 15]
  for (let i = 0; i < data.positions.length; i += 1) {
    colWidths.push(13, 9, 9, 7)
  }
  colWidths.push(10, 26)
  sheet.columns = colWidths.map((width) => ({ width }))

  await workbook.xlsx.writeFile(save.filePath)
  return {
    success: true,
    canceled: false,
    message: 'Man Hours Budget Excel exported successfully.',
    filePath: save.filePath,
  }
}
