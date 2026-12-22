import type { ViberSalesMetrics } from '../../electron/viber-sales/viber-sales.types'

export interface RenderViberSalesPngInput {
  locationName: string
  businessDate: string
  managerName: string
  remarks: string
  verifiedBy: string | null
  metrics: ViberSalesMetrics
}

type LineSpec =
  | { kind: 'spacer'; height: number }
  | { kind: 'divider' }
  | { kind: 'heading'; text: string }
  | { kind: 'kv'; label: string; value: string }
  | { kind: 'text'; text: string }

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

function fmtPctSpaced(value: number): string {
  return `${Number(value || 0).toFixed(2)} %`
}

function formatTemplateDate(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate.toUpperCase()
  const [y, m, d] = isoDate.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  const month = dt.toLocaleString('en-US', { month: 'long', timeZone: 'UTC' }).toUpperCase()
  const weekday = dt.toLocaleString('en-US', { weekday: 'long', timeZone: 'UTC' }).toUpperCase()
  return `${month} ${d}, ${y} (${weekday})`
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n')
  const output: string[] = []

  for (const paragraph of paragraphs) {
    const trimmed = paragraph.trim()
    if (!trimmed) {
      output.push('')
      continue
    }

    const words = trimmed.split(/\s+/)
    let current = ''
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate
      } else {
        if (current) output.push(current)
        // Break overly long tokens if needed
        if (ctx.measureText(word).width > maxWidth) {
          let chunk = ''
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
              output.push(chunk)
              chunk = ch
            } else {
              chunk += ch
            }
          }
          current = chunk
        } else {
          current = word
        }
      }
    }
    if (current) output.push(current)
  }

  return output
}

