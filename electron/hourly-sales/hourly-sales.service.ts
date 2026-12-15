import {
  loadHourlyRecords,
  loadHourlyReportSources,
  insertHourlyEntries,
  deleteHourlyRecord as deleteHourlyRecordInRepository,
  updateHourlyRecord,
} from './hourly-sales.repository.js'

import type {
  CreateHourlyEntriesInput,
  CreateHourlyEntriesResult,
  DeleteHourlyRecordInput,
  DeleteHourlyRecordResult,
  HourlyDailyReport,
  HourlyDailyReportInput,
  HourlyDailyRow,
  HourlyRecord,
  HourlyRecordsInput,
  HourlyPosSalesRow,
  HourlyQuantityTotals,
  HourlyReportSourceRow,
  HourlyReportSources,
  UpdateHourlyRecordInput,
  UpdateHourlyRecordResult,
} from './hourly-sales.types.js'

const emptyTotals = (): HourlyQuantityTotals => ({
  ring: 0,
  shell: 0,
  jpops: 0,
  total: 0,
})

function addTotals(
  left: HourlyQuantityTotals,
  right: HourlyQuantityTotals,
): HourlyQuantityTotals {
  const ring = left.ring + right.ring
  const shell = left.shell + right.shell
  const jpops = left.jpops + right.jpops

  return { ring, shell, jpops, total: ring + shell + jpops }
}

function sourceTotals(
  rows: HourlyReportSourceRow[],
): HourlyQuantityTotals {
  return rows.reduce((totals, row) => addTotals(totals, {
    ring: row.ringQty,
    shell: row.shellQty,
    jpops: row.jpopsQty,
    total: row.ringQty + row.shellQty + row.jpopsQty,
  }), emptyTotals())
}

function normalizeHourRange(value: string): string {
  const startTime = value.trim().match(/^(\d{1,2}):\d{2}\s*(AM|PM|NN)\b/i)
  if (startTime) {
    const hour = Number(startTime[1])
    const period = startTime[2].toUpperCase()
    if (hour >= 13 && hour <= 23) return String(hour)
    if (hour === 0 || hour === 24) return '0'
    if (hour >= 1 && hour <= 12) {
      const normalizedHour = hour % 12 + (period === 'PM' || period === 'NN' ? 12 : 0)
      return String(normalizedHour)
    }
  }

  return value
    .trim()
    .toUpperCase()
    .replace(/NN/g, 'PM')
    .replace(/[\s–—-]+/g, '')
}

function formatHour(hour: number): string {
  const normalized = hour % 24
  const period = normalized === 12 ? 'NN' : normalized < 12 ? 'AM' : 'PM'
  const displayHour = normalized % 12 || 12

  return `${String(displayHour).padStart(2, '0')}:00 ${period}`
}

function createHourRanges(): string[] {
  return Array.from({ length: 24 }, (_, hour) =>
    `${formatHour(hour)} – ${formatHour(hour + 1)}`,
  )
}

function emptyRowTotals(): HourlyDailyRow {
  return {
    hourRange: '',
    opening: emptyTotals(),
    received: emptyTotals(),
    produced: emptyTotals(),
    proofingWaste: emptyTotals(),
    proofingGood: emptyTotals(),
    proofingWasteRate: 0,
    fryingWaste: emptyTotals(),
    fryingGood: emptyTotals(),
    fryingWasteRate: 0,
    toppingWaste: emptyTotals(),
    toppingGood: emptyTotals(),
    toppingWasteRate: 0,
    sold: emptyTotals(),
    transfers: emptyTotals(),
    ending: emptyTotals(),
  }
}

function ratio(numerator: number, denominator: number): number {
  return denominator === 0 ? 0 : numerator / denominator
}

