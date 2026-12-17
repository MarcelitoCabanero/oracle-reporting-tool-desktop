import sql from 'mssql'
import { getHqDbPool } from '../database/hqdb.js'
import {
  bindDateRangesPredicate,
  compressDateRanges,
  enumerateDates,
  normalizeSqlDate,
  resolveActiveLocationName,
  type DateRangeChunk,
} from '../database/hybrid-date-split.js'
import { getLocalDbPool } from '../database/localdb.js'

import type {
  MenuItemBySalesTypeRow,
  MenuItemDataSource,
  MenuItemHybridMeta,
  MenuItemSummaryRow,
} from './menuitem.types.js'

const HQ_FALLBACK_WARNING =
  'HQ database could not be reached for dates missing in Local POS. Showing available Local POS data only (purged historical dates may be incomplete).'

const LOCATION_UNRESOLVED_WARNING =
  'Store location could not be resolved for HQ database lookup. Showing available Local POS data only.'

interface LocalFirstMenuItemSplit {
  locationName: string
  localDates: string[]
  hqDates: string[]
  localRanges: DateRangeChunk[]
  hqRanges: DateRangeChunk[]
  warning?: string
}

export interface MenuItemBySalesTypeQueryData extends MenuItemHybridMeta {
  rows: MenuItemBySalesTypeRow[]
}

export interface MenuItemSummaryQueryData extends MenuItemHybridMeta {
  rows: MenuItemSummaryRow[]
}

function toNumber(value: unknown): number {
  const n = Number(value ?? 0)
  return Number.isFinite(n) ? n : 0
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100
}

function buildHybridMeta(
  localDaysCount: number,
  hqDaysCount: number,
  warning?: string,
): MenuItemHybridMeta {
  const dataSource: MenuItemDataSource =
    localDaysCount > 0 && hqDaysCount > 0
      ? 'hybrid'
      : hqDaysCount > 0
        ? 'hq'
        : localDaysCount > 0
          ? 'local'
          : 'none'

  return {
    dataSource,
    localDaysCount,
    hqDaysCount,
    ...(warning ? { warning } : {}),
  }
}

async function resolveLocalFirstMenuItemSplit(
  dateFrom: string,
  dateTo: string,
): Promise<LocalFirstMenuItemSplit> {
  const allDates = enumerateDates(dateFrom, dateTo)
  if (allDates.length === 0) {
    return {
      locationName: '',
      localDates: [],
      hqDates: [],
      localRanges: [],
      hqRanges: [],
    }
  }

  const localPool = await getLocalDbPool()
  const localDateRes = await localPool
    .request()
    .input('dateFrom', sql.Date, dateFrom)
    .input('dateTo', sql.Date, dateTo)
    .query(`
      SELECT DISTINCT CAST(businessdate AS date) AS businessDate
      FROM dbo.v_menuitem_summary
      WHERE businessdate BETWEEN @dateFrom AND @dateTo
        AND (ISNULL(qty, 0) <> 0 OR ISNULL(grossamt, 0) <> 0)
    `)

  const localSet = new Set(
    localDateRes.recordset
      .map((row) => normalizeSqlDate(row.businessDate))
      .filter(Boolean),
  )

  const localDates = allDates.filter((d) => localSet.has(d))
  const missingDates = allDates.filter((d) => !localSet.has(d))
  const localRanges = compressDateRanges(localDates)

  if (missingDates.length === 0) {
    return {
      locationName: '',
      localDates,
      hqDates: [],
      localRanges,
      hqRanges: [],
    }
  }

  let locationName = ''
  try {
    locationName = await resolveActiveLocationName()
  } catch (error) {
    console.warn(
      'Unable to resolve active store locationName for HQDB menuitem lookup:',
      error,
    )
  }

  if (!locationName) {
    return {
      locationName: '',
      localDates,
      hqDates: [],
      localRanges,
      hqRanges: [],
      warning: LOCATION_UNRESOLVED_WARNING,
    }
  }

  const missingRanges = compressDateRanges(missingDates)

  try {
    const hqPool = await getHqDbPool()
    const hqReq = hqPool
      .request()
      .input('locationName', sql.VarChar(100), locationName)
    const missingPredicate = bindDateRangesPredicate(
      hqReq,
      'businessdate',
      missingRanges,
      'hqMiDt',
    )

    const hqDateRes = await hqReq.query(`
      SELECT DISTINCT CAST(businessdate AS date) AS businessDate
      FROM dbo.agg_daily_menuitem
      WHERE locationname = @locationName
        AND ${missingPredicate}
        AND (ISNULL(qty, 0) <> 0 OR ISNULL(gross_amount, 0) <> 0)
    `)

    const hqSet = new Set(
      hqDateRes.recordset
        .map((row) => normalizeSqlDate(row.businessDate))
        .filter(Boolean),
    )

    const hqDates = missingDates.filter((d) => hqSet.has(d))

    return {
      locationName,
      localDates,
      hqDates,
      localRanges,
      hqRanges: compressDateRanges(hqDates),
    }
  } catch (error) {
    console.warn(
      `HQDB date lookup failed on agg_daily_menuitem for ${locationName} (${dateFrom}..${dateTo}); using LocalDB data only.`,
      error,
    )
    return {
      locationName,
      localDates,
      hqDates: [],
      localRanges,
      hqRanges: [],
      warning: HQ_FALLBACK_WARNING,
    }
  }
}