function buildTemplateLines(
  input: RenderViberSalesPngInput,
  ctx: CanvasRenderingContext2D,
  maxTextWidth: number,
): LineSpec[] {
  const { metrics } = input
  const lines: LineSpec[] = [
    // Sales & Manpower
    {
      kind: 'kv',
      label: 'Net Sales:',
      value: `${fmtAmount(metrics.sales.netSales)} / ${fmtPctSpaced(metrics.sales.achievePct)}`,
    },
    {
      kind: 'kv',
      label: 'Cum:',
      value: `${fmtAmount(metrics.sales.cumNetSales)} / ${fmtPctSpaced(metrics.sales.cumAchievePct)}`,
    },
    {
      kind: 'kv',
      label: 'CC:',
      value: fmtQty(metrics.sales.customerCount, 0),
    },
    {
      kind: 'kv',
      label: 'APC:',
      value: fmtAmount(metrics.sales.apc),
    },
    {
      kind: 'kv',
      label: 'MH:',
      value: `${fmtQty(metrics.manpower.manHours)} hrs`,
    },
    {
      kind: 'kv',
      label: 'CS:',
      value: `${fmtAmount(metrics.manpower.costOfStaff)} / ${fmtPctSpaced(metrics.manpower.csPct)}`,
    },

    { kind: 'spacer', height: 14 },

    // Discounts
    {
      kind: 'kv',
      label: 'SC Disc Qty:',
      value: `${fmtQty(metrics.discounts.scQty, 0)} trans / ${fmtAmount(metrics.discounts.scAmt)}`,
    },
    {
      kind: 'kv',
      label: 'PWD Disc Qty:',
      value: `${fmtQty(metrics.discounts.pwdQty, 0)} trans / ${fmtAmount(metrics.discounts.pwdAmt)}`,
    },
    {
      kind: 'kv',
      label: 'Emp Disc Qty:',
      value: `${fmtQty(metrics.discounts.empQty, 0)} trans / ${fmtAmount(metrics.discounts.empAmt)}`,
    },

    { kind: 'spacer', height: 14 },

    // MSR Categories
    {
      kind: 'kv',
      label: 'Dnt sold:',
      value: `${fmtQty(metrics.msrCategories.donutQty)} pcs / ${fmtAmount(metrics.msrCategories.donutAmt)}`,
    },
    {
      kind: 'kv',
      label: 'Bvg:',
      value: `${fmtQty(metrics.msrCategories.beverageQty)} cups / ${fmtAmount(metrics.msrCategories.beverageAmt)}`,
    },
    {
      kind: 'kv',
      label: 'JPops:',
      value: `${fmtQty(metrics.msrCategories.jpopsQty)} boxes / ${fmtAmount(metrics.msrCategories.jpopsAmt)}`,
    },
    {
      kind: 'kv',
      label: 'JClub:',
      value: `${fmtQty(metrics.msrCategories.jclubQty)} pcs / ${fmtAmount(metrics.msrCategories.jclubAmt)}`,
    },
    {
      kind: 'kv',
      label: 'Pastry:',
      value: `${fmtQty(metrics.msrCategories.pastryQty)} pcs / ${fmtAmount(metrics.msrCategories.pastryAmt)}`,
    },
    {
      kind: 'kv',
      label: 'JCool:',
      value: `${fmtQty(metrics.msrCategories.jcoolQty)} cups / ${fmtAmount(metrics.msrCategories.jcoolAmt)}`,
    },

    { kind: 'spacer', height: 14 },

    // Menu Item Highlights
    {
      kind: 'kv',
      label: 'Family Treats:',
      value: `${fmtQty(metrics.menuHighlights.familyTreatsQty)} sets`,
    },
    {
      kind: 'kv',
      label: 'Hot Food:',
      value: `${fmtQty(metrics.menuHighlights.hotFoodQty)} orders`,
    },
    {
      kind: 'kv',
      label: 'Premium Donuts:',
      value: `${fmtQty(metrics.menuHighlights.premiumDonutsQty)} pcs`,
    },
    {
      kind: 'kv',
      label: 'Signature Drinks (20g):',
      value: `${fmtQty(metrics.menuHighlights.sigDrinks20gQty)} pcs`,
    },
    {
      kind: 'kv',
      label: 'Signature Drinks (10g):',
      value: `${fmtQty(metrics.menuHighlights.sigDrinks10gQty)} pcs`,
    },

    { kind: 'spacer', height: 14 },

    {
      kind: 'kv',
      label: 'Merchandise:',
      value: `${fmtQty(metrics.menuHighlights.merchandiseQty)} / ${fmtAmount(metrics.menuHighlights.merchandiseAmt)}`,
    },
    {
      kind: 'kv',
      label: 'Eco Bag:',
      value: `${fmtQty(metrics.menuHighlights.ecoBagQty)} pcs / ${fmtAmount(metrics.menuHighlights.ecoBagAmt)}`,
    },

    { kind: 'spacer', height: 14 },

    // Delivery & Channels
    {
      kind: 'kv',
      label: 'Food Panda:',
      value: `${fmtQty(metrics.channels.foodPandaQty, 0)} trans / ${fmtAmount(metrics.channels.foodPandaAmt)}`,
    },
    {
      kind: 'kv',
      label: 'Grab:',
      value: `${fmtQty(metrics.channels.grabQty, 0)} trans / ${fmtAmount(metrics.channels.grabAmt)}`,
    },
    {
      kind: 'kv',
      label: 'Drive Thru:',
      value: `${fmtQty(metrics.channels.driveThruQty, 0)} trans / ${fmtAmount(metrics.channels.driveThruAmt)}`,
    },
    {
      kind: 'kv',
      label: 'SM Online:',
      value: `${fmtQty(metrics.channels.smOnlineQty, 0)} trans / ${fmtAmount(metrics.channels.smOnlineAmt)}`,
    },

    { kind: 'spacer', height: 10 },
    { kind: 'divider' },
    { kind: 'spacer', height: 10 },

    // Hourly Sales Donut Summary
    { kind: 'kv', label: 'WP:', value: `${fmtQty(metrics.donutWaste.wp)} pcs` },
    { kind: 'kv', label: 'WT:', value: `${fmtQty(metrics.donutWaste.wt)} pcs` },
    { kind: 'kv', label: 'Waste Dough:', value: `${fmtQty(metrics.donutWaste.wasteDoughPcs)} pcs` },
    { kind: 'kv', label: 'Raw Waste:', value: `${fmtQty(metrics.donutWaste.rawWaste)} pcs` },
    { kind: 'kv', label: 'WFrozen Dough:', value: `${fmtQty(metrics.donutWaste.wFrozenDough)} pcs` },
    { kind: 'kv', label: 'WE:', value: `${fmtQty(metrics.donutWaste.we)} pcs` },
    { kind: 'kv', label: 'WPL:', value: `${fmtQty(metrics.donutWaste.wpl)} pcs` },
    { kind: 'kv', label: 'WS:', value: `${fmtQty(metrics.donutWaste.ws)} pcs` },
    { kind: 'kv', label: 'WJPops:', value: `${fmtQty(metrics.donutWaste.wJpopsBoxes)} boxes` },
    { kind: 'kv', label: 'Staff Meal:', value: `${fmtQty(metrics.donutWaste.staffMealPcs)} pcs` },

    { kind: 'spacer', height: 14 },

    // Percentage Allocation
    { kind: 'heading', text: 'Percentage Allocation' },
    {
      kind: 'kv',
      label: 'Sold:',
      value: `${fmtQty(metrics.allocation.soldQty)} pcs / ${fmtPctSpaced(metrics.allocation.soldPct)}`,
    },
    {
      kind: 'kv',
      label: 'FOC:',
      value: `${fmtQty(metrics.allocation.focQty)} pcs / ${fmtPctSpaced(metrics.allocation.focPct)}`,
    },
    {
      kind: 'kv',
      label: 'Waste:',
      value: `${fmtQty(metrics.allocation.wasteQty)} pcs / ${fmtPctSpaced(metrics.allocation.wastePct)}`,
    },
    {
      kind: 'kv',
      label: 'Buffer:',
      value: `${fmtQty(metrics.allocation.bufferQty)} pcs / ${fmtPctSpaced(metrics.allocation.bufferPct)}`,
    },
    {
      kind: 'kv',
      label: 'Variance:',
      value: `${fmtQty(metrics.allocation.varianceQty)} pcs / ${fmtPctSpaced(metrics.allocation.variancePct)}`,
    },
    {
      kind: 'kv',
      label: 'Transfer:',
      value: `${fmtQty(metrics.allocation.transferQty)} pcs / ${fmtPctSpaced(metrics.allocation.transferPct)}`,
    },
    {
      kind: 'kv',
      label: 'Produced:',
      value: `${fmtQty(metrics.allocation.producedQty)} pcs`,
    },

    { kind: 'spacer', height: 14 },

    // Last 4 Hours Sold Donuts
    { kind: 'heading', text: 'Last 4 Hours Sold Donuts' },
  ]

  if (metrics.lastFourHours.length > 0) {
    for (const slot of metrics.lastFourHours) {
      lines.push({
        kind: 'kv',
        label: `${slot.hourLabel}:`,
        value: `${fmtQty(slot.ringQty)} pcs / ${fmtQty(slot.shellQty)} pcs`,
      })
    }
  } else {
    lines.push({ kind: 'text', text: 'No hourly donut sales recorded' })
  }

  lines.push(
    { kind: 'spacer', height: 14 },
    {
      kind: 'kv',
      label: 'Last Transaction:',
      value: metrics.lastTransactionTime || '—',
    },
    { kind: 'spacer', height: 14 },
  )

  // Remarks (supports inline short text or wrapped multi-line)
  const trimmedRemarks = input.remarks.trim()
  if (!trimmedRemarks) {
    lines.push({ kind: 'kv', label: 'Remarks:', value: '' })
  } else {
    const labelWidth = ctx.measureText('Remarks: ').width
    const firstLineLimit = Math.max(120, maxTextWidth - labelWidth)
    const wrappedFirst = wrapText(ctx, trimmedRemarks, firstLineLimit)
    if (wrappedFirst.length === 1 && !trimmedRemarks.includes('\n')) {
      lines.push({ kind: 'kv', label: 'Remarks:', value: wrappedFirst[0] })
    } else {
      lines.push({ kind: 'kv', label: 'Remarks:', value: '' })
      const wrappedFull = wrapText(ctx, trimmedRemarks, maxTextWidth)
      for (const remarkLine of wrappedFull) {
        lines.push({ kind: 'text', text: remarkLine })
      }
    }
  }

  lines.push(
    { kind: 'spacer', height: 14 },
    { kind: 'kv', label: 'Manager:', value: input.managerName.trim() },
    { kind: 'spacer', height: 10 },
    { kind: 'kv', label: 'Verified By:', value: (input.verifiedBy ?? '').trim() },
  )

  return lines
}