function rollupHourlyReport(
  input: HourlyDailyReportInput,
  sources: HourlyReportSources,
): HourlyDailyReport {
  const retardingProducedRows = sources.produce.filter((row) =>
    row.time.trim().toUpperCase() === 'RETARDING' &&
    row.remarks !== 'Received Donuts',
  )
  const retardingReceivedRows = sources.produce.filter((row) =>
    row.time.trim().toUpperCase() === 'RETARDING' &&
    row.remarks === 'Received Donuts',
  )
  const retardingProduced = sourceTotals(retardingProducedRows)
  const retardingReceived = sourceTotals(retardingReceivedRows)
  const produceByHour = new Map<string, { produced: HourlyQuantityTotals; received: HourlyQuantityTotals }>()
  const wasteByHour = new Map<string, { proofing: HourlyQuantityTotals; frying: HourlyQuantityTotals; topping: HourlyQuantityTotals }>()
  const salesByHour = new Map<string, HourlyQuantityTotals>()
  const transfersByHour = new Map<string, HourlyQuantityTotals>()

  for (const row of sources.produce) {
    if (row.time.trim().toUpperCase() === 'RETARDING') {
      continue
    }

    const key = normalizeHourRange(row.time)
    const entry = produceByHour.get(key) ?? {
      produced: emptyTotals(),
      received: emptyTotals(),
    }
    const totals = sourceTotals([row])

    if (row.remarks === 'Received Donuts') {
      entry.received = addTotals(entry.received, totals)
    } else {
      entry.produced = addTotals(entry.produced, totals)
    }

    produceByHour.set(key, entry)
  }

  for (const row of sources.waste) {
    const remark = row.remarks.trim().toLowerCase()
    if (remark !== 'proofing' && remark !== 'frying' && remark !== 'topping') {
      continue
    }

    const key = normalizeHourRange(row.time)
    const entry = wasteByHour.get(key) ?? {
      proofing: emptyTotals(),
      frying: emptyTotals(),
      topping: emptyTotals(),
    }
    entry[remark] = addTotals(entry[remark], sourceTotals([row]))
    wasteByHour.set(key, entry)
  }

  for (const row of sources.sales) {
    const key = normalizeHourRange(row.hourRange)
    const current = salesByHour.get(key) ?? emptyTotals()
    const jpopsEquivalent = row.jpopsSold * 24
    salesByHour.set(key, addTotals(current, {
      ring: row.ringSold,
      shell: row.shellSold + row.jclubSold,
      jpops: jpopsEquivalent,
      total: row.ringSold + row.shellSold + row.jclubSold + jpopsEquivalent,
    }))
  }

  for (const row of sources.transfers) {
    const key = normalizeHourRange(row.time)
    transfersByHour.set(key, addTotals(transfersByHour.get(key) ?? emptyTotals(), sourceTotals([row])))
  }

  let priorEnding: HourlyQuantityTotals = {
    ring: retardingProduced.ring,
    shell: retardingProduced.shell + retardingProduced.jpops,
    jpops: 0,
    total: retardingProduced.ring + retardingProduced.shell + retardingProduced.jpops,
  }

  const rows = createHourRanges().map((hourRange) => {
    const row = emptyRowTotals()
    const key = normalizeHourRange(hourRange)
    const produce = produceByHour.get(key)
    const waste = wasteByHour.get(key)

    row.hourRange = hourRange
    row.opening = { ...priorEnding }
    row.received = produce?.received ?? emptyTotals()
    row.produced = produce?.produced ?? emptyTotals()
    row.proofingWaste = waste?.proofing ?? emptyTotals()
    row.fryingWaste = waste?.frying ?? emptyTotals()
    row.toppingWaste = waste?.topping ?? emptyTotals()
    row.sold = salesByHour.get(key) ?? emptyTotals()
    row.transfers = transfersByHour.get(key) ?? emptyTotals()

    const beforeProofingRing = row.opening.ring + row.received.ring + row.produced.ring
    const beforeProofingShell = row.opening.shell + row.received.shell + row.received.jpops + row.produced.shell + row.produced.jpops
    row.proofingGood = {
      ring: beforeProofingRing - row.proofingWaste.ring,
      shell: beforeProofingShell - row.proofingWaste.shell - row.proofingWaste.jpops,
      jpops: 0,
      total: beforeProofingRing + beforeProofingShell - row.proofingWaste.total,
    }
    row.proofingWasteRate = ratio(
      row.proofingWaste.total,
      row.proofingGood.total + row.proofingWaste.total,
    )

    row.fryingGood = {
      ring: row.proofingGood.ring - row.fryingWaste.ring,
      shell: row.proofingGood.shell - row.fryingWaste.shell - row.fryingWaste.jpops,
      jpops: 0,
      total: row.proofingGood.total - row.fryingWaste.total,
    }
    row.fryingWasteRate = ratio(
      row.fryingWaste.total,
      row.fryingGood.total + row.fryingWaste.total,
    )

    row.toppingGood = {
      ring: row.fryingGood.ring - row.toppingWaste.ring,
      shell: row.fryingGood.shell - row.toppingWaste.shell - row.toppingWaste.jpops,
      jpops: 0,
      total: row.fryingGood.total - row.toppingWaste.total,
    }
    row.toppingWasteRate = ratio(
      row.toppingWaste.total,
      row.toppingGood.total + row.toppingWaste.total,
    )

    row.ending = {
      ring: row.toppingGood.ring - row.sold.ring - row.transfers.ring,
      shell: row.toppingGood.shell - row.sold.shell - row.sold.jpops - row.transfers.shell - row.transfers.jpops,
      jpops: 0,
      total: row.toppingGood.total - row.sold.total - row.transfers.total,
    }
    priorEnding = row.ending

    return row
  })

  const produced = sourceTotals(sources.produce.filter((row) => row.remarks !== 'Received Donuts'))
  const received = sourceTotals(sources.produce.filter((row) => row.remarks === 'Received Donuts'))
  const transferred = sourceTotals(sources.transfers)
  const sold = rows.reduce((total, row) => addTotals(total, row.sold), emptyTotals())
  const proofingWaste = rows.reduce((total, row) => addTotals(total, row.proofingWaste), emptyTotals())
  const fryingWaste = rows.reduce((total, row) => addTotals(total, row.fryingWaste), emptyTotals())
  const toppingWaste = rows.reduce((total, row) => addTotals(total, row.toppingWaste), emptyTotals())
  const totalWaste = sourceTotals(sources.waste)
  const netProducedSales: HourlyQuantityTotals = {
    ring: sold.ring - received.ring,
    shell: sold.shell + sold.jpops - received.shell - received.jpops,
    jpops: 0,
    total: sold.total - received.total,
  }
  const variance: HourlyQuantityTotals = {
    ring: produced.ring - netProducedSales.ring - transferred.ring,
    shell: produced.shell + produced.jpops - netProducedSales.shell - transferred.shell - transferred.jpops,
    jpops: 0,
    total: produced.total - netProducedSales.total - transferred.total,
  }
  const endingInventory = rows.at(-1)?.ending ?? emptyTotals()
  const tolerableVariance = produced.total * 0.03
  const tolerableWaste = produced.total * 0.01
  const excessWaste = Math.max(0, totalWaste.total - tolerableWaste)

  return {
    businessDate: input.businessDate,
    locationName: input.locationName,
    retardingProduced,
    retardingReceived,
    posSales: sources.sales.map((row): HourlyPosSalesRow => ({
      businessDate: input.businessDate,
      hourRange: row.hourRange,
      ringSold: row.ringSold,
      shellSold: row.shellSold,
      jpopsSold: row.jpopsSold,
      jclubSold: row.jclubSold,
    })),
    posWaste: sources.posWaste,
    posFoc: sources.posFoc,
    rows,
    summary: {
      produced,
      received,
      sold,
      transferred,
      netProducedSales,
      variance,
      tolerableVariance,
      proofingWaste,
      fryingWaste,
      toppingWaste,
      totalWaste,
      tolerableWaste,
      excessWaste,
      excessWasteEquivalent: excessWaste * 27,
      endingInventory,
      salesAllocation: ratio(netProducedSales.total, produced.total),
      wasteAllocation: ratio(totalWaste.total, produced.total),
      varianceAllocation: ratio(variance.total, produced.total),
    },
  }
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false
  }

  const parsed = new Date(`${value}T00:00:00.000Z`)

  return Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
}