async function queryLocalMenuItemsBySalesType(
  ranges: DateRangeChunk[],
): Promise<MenuItemBySalesTypeRow[]> {
  if (ranges.length === 0) return []

  const pool = await getLocalDbPool()
  const req = pool.request()
  const datePredicate = bindDateRangesPredicate(
    req,
    'businessdate',
    ranges,
    'locMiSt',
  )

  const result = await req.query(`
    SELECT
      LTRIM(RTRIM(CAST(itemnumber AS VARCHAR(50)))) AS itemnumber,
      MAX(LTRIM(RTRIM(ISNULL(itemname, '')))) AS itemname,
      SUM(ISNULL(qty, 0)) AS qty,
      SUM(
        CASE
          WHEN UPPER(LTRIM(RTRIM(ISNULL(salestype, '')))) IN ('DEL-FP', 'DEL-GRB', 'FOC', 'NORMAL')
            THEN ISNULL(netsales, 0)
          ELSE ISNULL(grossamt, 0)
        END
      ) AS grossamt,
      SUM(ISNULL(itemdiscount, 0)) AS itemdiscount,
      SUM(ISNULL(netsales, 0)) AS netsales,
      LTRIM(RTRIM(ISNULL(salestype, ''))) AS salestype
    FROM dbo.v_menuitem_summary
    WHERE ${datePredicate}
      AND (ISNULL(qty, 0) <> 0 OR ISNULL(grossamt, 0) <> 0)
    GROUP BY
      LTRIM(RTRIM(CAST(itemnumber AS VARCHAR(50)))),
      LTRIM(RTRIM(ISNULL(salestype, '')))
  `)

  return result.recordset.map((row) => ({
    itemNumber: String(row.itemnumber ?? '').trim(),
    itemName: String(row.itemname ?? '').trim(),
    qty: toNumber(row.qty),
    grossAmount: roundMoney(toNumber(row.grossamt)),
    itemDiscount: roundMoney(toNumber(row.itemdiscount)),
    netSales: roundMoney(toNumber(row.netsales)),
    salesType: String(row.salestype ?? '').trim(),
  }))
}