export function renderViberSalesPngDataUrl(input: RenderViberSalesPngInput): string {
  const scale = 2
  const width = 660
  const outerPad = 24
  const cardPadX = 32
  const cardPadTop = 28
  const cardPadBottom = 30
  const lineHeight = 25
  const headerBlockHeight = 52
  const fontFamily = '"Segoe UI", Inter, system-ui, -apple-system, sans-serif'
  const fontRegular = `400 15px ${fontFamily}`
  const fontSemiBold = `600 15px ${fontFamily}`
  const fontHeading = `700 15px ${fontFamily}`
  const fontTitle = `700 17px ${fontFamily}`

  // Measure pass
  const measureCanvas = document.createElement('canvas')
  const measureCtx = measureCanvas.getContext('2d')
  if (!measureCtx) {
    throw new Error('Unable to initialize canvas renderer for PNG export.')
  }
  measureCtx.font = fontRegular

  const contentWidth = width - outerPad * 2 - cardPadX * 2
  const lines = buildTemplateLines(input, measureCtx, contentWidth)

  let bodyHeight = 0
  for (const line of lines) {
    if (line.kind === 'spacer') {
      bodyHeight += line.height
    } else if (line.kind === 'divider') {
      bodyHeight += 18
    } else {
      bodyHeight += lineHeight
    }
  }

  const cardHeight = cardPadTop + headerBlockHeight + bodyHeight + cardPadBottom
  const totalHeight = outerPad * 2 + cardHeight

  const canvas = document.createElement('canvas')
  canvas.width = width * scale
  canvas.height = totalHeight * scale

  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Unable to initialize 2D canvas context for PNG export.')
  }

  ctx.scale(scale, scale)
  ctx.textBaseline = 'alphabetic'

  // Outer subtle page background
  ctx.fillStyle = '#f4f4f2'
  ctx.fillRect(0, 0, width, totalHeight)

  const cardX = outerPad
  const cardY = outerPad
  const cardW = width - outerPad * 2
  const radius = 12

  // Crisp rounded white card with subtle border
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(cardX, cardY, cardW, cardHeight, radius)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.lineWidth = 1
  ctx.strokeStyle = '#e5e7eb'
  ctx.stroke()

  // Clip to card for top brand accent stripe
  ctx.clip()
  ctx.fillStyle = '#ff6b1a'
  ctx.fillRect(cardX, cardY, cardW, 5)
  ctx.restore()

  // Header line: JCO NT3: NOVEMBER 21, 2026 (SATURDAY)
  const textX = cardX + cardPadX
  let y = cardY + cardPadTop + 18
  const titleText = `${(input.locationName || 'STORE').toUpperCase()}: ${formatTemplateDate(input.businessDate)}`
  ctx.font = fontTitle
  ctx.fillStyle = '#111827'
  ctx.fillText(titleText, textX, y)

  // Subtle rule under store/date title
  ctx.strokeStyle = '#ececec'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(textX, y + 14)
  ctx.lineTo(cardX + cardW - cardPadX, y + 14)
  ctx.stroke()

  y = cardY + cardPadTop + headerBlockHeight + 16

  for (const line of lines) {
    if (line.kind === 'spacer') {
      y += line.height
      continue
    }

    if (line.kind === 'divider') {
      ctx.font = fontRegular
      ctx.fillStyle = '#9ca3af'
      ctx.fillText('------------------------------------', textX, y)
      y += 18
      continue
    }

    if (line.kind === 'heading') {
      ctx.font = fontHeading
      ctx.fillStyle = '#111827'
      ctx.fillText(line.text, textX, y)
      y += lineHeight
      continue
    }

    if (line.kind === 'text') {
      ctx.font = fontRegular
      ctx.fillStyle = '#1f2937'
      ctx.fillText(line.text, textX, y)
      y += lineHeight
      continue
    }

    // key-value line matching the exact sample format: "Label: Value"
    ctx.font = fontSemiBold
    ctx.fillStyle = '#111827'
    ctx.fillText(line.label, textX, y)

    if (line.value) {
      const labelW = ctx.measureText(`${line.label} `).width
      ctx.font = fontRegular
      ctx.fillStyle = '#1f2937'
      ctx.fillText(line.value, textX + labelW, y)
    }

    y += lineHeight
  }

  return canvas.toDataURL('image/png')
}