function normalizeEntryQuantity(
  value: unknown,
  entryNumber: number,
): number | null {
  if (value === null || value === undefined || value === '') {
    return null
  }

  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new Error(`Entry ${entryNumber} quantities must be whole numbers.`)
  }

  return value
}

export async function createHourlyEntries(
  input: CreateHourlyEntriesInput,
): Promise<CreateHourlyEntriesResult> {
  if (!['produce', 'waste', 'transfers'].includes(input.kind)) {
    throw new Error('Choose Produce, Waste, or Transfers.')
  }

  if (!input.locationName.trim() || input.locationName.length > 50) {
    throw new Error('A valid location is required.')
  }

  if (!isValidDate(input.businessDate)) {
    throw new Error('Choose a valid business date.')
  }

  if (input.rows.length === 0 || input.rows.length > 100) {
    throw new Error('Submit between 1 and 100 entries at a time.')
  }

  const seenTimeCategories = new Set<string>()
  const normalizedRows: CreateHourlyEntriesInput['rows'] = []
  for (const [index, row] of input.rows.entries()) {
    if (!row.time.trim() || row.time.length > 50) {
      throw new Error(`Entry ${index + 1} needs a valid time.`)
    }

    const normalizedTime = row.time.trim().toUpperCase()
    if (!isValidDate(row.entryDate)) {
      throw new Error(`Entry ${index + 1} needs a valid date.`)
    }

    if (!row.remarks.trim() || row.remarks.length > 50) {
      throw new Error(`Entry ${index + 1} needs valid remarks.`)
    }

    const timeCategory = `${normalizedTime}\0${row.remarks.trim().toUpperCase()}`
    if (normalizedTime !== 'RETARDING' && seenTimeCategories.has(timeCategory)) {
      throw new Error(`Entry ${index + 1} repeats the ${row.time} time duration with the same category. Each category can only be entered once per duration.`)
    }
    if (normalizedTime !== 'RETARDING') seenTimeCategories.add(timeCategory)

    const shellQty = normalizeEntryQuantity(row.shellQty, index + 1)
    const ringQty = normalizeEntryQuantity(row.ringQty, index + 1)
    const jpopsQty = normalizeEntryQuantity(row.jpopsQty, index + 1)
    const quantities = [shellQty, ringQty, jpopsQty]

    const isReceivedDonuts = input.kind === 'produce' && row.remarks.trim() === 'Received Donuts'
    if (
      isReceivedDonuts
        ? quantities.every((quantity) => quantity === null)
        : quantities.every((quantity) => quantity === null || quantity === 0)
    ) {
      const message = isReceivedDonuts
        ? `Entry ${index + 1} received donuts must have at least one quantity field filled.`
        : `Entry ${index + 1} must have a quantity greater than zero.`
      throw new Error(message)
    }

    normalizedRows.push({
      ...row,
      shellQty,
      ringQty,
      jpopsQty,
    })
  }

  const syncError = await insertHourlyEntries({
    ...input,
    rows: normalizedRows,
  })

  const entryCount = input.rows.length
  return {
    success: true,
    insertedCount: entryCount,
    syncStatus: syncError ? 'pending' : 'synced',
    message: syncError
      ? `${entryCount} ${input.kind} ${entryCount === 1 ? 'entry was' : 'entries were'} saved. Synchronization is pending and will retry automatically.`
      : `${entryCount} ${input.kind} ${entryCount === 1 ? 'entry was' : 'entries were'} saved successfully.`,
  }
}