async function queryHqMenuItemsBySalesType(
  locationName: string,
  ranges: DateRangeChunk[],
): Promise<MenuItemBySalesTypeRow[]> {
  if (ranges.length === 0 || !locationName) return []

  const pool = await getHqDbPool()
  const req = pool
    .request()
    .input('locationName', sql.VarChar(100), locationName)
  const datePredicate = bindDateRangesPredicate(
    req,
    'businessdate',
    ranges,
    'hqMiSt',
  )

  const result = await req.query(`
    WITH HqMenuItem AS (
      SELECT
        LTRIM(RTRIM(CAST(itemnumber AS VARCHAR(50)))) AS itemnumber,
        LTRIM(RTRIM(ISNULL(itemname, ''))) AS itemname,
        ISNULL(qty, 0) AS qty,
        ISNULL(gross_amount, 0) AS gross_amount,
        ISNULL(item_discount, 0) AS item_discount,
        ISNULL(net_sales, 0) AS net_sales,
        LTRIM(RTRIM(ISNULL(
          CASE
            WHEN ordertypename IN ('Senior Citizen', 'PWD') THEN 'VAT-EX'
            WHEN ordertypename = 'Zero Rated' THEN 'Zero Rated'
            WHEN sales_type = 'Delivery FP' THEN 'DEL-FP'
            WHEN sales_type = 'Delivery Grab' THEN 'DEL-GRB'
            WHEN sales_type = 'SM Online App' THEN 'DEL-SM'
            WHEN sales_type IN ('Take Away', 'Drive Thru', 'Dine In', 'Normal') THEN 'Normal'
            WHEN sales_type = 'FOC Waste' THEN 'FOC'
            ELSE sales_type
          END,
          ''
        ))) AS salestype
      FROM dbo.agg_daily_menuitem
      WHERE locationname = @locationName
        AND ${datePredicate}
        AND (ISNULL(qty, 0) <> 0 OR ISNULL(gross_amount, 0) <> 0)
    )
    SELECT
      itemnumber,
      MAX(itemname) AS itemname,
      SUM(qty) AS qty,
      SUM(
        CASE
          WHEN UPPER(salestype) IN ('DEL-FP', 'DEL-GRB', 'FOC', 'NORMAL')
            THEN net_sales
          ELSE gross_amount
        END
      ) AS grossamt,
      SUM(item_discount) AS itemdiscount,
      SUM(net_sales) AS netsales,
      salestype
    FROM HqMenuItem
    GROUP BY
      itemnumber,
      salestype
  `)

  return result.recordset.map((row) => ({
    itemNumber: String(row.itemnumber ?? '').trim(),
    itemName: String(row.itemname ?? '').trim(),
    qty: toNumber(row.qty),
    grossAmount: roundMoney(toNumber(row.grossamt)),
    itemDiscount: roundMoney(toNumber(row.itemdiscount)),
    netSales: roundMoney(toNumber(row.netsales)),
    salesType: String(row.salestype ?? '').trim(),
  }))
}

function mergeBySalesTypeRows(
  localRows: MenuItemBySalesTypeRow[],
  hqRows: MenuItemBySalesTypeRow[],
): MenuItemBySalesTypeRow[] {
  const merged = new Map<string, MenuItemBySalesTypeRow>()

  for (const list of [localRows, hqRows]) {
    for (const row of list) {
      const key = `${row.itemNumber.trim().toUpperCase()}||${row.salesType.trim().toUpperCase()}`
      const existing = merged.get(key)
      if (!existing) {
        merged.set(key, { ...row })
      } else {
        if (!existing.itemName && row.itemName) {
          existing.itemName = row.itemName
        }
        existing.qty += row.qty
        existing.grossAmount = roundMoney(existing.grossAmount + row.grossAmount)
        existing.itemDiscount = roundMoney(
          existing.itemDiscount + row.itemDiscount,
        )
        existing.netSales = roundMoney(existing.netSales + row.netSales)
      }
    }
  }

  return Array.from(merged.values()).sort(
    (a, b) =>
      a.salesType.localeCompare(b.salesType, undefined, {
        sensitivity: 'base',
      }) ||
      a.itemNumber.localeCompare(b.itemNumber, undefined, { numeric: true }),
  )
}

async function queryLocalMenuItemSummary(
  ranges: DateRangeChunk[],
): Promise<MenuItemSummaryRow[]> {
  if (ranges.length === 0) return []

  const pool = await getLocalDbPool()
  const req = pool.request()
  const datePredicate = bindDateRangesPredicate(
    req,
    'businessdate',
    ranges,
    'locMiSum',
  )

  const result = await req.query(`
    SELECT
      LTRIM(RTRIM(CAST(itemnumber AS VARCHAR(50)))) AS itemnumber,
      MAX(LTRIM(RTRIM(ISNULL(itemname, '')))) AS itemname,
      SUM(ISNULL(qty, 0)) AS qty,
      SUM(ISNULL(grossamt, 0)) AS grossamt,
      SUM(ISNULL(itemdiscount, 0)) AS itemdiscount,
      SUM(ISNULL(netsales, 0)) AS netsales,
      LTRIM(RTRIM(ISNULL(Majorgroup, ''))) AS Majorgroup,
      LTRIM(RTRIM(ISNULL(Familygroup, ''))) AS Familygroup
    FROM dbo.v_menuitem_summary
    WHERE ${datePredicate}
      AND (ISNULL(qty, 0) <> 0 OR ISNULL(grossamt, 0) <> 0)
    GROUP BY
      LTRIM(RTRIM(CAST(itemnumber AS VARCHAR(50)))),
      LTRIM(RTRIM(ISNULL(Majorgroup, ''))),
      LTRIM(RTRIM(ISNULL(Familygroup, '')))
  `)

  return result.recordset.map((row) => ({
    itemNumber: String(row.itemnumber ?? '').trim(),
    itemName: String(row.itemname ?? '').trim(),
    qty: toNumber(row.qty),
    grossAmount: roundMoney(toNumber(row.grossamt)),
    itemDiscount: roundMoney(toNumber(row.itemdiscount)),
    netSales: roundMoney(toNumber(row.netsales)),
    majorGroup: String(row.Majorgroup ?? '').trim(),
    familyGroup: String(row.Familygroup ?? '').trim(),
  }))
}

async function queryHqMenuItemSummary(
  locationName: string,
  ranges: DateRangeChunk[],
): Promise<MenuItemSummaryRow[]> {
  if (ranges.length === 0 || !locationName) return []

  const pool = await getHqDbPool()
  const req = pool
    .request()
    .input('locationName', sql.VarChar(100), locationName)
  const datePredicate = bindDateRangesPredicate(
    req,
    'businessdate',
    ranges,
    'hqMiSum',
  )

  const result = await req.query(`
    SELECT
      LTRIM(RTRIM(CAST(itemnumber AS VARCHAR(50)))) AS itemnumber,
      MAX(LTRIM(RTRIM(ISNULL(itemname, '')))) AS itemname,
      SUM(ISNULL(qty, 0)) AS qty,
      SUM(ISNULL(gross_amount, 0)) AS grossamt,
      SUM(ISNULL(item_discount, 0)) AS itemdiscount,
      SUM(ISNULL(net_sales, 0)) AS netsales,
      LTRIM(RTRIM(ISNULL(majorgroup, ''))) AS Majorgroup,
      LTRIM(RTRIM(ISNULL(familygroup, ''))) AS Familygroup
    FROM dbo.agg_daily_menuitem
    WHERE locationname = @locationName
      AND ${datePredicate}
      AND (ISNULL(qty, 0) <> 0 OR ISNULL(gross_amount, 0) <> 0)
    GROUP BY
      LTRIM(RTRIM(CAST(itemnumber AS VARCHAR(50)))),
      LTRIM(RTRIM(ISNULL(majorgroup, ''))),
      LTRIM(RTRIM(ISNULL(familygroup, '')))
  `)

  return result.recordset.map((row) => ({
    itemNumber: String(row.itemnumber ?? '').trim(),
    itemName: String(row.itemname ?? '').trim(),
    qty: toNumber(row.qty),
    grossAmount: roundMoney(toNumber(row.grossamt)),
    itemDiscount: roundMoney(toNumber(row.itemdiscount)),
    netSales: roundMoney(toNumber(row.netsales)),
    majorGroup: String(row.Majorgroup ?? '').trim(),
    familyGroup: String(row.Familygroup ?? '').trim(),
  }))
}