export async function getHourlyDailyReport(
  input: HourlyDailyReportInput,
): Promise<HourlyDailyReport> {
  if (!isValidDate(input.businessDate)) {
    throw new Error('Choose a valid business date.')
  }

  if (!input.locationName.trim() || input.locationName.length > 50) {
    throw new Error('A valid location is required.')
  }

  const sources = await loadHourlyReportSources(input)

  return rollupHourlyReport(input, sources)
}

export async function getHourlyRecords(
  input: HourlyRecordsInput,
): Promise<HourlyRecord[]> {
  if (!isValidDate(input.startDate) || !isValidDate(input.endDate)) {
    throw new Error('Choose a valid records date range.')
  }

  if (input.startDate > input.endDate) {
    throw new Error('The start date must be on or before the end date.')
  }

  if (!input.locationName.trim() || input.locationName.length > 50) {
    throw new Error('A valid location is required.')
  }

  return loadHourlyRecords(input)
}

export async function editHourlyRecord(
  input: UpdateHourlyRecordInput,
): Promise<UpdateHourlyRecordResult> {
  if (!['produce', 'waste', 'transfers'].includes(input.kind)) {
    throw new Error('Choose a valid transaction type.')
  }

  if (!Number.isSafeInteger(input.id) || input.id <= 0) {
    throw new Error('The selected record is invalid.')
  }

  if (!input.locationName.trim() || input.locationName.length > 50) {
    throw new Error('A valid location is required.')
  }

  if (!isValidDate(input.entryDate)) {
    throw new Error('Choose a valid record date.')
  }

  if (!input.time.trim() || input.time.length > 50) {
    throw new Error('A valid time is required.')
  }

  if (!input.remarks.trim() || input.remarks.length > 50) {
    throw new Error('Valid remarks are required.')
  }

  const quantities = [
    normalizeEntryQuantity(input.shellQty, 1),
    normalizeEntryQuantity(input.ringQty, 1),
    normalizeEntryQuantity(input.jpopsQty, 1),
  ]
  const isReceivedDonuts =
    input.kind === 'produce' && input.remarks.trim() === 'Received Donuts'
  if (!isReceivedDonuts && quantities.every((quantity) => quantity === null || quantity === 0)) {
    throw new Error('The record must have at least one quantity greater than zero.')
  }

  const syncError = await updateHourlyRecord({
    ...input,
    time: input.time.trim(),
    remarks: input.remarks.trim(),
    shellQty: quantities[0] ?? 0,
    ringQty: quantities[1] ?? 0,
    jpopsQty: quantities[2] ?? 0,
  })

  return {
    success: true,
    syncStatus: syncError ? 'pending' : 'synced',
    message: syncError
      ? `${input.kind === 'produce' ? 'Produce' : input.kind === 'waste' ? 'Waste' : 'Transfer'} record updated. Synchronization is pending and will retry automatically.`
      : `${input.kind === 'produce' ? 'Produce' : input.kind === 'waste' ? 'Waste' : 'Transfer'} record updated.`,
  }
}

export async function deleteHourlyRecord(
  input: DeleteHourlyRecordInput,
): Promise<DeleteHourlyRecordResult> {
  if (!['produce', 'waste', 'transfers'].includes(input.kind)) {
    throw new Error('Choose a valid transaction type.')
  }

  if (!Number.isSafeInteger(input.id) || input.id <= 0) {
    throw new Error('The selected record is invalid.')
  }

  if (!input.locationName.trim() || input.locationName.length > 50) {
    throw new Error('A valid location is required.')
  }

  const syncPending = await deleteHourlyRecordInRepository(input)
  const kindLabel = input.kind === 'produce'
    ? 'Produce'
    : input.kind === 'waste' ? 'Waste' : 'Transfer'

  return {
    success: true,
    syncStatus: syncPending ? 'pending' : 'synced',
    message: syncPending
      ? `${kindLabel} record deleted locally. OracleDB deletion is pending and will retry automatically.`
      : `${kindLabel} record deleted successfully.`,
  }
}