function mergeSummaryRows(
  localRows: MenuItemSummaryRow[],
  hqRows: MenuItemSummaryRow[],
): MenuItemSummaryRow[] {
  const merged = new Map<string, MenuItemSummaryRow>()

  for (const list of [localRows, hqRows]) {
    for (const row of list) {
      const key = `${row.itemNumber.trim().toUpperCase()}||${row.majorGroup.trim().toUpperCase()}||${row.familyGroup.trim().toUpperCase()}`
      const existing = merged.get(key)
      if (!existing) {
        merged.set(key, { ...row })
      } else {
        if (!existing.itemName && row.itemName) {
          existing.itemName = row.itemName
        }
        existing.qty += row.qty
        existing.grossAmount = roundMoney(existing.grossAmount + row.grossAmount)
        existing.itemDiscount = roundMoney(
          existing.itemDiscount + row.itemDiscount,
        )
        existing.netSales = roundMoney(existing.netSales + row.netSales)
      }
    }
  }

  return Array.from(merged.values()).sort(
    (a, b) =>
      a.itemNumber.localeCompare(b.itemNumber, undefined, { numeric: true }) ||
      a.majorGroup.localeCompare(b.majorGroup, undefined, {
        sensitivity: 'base',
      }) ||
      a.familyGroup.localeCompare(b.familyGroup, undefined, {
        sensitivity: 'base',
      }),
  )
}

export async function getMenuItemsBySalesType(
  dateFrom: string,
  dateTo: string,
): Promise<MenuItemBySalesTypeQueryData> {
  const split = await resolveLocalFirstMenuItemSplit(dateFrom, dateTo)

  let warning = split.warning
  let effectiveHqDaysCount = split.hqDates.length

  const [localRows, hqRows] = await Promise.all([
    queryLocalMenuItemsBySalesType(split.localRanges),
    split.hqRanges.length > 0 && split.locationName
      ? queryHqMenuItemsBySalesType(split.locationName, split.hqRanges).catch(
          (error) => {
            console.warn(
              'HQDB Menu Item by Sales Type query failed; using LocalDB data only:',
              error,
            )
            effectiveHqDaysCount = 0
            warning = HQ_FALLBACK_WARNING
            return [] as MenuItemBySalesTypeRow[]
          },
        )
      : Promise.resolve([] as MenuItemBySalesTypeRow[]),
  ])

  return {
    rows: mergeBySalesTypeRows(localRows, hqRows),
    ...buildHybridMeta(split.localDates.length, effectiveHqDaysCount, warning),
  }
}

export async function getMenuItemSummary(
  dateFrom: string,
  dateTo: string,
): Promise<MenuItemSummaryQueryData> {
  const split = await resolveLocalFirstMenuItemSplit(dateFrom, dateTo)

  let warning = split.warning
  let effectiveHqDaysCount = split.hqDates.length

  const [localRows, hqRows] = await Promise.all([
    queryLocalMenuItemSummary(split.localRanges),
    split.hqRanges.length > 0 && split.locationName
      ? queryHqMenuItemSummary(split.locationName, split.hqRanges).catch(
          (error) => {
            console.warn(
              'HQDB Menu Item Summary query failed; using LocalDB data only:',
              error,
            )
            effectiveHqDaysCount = 0
            warning = HQ_FALLBACK_WARNING
            return [] as MenuItemSummaryRow[]
          },
        )
      : Promise.resolve([] as MenuItemSummaryRow[]),
  ])

  return {
    rows: mergeSummaryRows(localRows, hqRows),
    ...buildHybridMeta(split.localDates.length, effectiveHqDaysCount, warning),
  }
}
