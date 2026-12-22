import sql from 'mssql'
import { getHqDbPool } from '../database/hqdb.js'
import {
  bindDateRangesPredicate,
  splitDateRangeByHqPosted,
  type DateRangeChunk,
} from '../database/hybrid-date-split.js'
import { getLocalDbPool } from '../database/localdb.js'
import { runDatabaseMigrations } from '../database/migrations.js'
import { getDatabaseSqlConfig } from '../settings/settings.service.js'
import type {
  ViberSalesLastHourRow,
  ViberSalesMetrics,
} from './viber-sales.types.js'

export interface SavedViberSalesRecord {
  eodId: number
  locationName: string
  businessDate: string
  status: 'Pending' | 'Verified'
  managerName: string
  remarks: string
  verifiedBy: string | null
  verifiedAt: string | null
  submittedBy: string | null
  submittedAt: string | null
  updatedAt: string | null
  syncId: string | null
  headqSyncedAt: string | null
  headqSyncError: string | null
  metrics: ViberSalesMetrics
}

export interface DailyDiscountsResult {
  scQty: number
  scAmt: number
  pwdQty: number
  pwdAmt: number
  empQty: number
  empAmt: number
  warning?: string
}

export interface MenuItemHighlightsResult {
  familyTreatsQty: number
  hotFoodQty: number
  premiumDonutsQty: number
  sigDrinks20gQty: number
  sigDrinks10gQty: number
  merchandiseQty: number
  merchandiseAmt: number
  ecoBagQty: number
  ecoBagAmt: number
}

export interface ChannelSalesResult {
  foodPandaQty: number
  foodPandaAmt: number
  grabQty: number
  grabAmt: number
  driveThruQty: number
  driveThruAmt: number
  smOnlineQty: number
  smOnlineAmt: number
  warning?: string
}

const viberSalesSchema = `
  IF OBJECT_ID(N'dbo.dts_viber_sales_eod', N'U') IS NULL
  BEGIN
    CREATE TABLE dbo.dts_viber_sales_eod (
      eod_id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_dts_viber_sales_eod PRIMARY KEY,
      locationname VARCHAR(50) NOT NULL,
      businessdate DATE NOT NULL,
      status VARCHAR(20) NOT NULL CONSTRAINT DF_dts_viber_sales_eod_status DEFAULT ('Pending'),
      manager_name NVARCHAR(120) NOT NULL,
      remarks NVARCHAR(1000) NULL,
      verified_by NVARCHAR(120) NULL,
      verified_at DATETIME2(7) NULL,
      last_transaction_time VARCHAR(20) NULL,
      net_sales DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_net_sales DEFAULT (0),
      target_net_sales DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_target_net_sales DEFAULT (0),
      net_sales_achieve_pct DECIMAL(9,2) NOT NULL CONSTRAINT DF_vse_net_sales_achieve_pct DEFAULT (0),
      cum_net_sales DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_cum_net_sales DEFAULT (0),
      monthly_target_net_sales DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_monthly_target_net_sales DEFAULT (0),
      cum_achieve_pct DECIMAL(9,2) NOT NULL CONSTRAINT DF_vse_cum_achieve_pct DEFAULT (0),
      customer_count INT NOT NULL CONSTRAINT DF_vse_customer_count DEFAULT (0),
      apc DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_apc DEFAULT (0),
      man_hours DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_man_hours DEFAULT (0),
      cost_of_staff DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_cost_of_staff DEFAULT (0),
      cs_pct DECIMAL(9,2) NOT NULL CONSTRAINT DF_vse_cs_pct DEFAULT (0),
      sc_disc_qty INT NOT NULL CONSTRAINT DF_vse_sc_disc_qty DEFAULT (0),
      sc_disc_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_sc_disc_amt DEFAULT (0),
      pwd_disc_qty INT NOT NULL CONSTRAINT DF_vse_pwd_disc_qty DEFAULT (0),
      pwd_disc_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_pwd_disc_amt DEFAULT (0),
      emp_disc_qty INT NOT NULL CONSTRAINT DF_vse_emp_disc_qty DEFAULT (0),
      emp_disc_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_emp_disc_amt DEFAULT (0),
      donut_sold_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_donut_sold_qty DEFAULT (0),
      donut_sold_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_donut_sold_amt DEFAULT (0),
      beverage_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_beverage_qty DEFAULT (0),
      beverage_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_beverage_amt DEFAULT (0),
      jpops_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_jpops_qty DEFAULT (0),
      jpops_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_jpops_amt DEFAULT (0),
      jclub_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_jclub_qty DEFAULT (0),
      jclub_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_jclub_amt DEFAULT (0),
      pastry_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_pastry_qty DEFAULT (0),
      pastry_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_pastry_amt DEFAULT (0),
      jcool_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_jcool_qty DEFAULT (0),
      jcool_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_jcool_amt DEFAULT (0),
      family_treats_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_family_treats_qty DEFAULT (0),
      hot_food_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_hot_food_qty DEFAULT (0),
      premium_donuts_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_premium_donuts_qty DEFAULT (0),
      sig_drinks_20g_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_sig_drinks_20g_qty DEFAULT (0),
      sig_drinks_10g_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_sig_drinks_10g_qty DEFAULT (0),
      merchandise_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_merchandise_qty DEFAULT (0),
      merchandise_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_merchandise_amt DEFAULT (0),
      eco_bag_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_eco_bag_qty DEFAULT (0),
      eco_bag_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_eco_bag_amt DEFAULT (0),
      food_panda_qty INT NOT NULL CONSTRAINT DF_vse_food_panda_qty DEFAULT (0),
      food_panda_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_food_panda_amt DEFAULT (0),
      grab_qty INT NOT NULL CONSTRAINT DF_vse_grab_qty DEFAULT (0),
      grab_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_grab_amt DEFAULT (0),
      drive_thru_qty INT NOT NULL CONSTRAINT DF_vse_drive_thru_qty DEFAULT (0),
      drive_thru_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_drive_thru_amt DEFAULT (0),
      sm_online_qty INT NOT NULL CONSTRAINT DF_vse_sm_online_qty DEFAULT (0),
      sm_online_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_sm_online_amt DEFAULT (0),
      waste_plain_wp DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_waste_plain_wp DEFAULT (0),
      waste_topping_wt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_waste_topping_wt DEFAULT (0),
      waste_dough_pcs DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_waste_dough_pcs DEFAULT (0),
      waste_dough_grams DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_waste_dough_grams DEFAULT (0),
      raw_waste DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_raw_waste DEFAULT (0),
      waste_frozen_dough DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_waste_frozen_dough DEFAULT (0),
      waste_estimate_we DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_waste_estimate_we DEFAULT (0),
      waste_plain_wpl DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_waste_plain_wpl DEFAULT (0),
      waste_sales_ws DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_waste_sales_ws DEFAULT (0),
      waste_jpops_boxes DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_waste_jpops_boxes DEFAULT (0),
      staff_meal_pcs DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_staff_meal_pcs DEFAULT (0),
      alloc_sold_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_alloc_sold_qty DEFAULT (0),
      alloc_sold_pct DECIMAL(9,2) NOT NULL CONSTRAINT DF_vse_alloc_sold_pct DEFAULT (0),
      alloc_foc_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_alloc_foc_qty DEFAULT (0),
      alloc_foc_pct DECIMAL(9,2) NOT NULL CONSTRAINT DF_vse_alloc_foc_pct DEFAULT (0),
      alloc_waste_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_alloc_waste_qty DEFAULT (0),
      alloc_waste_pct DECIMAL(9,2) NOT NULL CONSTRAINT DF_vse_alloc_waste_pct DEFAULT (0),
      alloc_buffer_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_alloc_buffer_qty DEFAULT (0),
      alloc_buffer_pct DECIMAL(9,2) NOT NULL CONSTRAINT DF_vse_alloc_buffer_pct DEFAULT (0),
      alloc_variance_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_alloc_variance_qty DEFAULT (0),
      alloc_variance_pct DECIMAL(9,2) NOT NULL CONSTRAINT DF_vse_alloc_variance_pct DEFAULT (0),
      alloc_transfer_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_alloc_transfer_qty DEFAULT (0),
      alloc_transfer_pct DECIMAL(9,2) NOT NULL CONSTRAINT DF_vse_alloc_transfer_pct DEFAULT (0),
      alloc_produced_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_alloc_produced_qty DEFAULT (0),
      last_4_hours_json NVARCHAR(MAX) NULL,
      submitted_by VARCHAR(50) NULL,
      submitted_at DATETIME2(7) NOT NULL CONSTRAINT DF_dts_viber_sales_eod_submitted_at DEFAULT (DATEADD(HOUR, 8, SYSUTCDATETIME())),
      updated_at DATETIME2(7) NOT NULL CONSTRAINT DF_dts_viber_sales_eod_updated_at DEFAULT (DATEADD(HOUR, 8, SYSUTCDATETIME())),
      sync_id UNIQUEIDENTIFIER NULL CONSTRAINT DF_dts_viber_sales_eod_sync_id DEFAULT (NEWID()),
      headq_synced_at DATETIME2(7) NULL,
      headq_sync_error NVARCHAR(1000) NULL,
      CONSTRAINT CK_dts_viber_sales_eod_status CHECK (status IN ('Pending', 'Verified'))
    );
  END;
  IF COL_LENGTH(N'dbo.dts_viber_sales_eod', N'food_panda_qty') IS NULL
    ALTER TABLE dbo.dts_viber_sales_eod ADD food_panda_qty INT NOT NULL CONSTRAINT DF_vse_food_panda_qty DEFAULT (0);
  IF COL_LENGTH(N'dbo.dts_viber_sales_eod', N'food_panda_amt') IS NULL
    ALTER TABLE dbo.dts_viber_sales_eod ADD food_panda_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_food_panda_amt DEFAULT (0);
  IF COL_LENGTH(N'dbo.dts_viber_sales_eod', N'grab_qty') IS NULL
    ALTER TABLE dbo.dts_viber_sales_eod ADD grab_qty INT NOT NULL CONSTRAINT DF_vse_grab_qty DEFAULT (0);
  IF COL_LENGTH(N'dbo.dts_viber_sales_eod', N'grab_amt') IS NULL
    ALTER TABLE dbo.dts_viber_sales_eod ADD grab_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_grab_amt DEFAULT (0);
  IF COL_LENGTH(N'dbo.dts_viber_sales_eod', N'drive_thru_qty') IS NULL
    ALTER TABLE dbo.dts_viber_sales_eod ADD drive_thru_qty INT NOT NULL CONSTRAINT DF_vse_drive_thru_qty DEFAULT (0);
  IF COL_LENGTH(N'dbo.dts_viber_sales_eod', N'drive_thru_amt') IS NULL
    ALTER TABLE dbo.dts_viber_sales_eod ADD drive_thru_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_drive_thru_amt DEFAULT (0);
  IF COL_LENGTH(N'dbo.dts_viber_sales_eod', N'sm_online_qty') IS NULL
    ALTER TABLE dbo.dts_viber_sales_eod ADD sm_online_qty INT NOT NULL CONSTRAINT DF_vse_sm_online_qty DEFAULT (0);
  IF COL_LENGTH(N'dbo.dts_viber_sales_eod', N'sm_online_amt') IS NULL
    ALTER TABLE dbo.dts_viber_sales_eod ADD sm_online_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_sm_online_amt DEFAULT (0);
  IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.dts_viber_sales_eod')
      AND name = N'UX_dts_viber_sales_eod_location_date'
  )
    CREATE UNIQUE INDEX UX_dts_viber_sales_eod_location_date
      ON dbo.dts_viber_sales_eod(locationname, businessdate);
  IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.dts_viber_sales_eod')
      AND name = N'UX_dts_viber_sales_eod_sync_id'
  )
    CREATE UNIQUE INDEX UX_dts_viber_sales_eod_sync_id
      ON dbo.dts_viber_sales_eod(sync_id) WHERE sync_id IS NOT NULL;
`

let hqReadyTarget: string | null = null
let syncingEods: Promise<number> | null = null

function toNum(value: unknown): number {
  const n = Number(value ?? 0)
  return Number.isFinite(n) ? n : 0
}

function round2(value: number): number {
  return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100
}

function formatDateOnly(value: unknown): string {
  if (!value) return ''
  if (value instanceof Date) {
    const year = value.getUTCFullYear()
    const month = String(value.getUTCMonth() + 1).padStart(2, '0')
    const day = String(value.getUTCDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  }
  const str = String(value)
  return str.includes('T') ? (str.split('T')[0] ?? str) : str.slice(0, 10)
}

function formatTimestamp(value: unknown): string | null {
  if (!value) return null
  if (value instanceof Date) {
    const y = value.getUTCFullYear()
    const m = String(value.getUTCMonth() + 1).padStart(2, '0')
    const d = String(value.getUTCDate()).padStart(2, '0')
    const hh = String(value.getUTCHours()).padStart(2, '0')
    const mm = String(value.getUTCMinutes()).padStart(2, '0')
    return `${y}-${m}-${d} ${hh}:${mm}`
  }
  const str = String(value).trim()
  return str || null
}

function formatSqlDateTimeTo12Hour(value: unknown): string {
  if (!value) return ''
  const str = String(value).trim()
  // Expected SQL CONVERT(..., 120): "YYYY-MM-DD HH:MM:SS"
  const match = str.match(/\b(\d{2}):(\d{2})(?::\d{2})?/)
  if (!match) return ''
  const hour24 = Number(match[1])
  const minute = match[2]
  if (!Number.isFinite(hour24) || hour24 < 0 || hour24 > 23) return ''
  const period = hour24 >= 12 ? 'PM' : 'AM'
  const hour12 = hour24 % 12 || 12
  return `${hour12}:${minute}${period}`
}

function parseLastFourHours(raw: unknown): ViberSalesLastHourRow[] {
  if (typeof raw !== 'string' || !raw.trim()) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
      .map((item) => ({
        hourLabel: String(item.hourLabel ?? ''),
        ringQty: toNum(item.ringQty),
        shellQty: toNum(item.shellQty),
      }))
      .filter((item) => item.hourLabel.length > 0)
  } catch {
    return []
  }
}

function mapRowToSavedRecord(row: Record<string, unknown>): SavedViberSalesRecord {
  const statusRaw = String(row.status ?? 'Pending').trim().toLowerCase()
  const status: 'Pending' | 'Verified' = statusRaw === 'verified' ? 'Verified' : 'Pending'

  return {
    eodId: Number(row.eod_id ?? 0),
    locationName: String(row.locationname ?? '').trim(),
    businessDate: formatDateOnly(row.businessdate),
    status,
    managerName: String(row.manager_name ?? '').trim(),
    remarks: String(row.remarks ?? ''),
    verifiedBy: row.verified_by ? String(row.verified_by).trim() : null,
    verifiedAt: formatTimestamp(row.verified_at),
    submittedBy: row.submitted_by ? String(row.submitted_by).trim() : null,
    submittedAt: formatTimestamp(row.submitted_at),
    updatedAt: formatTimestamp(row.updated_at),
    syncId: row.sync_id ? String(row.sync_id) : null,
    headqSyncedAt: formatTimestamp(row.headq_synced_at),
    headqSyncError: row.headq_sync_error ? String(row.headq_sync_error) : null,
    metrics: {
      sales: {
        netSales: toNum(row.net_sales),
        targetNetSales: toNum(row.target_net_sales),
        achievePct: toNum(row.net_sales_achieve_pct),
        cumNetSales: toNum(row.cum_net_sales),
        monthlyTargetNetSales: toNum(row.monthly_target_net_sales),
        cumAchievePct: toNum(row.cum_achieve_pct),
        customerCount: Math.round(toNum(row.customer_count)),
        apc: toNum(row.apc),
      },
      manpower: {
        manHours: toNum(row.man_hours),
        costOfStaff: toNum(row.cost_of_staff),
        csPct: toNum(row.cs_pct),
      },
      discounts: {
        scQty: Math.round(toNum(row.sc_disc_qty)),
        scAmt: toNum(row.sc_disc_amt),
        pwdQty: Math.round(toNum(row.pwd_disc_qty)),
        pwdAmt: toNum(row.pwd_disc_amt),
        empQty: Math.round(toNum(row.emp_disc_qty)),
        empAmt: toNum(row.emp_disc_amt),
      },
      msrCategories: {
        donutQty: toNum(row.donut_sold_qty),
        donutAmt: toNum(row.donut_sold_amt),
        beverageQty: toNum(row.beverage_qty),
        beverageAmt: toNum(row.beverage_amt),
        jpopsQty: toNum(row.jpops_qty),
        jpopsAmt: toNum(row.jpops_amt),
        jclubQty: toNum(row.jclub_qty),
        jclubAmt: toNum(row.jclub_amt),
        pastryQty: toNum(row.pastry_qty),
        pastryAmt: toNum(row.pastry_amt),
        jcoolQty: toNum(row.jcool_qty),
        jcoolAmt: toNum(row.jcool_amt),
      },
      menuHighlights: {
        familyTreatsQty: toNum(row.family_treats_qty),
        hotFoodQty: toNum(row.hot_food_qty),
        premiumDonutsQty: toNum(row.premium_donuts_qty),
        sigDrinks20gQty: toNum(row.sig_drinks_20g_qty),
        sigDrinks10gQty: toNum(row.sig_drinks_10g_qty),
        merchandiseQty: toNum(row.merchandise_qty),
        merchandiseAmt: toNum(row.merchandise_amt),
        ecoBagQty: toNum(row.eco_bag_qty),
        ecoBagAmt: toNum(row.eco_bag_amt),
      },
      channels: {
        foodPandaQty: Math.round(toNum(row.food_panda_qty)),
        foodPandaAmt: toNum(row.food_panda_amt),
        grabQty: Math.round(toNum(row.grab_qty)),
        grabAmt: toNum(row.grab_amt),
        driveThruQty: Math.round(toNum(row.drive_thru_qty)),
        driveThruAmt: toNum(row.drive_thru_amt),
        smOnlineQty: Math.round(toNum(row.sm_online_qty)),
        smOnlineAmt: toNum(row.sm_online_amt),
      },
      donutWaste: {
        wp: toNum(row.waste_plain_wp),
        wt: toNum(row.waste_topping_wt),
        wasteDoughPcs: toNum(row.waste_dough_pcs),
        wasteDoughGrams: toNum(row.waste_dough_grams),
        rawWaste: toNum(row.raw_waste),
        wFrozenDough: toNum(row.waste_frozen_dough),
        we: toNum(row.waste_estimate_we),
        wpl: toNum(row.waste_plain_wpl),
        ws: toNum(row.waste_sales_ws),
        wJpopsBoxes: toNum(row.waste_jpops_boxes),
        staffMealPcs: toNum(row.staff_meal_pcs),
      },
      allocation: {
        soldQty: toNum(row.alloc_sold_qty),
        soldPct: toNum(row.alloc_sold_pct),
        focQty: toNum(row.alloc_foc_qty),
        focPct: toNum(row.alloc_foc_pct),
        wasteQty: toNum(row.alloc_waste_qty),
        wastePct: toNum(row.alloc_waste_pct),
        bufferQty: toNum(row.alloc_buffer_qty),
        bufferPct: toNum(row.alloc_buffer_pct),
        varianceQty: toNum(row.alloc_variance_qty),
        variancePct: toNum(row.alloc_variance_pct),
        transferQty: toNum(row.alloc_transfer_qty),
        transferPct: toNum(row.alloc_transfer_pct),
        producedQty: toNum(row.alloc_produced_qty),
      },
      lastFourHours: parseLastFourHours(row.last_4_hours_json),
      lastTransactionTime: String(row.last_transaction_time ?? '').trim(),
    },
  }
}

async function ensureLocalTable(pool: sql.ConnectionPool): Promise<void> {
  await runDatabaseMigrations(pool, 'checkpostingdb')
  await pool.request().query(viberSalesSchema)
}

async function ensureHqTable(): Promise<sql.ConnectionPool> {
  const config = await getDatabaseSqlConfig('hq')
  const target = `${config.server}/${config.database}`
  const pool = await getHqDbPool()
  if (hqReadyTarget !== target) {
    await runDatabaseMigrations(pool, 'oracledb')
    await pool.request().query(viberSalesSchema)
    hqReadyTarget = target
  }
  return pool
}

function bindMetricsInputs(request: sql.Request, metrics: ViberSalesMetrics): void {
  request
    .input('lastTransactionTime', sql.VarChar(20), metrics.lastTransactionTime || null)
    .input('netSales', sql.Decimal(18, 2), round2(metrics.sales.netSales))
    .input('targetNetSales', sql.Decimal(18, 2), round2(metrics.sales.targetNetSales))
    .input('netSalesAchievePct', sql.Decimal(9, 2), round2(metrics.sales.achievePct))
    .input('cumNetSales', sql.Decimal(18, 2), round2(metrics.sales.cumNetSales))
    .input('monthlyTargetNetSales', sql.Decimal(18, 2), round2(metrics.sales.monthlyTargetNetSales))
    .input('cumAchievePct', sql.Decimal(9, 2), round2(metrics.sales.cumAchievePct))
    .input('customerCount', sql.Int, Math.round(metrics.sales.customerCount))
    .input('apc', sql.Decimal(18, 2), round2(metrics.sales.apc))
    .input('manHours', sql.Decimal(18, 2), round2(metrics.manpower.manHours))
    .input('costOfStaff', sql.Decimal(18, 2), round2(metrics.manpower.costOfStaff))
    .input('csPct', sql.Decimal(9, 2), round2(metrics.manpower.csPct))
    .input('scDiscQty', sql.Int, Math.round(metrics.discounts.scQty))
    .input('scDiscAmt', sql.Decimal(18, 2), round2(metrics.discounts.scAmt))
    .input('pwdDiscQty', sql.Int, Math.round(metrics.discounts.pwdQty))
    .input('pwdDiscAmt', sql.Decimal(18, 2), round2(metrics.discounts.pwdAmt))
    .input('empDiscQty', sql.Int, Math.round(metrics.discounts.empQty))
    .input('empDiscAmt', sql.Decimal(18, 2), round2(metrics.discounts.empAmt))
    .input('donutSoldQty', sql.Decimal(18, 2), round2(metrics.msrCategories.donutQty))
    .input('donutSoldAmt', sql.Decimal(18, 2), round2(metrics.msrCategories.donutAmt))
    .input('beverageQty', sql.Decimal(18, 2), round2(metrics.msrCategories.beverageQty))
    .input('beverageAmt', sql.Decimal(18, 2), round2(metrics.msrCategories.beverageAmt))
    .input('jpopsQty', sql.Decimal(18, 2), round2(metrics.msrCategories.jpopsQty))
    .input('jpopsAmt', sql.Decimal(18, 2), round2(metrics.msrCategories.jpopsAmt))
    .input('jclubQty', sql.Decimal(18, 2), round2(metrics.msrCategories.jclubQty))
    .input('jclubAmt', sql.Decimal(18, 2), round2(metrics.msrCategories.jclubAmt))
    .input('pastryQty', sql.Decimal(18, 2), round2(metrics.msrCategories.pastryQty))
    .input('pastryAmt', sql.Decimal(18, 2), round2(metrics.msrCategories.pastryAmt))
    .input('jcoolQty', sql.Decimal(18, 2), round2(metrics.msrCategories.jcoolQty))
    .input('jcoolAmt', sql.Decimal(18, 2), round2(metrics.msrCategories.jcoolAmt))
    .input('familyTreatsQty', sql.Decimal(18, 2), round2(metrics.menuHighlights.familyTreatsQty))
    .input('hotFoodQty', sql.Decimal(18, 2), round2(metrics.menuHighlights.hotFoodQty))
    .input('premiumDonutsQty', sql.Decimal(18, 2), round2(metrics.menuHighlights.premiumDonutsQty))
    .input('sigDrinks20gQty', sql.Decimal(18, 2), round2(metrics.menuHighlights.sigDrinks20gQty))
    .input('sigDrinks10gQty', sql.Decimal(18, 2), round2(metrics.menuHighlights.sigDrinks10gQty))
    .input('merchandiseQty', sql.Decimal(18, 2), round2(metrics.menuHighlights.merchandiseQty))
    .input('merchandiseAmt', sql.Decimal(18, 2), round2(metrics.menuHighlights.merchandiseAmt))
    .input('ecoBagQty', sql.Decimal(18, 2), round2(metrics.menuHighlights.ecoBagQty))
    .input('ecoBagAmt', sql.Decimal(18, 2), round2(metrics.menuHighlights.ecoBagAmt))
    .input('foodPandaQty', sql.Int, Math.round(metrics.channels.foodPandaQty))
    .input('foodPandaAmt', sql.Decimal(18, 2), round2(metrics.channels.foodPandaAmt))
    .input('grabQty', sql.Int, Math.round(metrics.channels.grabQty))
    .input('grabAmt', sql.Decimal(18, 2), round2(metrics.channels.grabAmt))
    .input('driveThruQty', sql.Int, Math.round(metrics.channels.driveThruQty))
    .input('driveThruAmt', sql.Decimal(18, 2), round2(metrics.channels.driveThruAmt))
    .input('smOnlineQty', sql.Int, Math.round(metrics.channels.smOnlineQty))
    .input('smOnlineAmt', sql.Decimal(18, 2), round2(metrics.channels.smOnlineAmt))
    .input('wastePlainWp', sql.Decimal(18, 2), round2(metrics.donutWaste.wp))
    .input('wasteToppingWt', sql.Decimal(18, 2), round2(metrics.donutWaste.wt))
    .input('wasteDoughPcs', sql.Decimal(18, 2), round2(metrics.donutWaste.wasteDoughPcs))
    .input('wasteDoughGrams', sql.Decimal(18, 2), round2(metrics.donutWaste.wasteDoughGrams))
    .input('rawWaste', sql.Decimal(18, 2), round2(metrics.donutWaste.rawWaste))
    .input('wasteFrozenDough', sql.Decimal(18, 2), round2(metrics.donutWaste.wFrozenDough))
    .input('wasteEstimateWe', sql.Decimal(18, 2), round2(metrics.donutWaste.we))
    .input('wastePlainWpl', sql.Decimal(18, 2), round2(metrics.donutWaste.wpl))
    .input('wasteSalesWs', sql.Decimal(18, 2), round2(metrics.donutWaste.ws))
    .input('wasteJpopsBoxes', sql.Decimal(18, 2), round2(metrics.donutWaste.wJpopsBoxes))
    .input('staffMealPcs', sql.Decimal(18, 2), round2(metrics.donutWaste.staffMealPcs))
    .input('allocSoldQty', sql.Decimal(18, 2), round2(metrics.allocation.soldQty))
    .input('allocSoldPct', sql.Decimal(9, 2), round2(metrics.allocation.soldPct))
    .input('allocFocQty', sql.Decimal(18, 2), round2(metrics.allocation.focQty))
    .input('allocFocPct', sql.Decimal(9, 2), round2(metrics.allocation.focPct))
    .input('allocWasteQty', sql.Decimal(18, 2), round2(metrics.allocation.wasteQty))
    .input('allocWastePct', sql.Decimal(9, 2), round2(metrics.allocation.wastePct))
    .input('allocBufferQty', sql.Decimal(18, 2), round2(metrics.allocation.bufferQty))
    .input('allocBufferPct', sql.Decimal(9, 2), round2(metrics.allocation.bufferPct))
    .input('allocVarianceQty', sql.Decimal(18, 2), round2(metrics.allocation.varianceQty))
    .input('allocVariancePct', sql.Decimal(9, 2), round2(metrics.allocation.variancePct))
    .input('allocTransferQty', sql.Decimal(18, 2), round2(metrics.allocation.transferQty))
    .input('allocTransferPct', sql.Decimal(9, 2), round2(metrics.allocation.transferPct))
    .input('allocProducedQty', sql.Decimal(18, 2), round2(metrics.allocation.producedQty))
    .input('last4HoursJson', sql.NVarChar(sql.MAX), JSON.stringify(metrics.lastFourHours))
}

async function queryLocalDiscountsForRanges(
  ranges: DateRangeChunk[],
): Promise<Omit<DailyDiscountsResult, 'warning'>> {
  if (ranges.length === 0) {
    return { scQty: 0, scAmt: 0, pwdQty: 0, pwdAmt: 0, empQty: 0, empAmt: 0 }
  }
  const pool = await getLocalDbPool()
  const request = pool.request()
  const filter = bindDateRangesPredicate(request, 'CAST(BusinessDate AS date)', ranges, 'locDisc')
  const res = await request.query(`
    SELECT
      COUNT(DISTINCT CASE WHEN ISNULL(LessSC, 0) > 0 THEN CheckID END) AS scQty,
      ISNULL(SUM(ISNULL(LessSC, 0)), 0) AS scAmt,
      COUNT(DISTINCT CASE WHEN ISNULL(LessPWD, 0) > 0 THEN CheckID END) AS pwdQty,
      ISNULL(SUM(ISNULL(LessPWD, 0)), 0) AS pwdAmt,
      COUNT(DISTINCT CASE
        WHEN ISNULL(lessemp, 0) > 0 OR ISNULL(lessNationalAth, 0) > 0 OR ISNULL(lessSoloparent, 0) > 0
        THEN CheckID
      END) AS empQty,
      ISNULL(SUM(ISNULL(lessemp, 0) + ISNULL(lessNationalAth, 0) + ISNULL(lessSoloparent, 0)), 0) AS empAmt
    FROM dbo.v_salesdetails
    WHERE ${filter}
  `)
  const row = res.recordset[0]
  return {
    scQty: Math.round(toNum(row?.scQty)),
    scAmt: round2(toNum(row?.scAmt)),
    pwdQty: Math.round(toNum(row?.pwdQty)),
    pwdAmt: round2(toNum(row?.pwdAmt)),
    empQty: Math.round(toNum(row?.empQty)),
    empAmt: round2(toNum(row?.empAmt)),
  }
}

async function queryHqDiscountsForRanges(
  locationName: string,
  ranges: DateRangeChunk[],
): Promise<Omit<DailyDiscountsResult, 'warning'>> {
  if (ranges.length === 0) {
    return { scQty: 0, scAmt: 0, pwdQty: 0, pwdAmt: 0, empQty: 0, empAmt: 0 }
  }
  const pool = await getHqDbPool()
  const request = pool.request()
  request.input('locationName', sql.VarChar(50), locationName)
  const filter = bindDateRangesPredicate(request, 'CAST(businessdate AS date)', ranges, 'hqDisc')
  const res = await request.query(`
    SELECT
      COUNT(DISTINCT CASE WHEN ISNULL(LessSC, 0) > 0 THEN GUESTCHECKID END) AS scQty,
      ISNULL(SUM(ISNULL(LessSC, 0)), 0) AS scAmt,
      COUNT(DISTINCT CASE WHEN ISNULL(LessPWD, 0) > 0 THEN GUESTCHECKID END) AS pwdQty,
      ISNULL(SUM(ISNULL(LessPWD, 0)), 0) AS pwdAmt,
      COUNT(DISTINCT CASE
        WHEN ISNULL(lessEMP, 0) > 0 OR ISNULL(lessNationalAth, 0) > 0 OR ISNULL(lessSoloParent, 0) > 0
        THEN GUESTCHECKID
      END) AS empQty,
      ISNULL(SUM(ISNULL(lessEMP, 0) + ISNULL(lessNationalAth, 0) + ISNULL(lessSoloParent, 0)), 0) AS empAmt
    FROM dbo.v_salesdetails
    WHERE locationname = @locationName
      AND ${filter}
  `)
  const row = res.recordset[0]
  return {
    scQty: Math.round(toNum(row?.scQty)),
    scAmt: round2(toNum(row?.scAmt)),
    pwdQty: Math.round(toNum(row?.pwdQty)),
    pwdAmt: round2(toNum(row?.pwdAmt)),
    empQty: Math.round(toNum(row?.empQty)),
    empAmt: round2(toNum(row?.empAmt)),
  }
}

export async function queryDailyDiscounts(
  businessDate: string,
  locationName: string,
): Promise<DailyDiscountsResult> {
  const split = await splitDateRangeByHqPosted(businessDate, businessDate, {
    locationName,
    sourceTable: 'v_salesdetails',
  })

  let hqData = { scQty: 0, scAmt: 0, pwdQty: 0, pwdAmt: 0, empQty: 0, empAmt: 0 }
  let localRanges = split.localRanges
  let warning = split.warning

  if (split.hqRanges.length > 0 && split.locationName) {
    try {
      hqData = await queryHqDiscountsForRanges(split.locationName, split.hqRanges)
    } catch (error) {
      console.warn('HQDB discount query failed; falling back to LocalDB:', error)
      localRanges = [{ from: businessDate, to: businessDate }]
      warning = 'HQ database could not be reached for discount history; using Local POS data.'
    }
  }

  const localData = await queryLocalDiscountsForRanges(localRanges)
  return {
    scQty: hqData.scQty + localData.scQty,
    scAmt: round2(hqData.scAmt + localData.scAmt),
    pwdQty: hqData.pwdQty + localData.pwdQty,
    pwdAmt: round2(hqData.pwdAmt + localData.pwdAmt),
    empQty: hqData.empQty + localData.empQty,
    empAmt: round2(hqData.empAmt + localData.empAmt),
    warning,
  }
}

function emptyChannelSales(): Omit<ChannelSalesResult, 'warning'> {
  return {
    foodPandaQty: 0,
    foodPandaAmt: 0,
    grabQty: 0,
    grabAmt: 0,
    driveThruQty: 0,
    driveThruAmt: 0,
    smOnlineQty: 0,
    smOnlineAmt: 0,
  }
}

async function queryLocalChannelSalesForRanges(
  ranges: DateRangeChunk[],
): Promise<Omit<ChannelSalesResult, 'warning'>> {
  if (ranges.length === 0) return emptyChannelSales()
  const pool = await getLocalDbPool()
  const request = pool.request()
  const filter = bindDateRangesPredicate(request, 'CAST(BusinessDate AS date)', ranges, 'locCh')
  const res = await request.query(`
    SELECT
      ISNULL(SUM(CASE
        WHEN LTRIM(RTRIM(ISNULL(rvctype, ''))) = 'Delivery FP' AND Transtype = 'Tender'
        THEN ISNULL(qty, 0) ELSE 0
      END), 0) AS foodPandaQty,
      ISNULL(SUM(CASE
        WHEN LTRIM(RTRIM(ISNULL(rvctype, ''))) = 'Delivery FP' AND Transtype = 'Tender'
        THEN ISNULL(amt, 0) ELSE 0
      END), 0) AS foodPandaAmt,
      ISNULL(SUM(CASE
        WHEN LTRIM(RTRIM(ISNULL(rvctype, ''))) = 'Delivery Grab' AND Transtype = 'Tender'
        THEN ISNULL(qty, 0) ELSE 0
      END), 0) AS grabQty,
      ISNULL(SUM(CASE
        WHEN LTRIM(RTRIM(ISNULL(rvctype, ''))) = 'Delivery Grab' AND Transtype = 'Tender'
        THEN ISNULL(amt, 0) ELSE 0
      END), 0) AS grabAmt,
      COUNT(DISTINCT CASE
        WHEN LTRIM(RTRIM(ISNULL(rvctype, ''))) = 'Drive Thru' AND Transtype = 'Item Sale'
        THEN CheckID
      END) AS driveThruQty,
      ISNULL(SUM(CASE
        WHEN LTRIM(RTRIM(ISNULL(rvctype, ''))) = 'Drive Thru' AND Transtype = 'Item Sale'
        THEN ISNULL(Netsales, 0) ELSE 0
      END), 0) AS driveThruAmt,
      ISNULL(SUM(CASE
        WHEN LTRIM(RTRIM(ISNULL(rvctype, ''))) = 'SM Online App' AND Transtype = 'Tender'
        THEN ISNULL(qty, 0) ELSE 0
      END), 0) AS smOnlineQty,
      ISNULL(SUM(CASE
        WHEN LTRIM(RTRIM(ISNULL(rvctype, ''))) = 'SM Online App' AND Transtype = 'Tender'
        THEN ISNULL(amt, 0) ELSE 0
      END), 0) AS smOnlineAmt
    FROM dbo.v_salesdetails
    WHERE ${filter}
      AND LTRIM(RTRIM(ISNULL(rvctype, ''))) IN ('Delivery FP', 'Delivery Grab', 'Drive Thru', 'SM Online App')
  `)
  const row = res.recordset[0]
  return {
    foodPandaQty: Math.round(toNum(row?.foodPandaQty)),
    foodPandaAmt: round2(toNum(row?.foodPandaAmt)),
    grabQty: Math.round(toNum(row?.grabQty)),
    grabAmt: round2(toNum(row?.grabAmt)),
    driveThruQty: Math.round(toNum(row?.driveThruQty)),
    driveThruAmt: round2(toNum(row?.driveThruAmt)),
    smOnlineQty: Math.round(toNum(row?.smOnlineQty)),
    smOnlineAmt: round2(toNum(row?.smOnlineAmt)),
  }
}

async function queryHqChannelSalesForRanges(
  locationName: string,
  ranges: DateRangeChunk[],
): Promise<Omit<ChannelSalesResult, 'warning'>> {
  if (ranges.length === 0) return emptyChannelSales()
  const pool = await getHqDbPool()
  const request = pool.request()
  request.input('locationName', sql.VarChar(50), locationName)
  const filter = bindDateRangesPredicate(request, 'CAST(businessdate AS date)', ranges, 'hqCh')
  const res = await request.query(`
    SELECT
      ISNULL(SUM(CASE
        WHEN LTRIM(RTRIM(ISNULL(REVENUECENTERNAME, ''))) = 'Delivery FP' AND TRANSACTIONTYPE = 'Tender'
        THEN ISNULL(LINECOUNT, 0) ELSE 0
      END), 0) AS foodPandaQty,
      ISNULL(SUM(CASE
        WHEN LTRIM(RTRIM(ISNULL(REVENUECENTERNAME, ''))) = 'Delivery FP' AND TRANSACTIONTYPE = 'Tender'
        THEN ISNULL(LINETOTAL, 0) ELSE 0
      END), 0) AS foodPandaAmt,
      ISNULL(SUM(CASE
        WHEN LTRIM(RTRIM(ISNULL(REVENUECENTERNAME, ''))) = 'Delivery Grab' AND TRANSACTIONTYPE = 'Tender'
        THEN ISNULL(LINECOUNT, 0) ELSE 0
      END), 0) AS grabQty,
      ISNULL(SUM(CASE
        WHEN LTRIM(RTRIM(ISNULL(REVENUECENTERNAME, ''))) = 'Delivery Grab' AND TRANSACTIONTYPE = 'Tender'
        THEN ISNULL(LINETOTAL, 0) ELSE 0
      END), 0) AS grabAmt,
      COUNT(DISTINCT CASE
        WHEN LTRIM(RTRIM(ISNULL(REVENUECENTERNAME, ''))) = 'Drive Thru' AND TRANSACTIONTYPE = 'Item Sale'
        THEN GUESTCHECKID
      END) AS driveThruQty,
      ISNULL(SUM(CASE
        WHEN LTRIM(RTRIM(ISNULL(REVENUECENTERNAME, ''))) = 'Drive Thru' AND TRANSACTIONTYPE = 'Item Sale'
        THEN ISNULL(netsales, 0) ELSE 0
      END), 0) AS driveThruAmt,
      ISNULL(SUM(CASE
        WHEN LTRIM(RTRIM(ISNULL(REVENUECENTERNAME, ''))) = 'SM Online App' AND TRANSACTIONTYPE = 'Tender'
        THEN ISNULL(LINECOUNT, 0) ELSE 0
      END), 0) AS smOnlineQty,
      ISNULL(SUM(CASE
        WHEN LTRIM(RTRIM(ISNULL(REVENUECENTERNAME, ''))) = 'SM Online App' AND TRANSACTIONTYPE = 'Tender'
        THEN ISNULL(LINETOTAL, 0) ELSE 0
      END), 0) AS smOnlineAmt
    FROM dbo.dts_details
    WHERE locationname = @locationName
      AND ${filter}
      AND LTRIM(RTRIM(ISNULL(REVENUECENTERNAME, ''))) IN ('Delivery FP', 'Delivery Grab', 'Drive Thru', 'SM Online App')
  `)
  const row = res.recordset[0]
  return {
    foodPandaQty: Math.round(toNum(row?.foodPandaQty)),
    foodPandaAmt: round2(toNum(row?.foodPandaAmt)),
    grabQty: Math.round(toNum(row?.grabQty)),
    grabAmt: round2(toNum(row?.grabAmt)),
    driveThruQty: Math.round(toNum(row?.driveThruQty)),
    driveThruAmt: round2(toNum(row?.driveThruAmt)),
    smOnlineQty: Math.round(toNum(row?.smOnlineQty)),
    smOnlineAmt: round2(toNum(row?.smOnlineAmt)),
  }
}

export async function queryChannelSales(
  businessDate: string,
  locationName: string,
): Promise<ChannelSalesResult> {
  const split = await splitDateRangeByHqPosted(businessDate, businessDate, {
    locationName,
    sourceTable: 'v_salesdetails',
  })

  let hqData = emptyChannelSales()
  let localRanges = split.localRanges
  let warning = split.warning

  if (split.hqRanges.length > 0 && split.locationName) {
    try {
      hqData = await queryHqChannelSalesForRanges(split.locationName, split.hqRanges)
    } catch (error) {
      console.warn('HQDB channel sales query failed; falling back to LocalDB:', error)
      localRanges = [{ from: businessDate, to: businessDate }]
      warning = 'HQ database could not be reached for delivery/channel sales; using Local POS data.'
    }
  }

  const localData = await queryLocalChannelSalesForRanges(localRanges)
  return {
    foodPandaQty: hqData.foodPandaQty + localData.foodPandaQty,
    foodPandaAmt: round2(hqData.foodPandaAmt + localData.foodPandaAmt),
    grabQty: hqData.grabQty + localData.grabQty,
    grabAmt: round2(hqData.grabAmt + localData.grabAmt),
    driveThruQty: hqData.driveThruQty + localData.driveThruQty,
    driveThruAmt: round2(hqData.driveThruAmt + localData.driveThruAmt),
    smOnlineQty: hqData.smOnlineQty + localData.smOnlineQty,
    smOnlineAmt: round2(hqData.smOnlineAmt + localData.smOnlineAmt),
    warning,
  }
}

export async function queryMenuItemHighlights(
  businessDate: string,
): Promise<MenuItemHighlightsResult> {
  const pool = await getLocalDbPool()
  const res = await pool
    .request()
    .input('businessDate', sql.Date, businessDate)
    .query(`
      SELECT
        ISNULL(SUM(CASE
          WHEN LOWER(LTRIM(RTRIM(ISNULL(Majorgroup, '')))) = 'combo'
            AND LOWER(LTRIM(RTRIM(ISNULL(Familygroup, '')))) = 'package'
            AND LTRIM(RTRIM(CAST(itemnumber AS VARCHAR(50)))) = '5111011'
          THEN ISNULL(qty, 0) ELSE 0
        END), 0) AS familyTreatsQty,
        ISNULL(SUM(CASE
          WHEN LOWER(LTRIM(RTRIM(ISNULL(Majorgroup, '')))) = 'food'
          THEN ISNULL(qty, 0) ELSE 0
        END), 0) AS hotFoodQty,
        ISNULL(SUM(CASE
          WHEN LOWER(LTRIM(RTRIM(ISNULL(Majorgroup, '')))) = 'donut'
            AND LOWER(LTRIM(RTRIM(ISNULL(Familygroup, '')))) = 'premium donut'
          THEN ISNULL(qty, 0) ELSE 0
        END), 0) AS premiumDonutsQty,
        ISNULL(SUM(CASE
          WHEN LOWER(LTRIM(RTRIM(ISNULL(Majorgroup, '')))) = 'drip coffee'
            AND LOWER(LTRIM(RTRIM(ISNULL(Familygroup, '')))) IN ('drip coffe 20g', 'drip coffee 20g')
          THEN ISNULL(qty, 0) ELSE 0
        END), 0) AS sigDrinks20gQty,
        ISNULL(SUM(CASE
          WHEN LOWER(LTRIM(RTRIM(ISNULL(Majorgroup, '')))) = 'drip coffee'
            AND LOWER(LTRIM(RTRIM(ISNULL(Familygroup, '')))) IN ('drip coffe 10g', 'drip coffee 10g')
          THEN ISNULL(qty, 0) ELSE 0
        END), 0) AS sigDrinks10gQty,
        ISNULL(SUM(CASE
          WHEN LOWER(LTRIM(RTRIM(ISNULL(Majorgroup, '')))) = 'merchandise'
            AND LOWER(LTRIM(RTRIM(ISNULL(Familygroup, '')))) = 'hardware'
          THEN ISNULL(qty, 0) ELSE 0
        END), 0) AS merchandiseQty,
        ISNULL(SUM(CASE
          WHEN LOWER(LTRIM(RTRIM(ISNULL(Majorgroup, '')))) = 'merchandise'
            AND LOWER(LTRIM(RTRIM(ISNULL(Familygroup, '')))) = 'hardware'
          THEN ISNULL(Netsales, 0) ELSE 0
        END), 0) AS merchandiseAmt,
        ISNULL(SUM(CASE
          WHEN LOWER(LTRIM(RTRIM(ISNULL(Majorgroup, '')))) = 'packaging'
            AND LOWER(LTRIM(RTRIM(ISNULL(Familygroup, '')))) = 'donut'
            AND LTRIM(RTRIM(CAST(itemnumber AS VARCHAR(50)))) IN ('30138', '8242001')
          THEN ISNULL(qty, 0) ELSE 0
        END), 0) AS ecoBagQty,
        ISNULL(SUM(CASE
          WHEN LOWER(LTRIM(RTRIM(ISNULL(Majorgroup, '')))) = 'packaging'
            AND LOWER(LTRIM(RTRIM(ISNULL(Familygroup, '')))) = 'donut'
            AND LTRIM(RTRIM(CAST(itemnumber AS VARCHAR(50)))) IN ('30138', '8242001')
          THEN ISNULL(Netsales, 0) ELSE 0
        END), 0) AS ecoBagAmt
      FROM dbo.v_menuitem_summary
      WHERE CAST(BusinessDate AS DATE) = @businessDate
        AND UPPER(LTRIM(RTRIM(ISNULL(Salestype, '')))) <> 'FOC'
    `)

  const row = res.recordset[0]
  return {
    familyTreatsQty: round2(toNum(row?.familyTreatsQty)),
    hotFoodQty: round2(toNum(row?.hotFoodQty)),
    premiumDonutsQty: round2(toNum(row?.premiumDonutsQty)),
    sigDrinks20gQty: round2(toNum(row?.sigDrinks20gQty)),
    sigDrinks10gQty: round2(toNum(row?.sigDrinks10gQty)),
    merchandiseQty: round2(toNum(row?.merchandiseQty)),
    merchandiseAmt: round2(toNum(row?.merchandiseAmt)),
    ecoBagQty: round2(toNum(row?.ecoBagQty)),
    ecoBagAmt: round2(toNum(row?.ecoBagAmt)),
  }
}

export async function queryLastTransactionTime(businessDate: string): Promise<string> {
  const pool = await getLocalDbPool()
  const revRes = await pool
    .request()
    .input('businessDate', sql.Date, businessDate)
    .query(`
      SELECT CONVERT(VARCHAR(19), MAX(busidatetime), 120) AS lastTx
      FROM dbo.v_revenue
      WHERE CAST(busidate AS DATE) = @businessDate
    `)

  const revTime = formatSqlDateTimeTo12Hour(revRes.recordset[0]?.lastTx)
  if (revTime) return revTime

  const journalRes = await pool
    .request()
    .input('businessDate', sql.Date, businessDate)
    .query(`
      SELECT CONVERT(VARCHAR(19), MAX(transDateTime), 120) AS lastTx
      FROM dbo.POS_JOURNAL_LOG
      WHERE type = 128
        AND transDateTime >= @businessDate
        AND transDateTime < DATEADD(day, 1, @businessDate)
    `)

  return formatSqlDateTimeTo12Hour(journalRes.recordset[0]?.lastTx)
}

export async function loadSavedViberSalesRecord(
  locationName: string,
  businessDate: string,
): Promise<{ record: SavedViberSalesRecord | null; hqWarning?: string }> {
  const localPool = await getLocalDbPool()
  await ensureLocalTable(localPool)

  const localRes = await localPool
    .request()
    .input('locationName', sql.VarChar(50), locationName)
    .input('businessDate', sql.Date, businessDate)
    .query(`
      SELECT TOP (1) *
      FROM dbo.dts_viber_sales_eod
      WHERE locationname = @locationName
        AND businessdate = @businessDate
    `)

  let localRecord = localRes.recordset[0]
    ? mapRowToSavedRecord(localRes.recordset[0] as Record<string, unknown>)
    : null

  let hqWarning: string | undefined

  // Check HQDB for verification status updates or records submitted from another terminal
  try {
    const hqPool = await ensureHqTable()
    const hqRes = await hqPool
      .request()
      .input('locationName', sql.VarChar(50), locationName)
      .input('businessDate', sql.Date, businessDate)
      .query(`
        SELECT TOP (1) *
        FROM dbo.dts_viber_sales_eod
        WHERE locationname = @locationName
          AND businessdate = @businessDate
      `)

    const hqRow = hqRes.recordset[0] as Record<string, unknown> | undefined
    if (hqRow) {
      const hqRecord = mapRowToSavedRecord(hqRow)
      if (hqRecord.status === 'Verified') {
        if (localRecord) {
          await localPool
            .request()
            .input('locationName', sql.VarChar(50), locationName)
            .input('businessDate', sql.Date, businessDate)
            .input('verifiedBy', sql.NVarChar(120), hqRecord.verifiedBy)
            .input('verifiedAt', sql.DateTime2, hqRow.verified_at ?? new Date())
            .query(`
              UPDATE dbo.dts_viber_sales_eod
              SET status = 'Verified',
                  verified_by = @verifiedBy,
                  verified_at = @verifiedAt,
                  headq_synced_at = COALESCE(headq_synced_at, DATEADD(HOUR, 8, SYSUTCDATETIME())),
                  headq_sync_error = NULL
              WHERE locationname = @locationName
                AND businessdate = @businessDate
            `)
          localRecord = {
            ...hqRecord,
            headqSyncedAt: localRecord.headqSyncedAt ?? hqRecord.headqSyncedAt ?? formatTimestamp(new Date()),
            headqSyncError: null,
          }
        } else {
          localRecord = {
            ...hqRecord,
            headqSyncedAt: hqRecord.headqSyncedAt ?? formatTimestamp(new Date()),
            headqSyncError: null,
          }
        }
      } else if (!localRecord) {
        localRecord = hqRecord
      }
    }
  } catch (error) {
    console.warn('Unable to check HQDB verification status for Viber Sales EOD:', error)
    hqWarning = 'HQ database could not be reached to check verification status. Showing local status.'
  }

  return { record: localRecord, hqWarning }
}

export async function saveAndSubmitViberSalesRecord(input: {
  locationName: string
  businessDate: string
  managerName: string
  remarks: string
  submittedBy: string
  metrics: ViberSalesMetrics
}): Promise<{ syncError: string | null }> {
  const localPool = await getLocalDbPool()
  await ensureLocalTable(localPool)

  // Guard 1: Check local verified lock
  const existingLocal = await localPool
    .request()
    .input('locationName', sql.VarChar(50), input.locationName)
    .input('businessDate', sql.Date, input.businessDate)
    .query(`
      SELECT TOP (1) status, verified_by
      FROM dbo.dts_viber_sales_eod
      WHERE locationname = @locationName
        AND businessdate = @businessDate
    `)

  if (String(existingLocal.recordset[0]?.status ?? '').trim().toLowerCase() === 'verified') {
    const verifier = existingLocal.recordset[0]?.verified_by
      ? ` by ${String(existingLocal.recordset[0].verified_by)}`
      : ''
    throw new Error(`This EOD report has already been verified${verifier} and is locked.`)
  }

  // Guard 2: Best-effort check HQDB in case HQ verified it since the last load
  try {
    const hqPool = await ensureHqTable()
    const existingHq = await hqPool
      .request()
      .input('locationName', sql.VarChar(50), input.locationName)
      .input('businessDate', sql.Date, input.businessDate)
      .query(`
        SELECT TOP (1) status, verified_by, verified_at
        FROM dbo.dts_viber_sales_eod
        WHERE locationname = @locationName
          AND businessdate = @businessDate
      `)

    const hqRow = existingHq.recordset[0]
    if (String(hqRow?.status ?? '').trim().toLowerCase() === 'verified') {
      await localPool
        .request()
        .input('locationName', sql.VarChar(50), input.locationName)
        .input('businessDate', sql.Date, input.businessDate)
        .input('verifiedBy', sql.NVarChar(120), hqRow.verified_by ?? null)
        .input('verifiedAt', sql.DateTime2, hqRow.verified_at ?? new Date())
        .query(`
          UPDATE dbo.dts_viber_sales_eod
          SET status = 'Verified',
              verified_by = @verifiedBy,
              verified_at = @verifiedAt,
              headq_synced_at = COALESCE(headq_synced_at, DATEADD(HOUR, 8, SYSUTCDATETIME())),
              headq_sync_error = NULL
          WHERE locationname = @locationName
            AND businessdate = @businessDate
        `)
      const verifier = hqRow.verified_by ? ` by ${String(hqRow.verified_by)}` : ''
      throw new Error(`This EOD report has already been verified${verifier} on HQ and is now locked.`)
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('already been verified')) {
      throw error
    }
    // If HQDB is unreachable, proceed with local-first save and queue for sync.
  }

  const request = localPool
    .request()
    .input('locationName', sql.VarChar(50), input.locationName)
    .input('businessDate', sql.Date, input.businessDate)
    .input('managerName', sql.NVarChar(120), input.managerName)
    .input('remarks', sql.NVarChar(1000), input.remarks || null)
    .input('submittedBy', sql.VarChar(50), input.submittedBy.slice(0, 50))

  bindMetricsInputs(request, input.metrics)

  const upsertRes = await request.query(`
    UPDATE dbo.dts_viber_sales_eod WITH (UPDLOCK, SERIALIZABLE)
    SET
      status = 'Pending',
      manager_name = @managerName,
      remarks = @remarks,
      last_transaction_time = @lastTransactionTime,
      net_sales = @netSales,
      target_net_sales = @targetNetSales,
      net_sales_achieve_pct = @netSalesAchievePct,
      cum_net_sales = @cumNetSales,
      monthly_target_net_sales = @monthlyTargetNetSales,
      cum_achieve_pct = @cumAchievePct,
      customer_count = @customerCount,
      apc = @apc,
      man_hours = @manHours,
      cost_of_staff = @costOfStaff,
      cs_pct = @csPct,
      sc_disc_qty = @scDiscQty,
      sc_disc_amt = @scDiscAmt,
      pwd_disc_qty = @pwdDiscQty,
      pwd_disc_amt = @pwdDiscAmt,
      emp_disc_qty = @empDiscQty,
      emp_disc_amt = @empDiscAmt,
      donut_sold_qty = @donutSoldQty,
      donut_sold_amt = @donutSoldAmt,
      beverage_qty = @beverageQty,
      beverage_amt = @beverageAmt,
      jpops_qty = @jpopsQty,
      jpops_amt = @jpopsAmt,
      jclub_qty = @jclubQty,
      jclub_amt = @jclubAmt,
      pastry_qty = @pastryQty,
      pastry_amt = @pastryAmt,
      jcool_qty = @jcoolQty,
      jcool_amt = @jcoolAmt,
      family_treats_qty = @familyTreatsQty,
      hot_food_qty = @hotFoodQty,
      premium_donuts_qty = @premiumDonutsQty,
      sig_drinks_20g_qty = @sigDrinks20gQty,
      sig_drinks_10g_qty = @sigDrinks10gQty,
      merchandise_qty = @merchandiseQty,
      merchandise_amt = @merchandiseAmt,
      eco_bag_qty = @ecoBagQty,
      eco_bag_amt = @ecoBagAmt,
      food_panda_qty = @foodPandaQty,
      food_panda_amt = @foodPandaAmt,
      grab_qty = @grabQty,
      grab_amt = @grabAmt,
      drive_thru_qty = @driveThruQty,
      drive_thru_amt = @driveThruAmt,
      sm_online_qty = @smOnlineQty,
      sm_online_amt = @smOnlineAmt,
      waste_plain_wp = @wastePlainWp,
      waste_topping_wt = @wasteToppingWt,
      waste_dough_pcs = @wasteDoughPcs,
      waste_dough_grams = @wasteDoughGrams,
      raw_waste = @rawWaste,
      waste_frozen_dough = @wasteFrozenDough,
      waste_estimate_we = @wasteEstimateWe,
      waste_plain_wpl = @wastePlainWpl,
      waste_sales_ws = @wasteSalesWs,
      waste_jpops_boxes = @wasteJpopsBoxes,
      staff_meal_pcs = @staffMealPcs,
      alloc_sold_qty = @allocSoldQty,
      alloc_sold_pct = @allocSoldPct,
      alloc_foc_qty = @allocFocQty,
      alloc_foc_pct = @allocFocPct,
      alloc_waste_qty = @allocWasteQty,
      alloc_waste_pct = @allocWastePct,
      alloc_buffer_qty = @allocBufferQty,
      alloc_buffer_pct = @allocBufferPct,
      alloc_variance_qty = @allocVarianceQty,
      alloc_variance_pct = @allocVariancePct,
      alloc_transfer_qty = @allocTransferQty,
      alloc_transfer_pct = @allocTransferPct,
      alloc_produced_qty = @allocProducedQty,
      last_4_hours_json = @last4HoursJson,
      submitted_by = @submittedBy,
      submitted_at = DATEADD(HOUR, 8, SYSUTCDATETIME()),
      updated_at = DATEADD(HOUR, 8, SYSUTCDATETIME()),
      sync_id = COALESCE(sync_id, NEWID()),
      headq_synced_at = NULL,
      headq_sync_error = NULL
    WHERE locationname = @locationName
      AND businessdate = @businessDate
      AND status <> 'Verified';

    IF @@ROWCOUNT = 0
    BEGIN
      IF EXISTS (
        SELECT 1 FROM dbo.dts_viber_sales_eod
        WHERE locationname = @locationName AND businessdate = @businessDate AND status = 'Verified'
      )
        THROW 50020, 'This EOD report has already been verified and is locked.', 1;

      INSERT INTO dbo.dts_viber_sales_eod (
        locationname, businessdate, status, manager_name, remarks, last_transaction_time,
        net_sales, target_net_sales, net_sales_achieve_pct, cum_net_sales, monthly_target_net_sales, cum_achieve_pct,
        customer_count, apc, man_hours, cost_of_staff, cs_pct,
        sc_disc_qty, sc_disc_amt, pwd_disc_qty, pwd_disc_amt, emp_disc_qty, emp_disc_amt,
        donut_sold_qty, donut_sold_amt, beverage_qty, beverage_amt, jpops_qty, jpops_amt,
        jclub_qty, jclub_amt, pastry_qty, pastry_amt, jcool_qty, jcool_amt,
        family_treats_qty, hot_food_qty, premium_donuts_qty, sig_drinks_20g_qty, sig_drinks_10g_qty,
        merchandise_qty, merchandise_amt, eco_bag_qty, eco_bag_amt,
        food_panda_qty, food_panda_amt, grab_qty, grab_amt, drive_thru_qty, drive_thru_amt, sm_online_qty, sm_online_amt,
        waste_plain_wp, waste_topping_wt, waste_dough_pcs, waste_dough_grams, raw_waste, waste_frozen_dough,
        waste_estimate_we, waste_plain_wpl, waste_sales_ws, waste_jpops_boxes, staff_meal_pcs,
        alloc_sold_qty, alloc_sold_pct, alloc_foc_qty, alloc_foc_pct, alloc_waste_qty, alloc_waste_pct,
        alloc_buffer_qty, alloc_buffer_pct, alloc_variance_qty, alloc_variance_pct,
        alloc_transfer_qty, alloc_transfer_pct, alloc_produced_qty,
        last_4_hours_json, submitted_by, submitted_at, updated_at, sync_id, headq_synced_at, headq_sync_error
      )
      VALUES (
        @locationName, @businessDate, 'Pending', @managerName, @remarks, @lastTransactionTime,
        @netSales, @targetNetSales, @netSalesAchievePct, @cumNetSales, @monthlyTargetNetSales, @cumAchievePct,
        @customerCount, @apc, @manHours, @costOfStaff, @csPct,
        @scDiscQty, @scDiscAmt, @pwdDiscQty, @pwdDiscAmt, @empDiscQty, @empDiscAmt,
        @donutSoldQty, @donutSoldAmt, @beverageQty, @beverageAmt, @jpopsQty, @jpopsAmt,
        @jclubQty, @jclubAmt, @pastryQty, @pastryAmt, @jcoolQty, @jcoolAmt,
        @familyTreatsQty, @hotFoodQty, @premiumDonutsQty, @sigDrinks20gQty, @sigDrinks10gQty,
        @merchandiseQty, @merchandiseAmt, @ecoBagQty, @ecoBagAmt,
        @foodPandaQty, @foodPandaAmt, @grabQty, @grabAmt, @driveThruQty, @driveThruAmt, @smOnlineQty, @smOnlineAmt,
        @wastePlainWp, @wasteToppingWt, @wasteDoughPcs, @wasteDoughGrams, @rawWaste, @wasteFrozenDough,
        @wasteEstimateWe, @wastePlainWpl, @wasteSalesWs, @wasteJpopsBoxes, @staffMealPcs,
        @allocSoldQty, @allocSoldPct, @allocFocQty, @allocFocPct, @allocWasteQty, @allocWastePct,
        @allocBufferQty, @allocBufferPct, @allocVarianceQty, @allocVariancePct,
        @allocTransferQty, @allocTransferPct, @allocProducedQty,
        @last4HoursJson, @submittedBy, DATEADD(HOUR, 8, SYSUTCDATETIME()), DATEADD(HOUR, 8, SYSUTCDATETIME()), NEWID(), NULL, NULL
      );
    END;

    SELECT CONVERT(VARCHAR(36), sync_id) AS syncId
    FROM dbo.dts_viber_sales_eod
    WHERE locationname = @locationName
      AND businessdate = @businessDate;
  `)

  const syncId = upsertRes.recordset[0]?.syncId as string | undefined
  if (!syncId) {
    return { syncError: 'Saved locally, but the sync ID could not be read.' }
  }

  try {
    const remaining = await syncPendingViberSalesEods([syncId])
    if (remaining === 0) return { syncError: null }
    const errRes = await localPool
      .request()
      .input('syncId', sql.UniqueIdentifier, syncId)
      .query(`SELECT headq_sync_error FROM dbo.dts_viber_sales_eod WHERE sync_id = @syncId`)
    return {
      syncError: errRes.recordset[0]?.headq_sync_error || 'EOD report saved locally; HQ sync is pending.',
    }
  } catch (error) {
    return {
      syncError: error instanceof Error ? error.message : String(error),
    }
  }
}

export function syncPendingViberSalesEods(syncIds?: string[]): Promise<number> {
  if (syncingEods) {
    const current = syncingEods
    return syncIds ? current.then(() => syncPendingViberSalesEods(syncIds)) : current
  }
  const current = syncPendingViberSalesEodsOnce(syncIds).finally(() => {
    if (syncingEods === current) {
      syncingEods = null
    }
  })
  syncingEods = current
  return current
}

async function syncPendingViberSalesEodsOnce(syncIds?: string[]): Promise<number> {
  const localPool = await getLocalDbPool()
  await ensureLocalTable(localPool)

  const pendingReq = localPool.request()
  const idFilter = syncIds?.length
    ? `AND sync_id IN (${syncIds.map((id, i) => {
        pendingReq.input(`id${i}`, sql.UniqueIdentifier, id)
        return `@id${i}`
      }).join(', ')})`
    : ''

  const pendingRes = await pendingReq.query(`
    SELECT TOP (50) *
    FROM dbo.dts_viber_sales_eod
    WHERE sync_id IS NOT NULL
      AND headq_synced_at IS NULL
      ${idFilter}
    ORDER BY updated_at ASC, eod_id ASC
  `)

  if (pendingRes.recordset.length === 0) return 0

  const hqPool = await ensureHqTable()

  for (const raw of pendingRes.recordset as Array<Record<string, unknown>>) {
    const record = mapRowToSavedRecord(raw)
    const syncId = record.syncId
    if (!syncId) continue

    try {
      // Do not overwrite an already-verified HQ row; instead pull verification back to local
      const hqCheck = await hqPool
        .request()
        .input('locationName', sql.VarChar(50), record.locationName)
        .input('businessDate', sql.Date, record.businessDate)
        .query(`
          SELECT TOP (1) status, verified_by, verified_at
          FROM dbo.dts_viber_sales_eod
          WHERE locationname = @locationName
            AND businessdate = @businessDate
        `)

      const hqRow = hqCheck.recordset[0]
      if (String(hqRow?.status ?? '').trim().toLowerCase() === 'verified') {
        await localPool
          .request()
          .input('syncId', sql.UniqueIdentifier, syncId)
          .input('verifiedBy', sql.NVarChar(120), hqRow.verified_by ?? null)
          .input('verifiedAt', sql.DateTime2, hqRow.verified_at ?? new Date())
          .query(`
            UPDATE dbo.dts_viber_sales_eod
            SET status = 'Verified',
                verified_by = @verifiedBy,
                verified_at = @verifiedAt,
                headq_synced_at = DATEADD(HOUR, 8, SYSUTCDATETIME()),
                headq_sync_error = NULL
            WHERE sync_id = @syncId
          `)
        continue
      }

      const hqReq = hqPool
        .request()
        .input('syncId', sql.UniqueIdentifier, syncId)
        .input('locationName', sql.VarChar(50), record.locationName)
        .input('businessDate', sql.Date, record.businessDate)
        .input('managerName', sql.NVarChar(120), record.managerName)
        .input('remarks', sql.NVarChar(1000), record.remarks || null)
        .input('submittedBy', sql.VarChar(50), record.submittedBy)

      bindMetricsInputs(hqReq, record.metrics)

      await hqReq.query(`
        IF EXISTS (
          SELECT 1 FROM dbo.dts_viber_sales_eod WITH (UPDLOCK, HOLDLOCK)
          WHERE locationname = @locationName AND businessdate = @businessDate
        )
        BEGIN
          UPDATE dbo.dts_viber_sales_eod
          SET
            status = 'Pending',
            manager_name = @managerName,
            remarks = @remarks,
            last_transaction_time = @lastTransactionTime,
            net_sales = @netSales,
            target_net_sales = @targetNetSales,
            net_sales_achieve_pct = @netSalesAchievePct,
            cum_net_sales = @cumNetSales,
            monthly_target_net_sales = @monthlyTargetNetSales,
            cum_achieve_pct = @cumAchievePct,
            customer_count = @customerCount,
            apc = @apc,
            man_hours = @manHours,
            cost_of_staff = @costOfStaff,
            cs_pct = @csPct,
            sc_disc_qty = @scDiscQty,
            sc_disc_amt = @scDiscAmt,
            pwd_disc_qty = @pwdDiscQty,
            pwd_disc_amt = @pwdDiscAmt,
            emp_disc_qty = @empDiscQty,
            emp_disc_amt = @empDiscAmt,
            donut_sold_qty = @donutSoldQty,
            donut_sold_amt = @donutSoldAmt,
            beverage_qty = @beverageQty,
            beverage_amt = @beverageAmt,
            jpops_qty = @jpopsQty,
            jpops_amt = @jpopsAmt,
            jclub_qty = @jclubQty,
            jclub_amt = @jclubAmt,
            pastry_qty = @pastryQty,
            pastry_amt = @pastryAmt,
            jcool_qty = @jcoolQty,
            jcool_amt = @jcoolAmt,
            family_treats_qty = @familyTreatsQty,
            hot_food_qty = @hotFoodQty,
            premium_donuts_qty = @premiumDonutsQty,
            sig_drinks_20g_qty = @sigDrinks20gQty,
            sig_drinks_10g_qty = @sigDrinks10gQty,
            merchandise_qty = @merchandiseQty,
            merchandise_amt = @merchandiseAmt,
            eco_bag_qty = @ecoBagQty,
            eco_bag_amt = @ecoBagAmt,
            food_panda_qty = @foodPandaQty,
            food_panda_amt = @foodPandaAmt,
            grab_qty = @grabQty,
            grab_amt = @grabAmt,
            drive_thru_qty = @driveThruQty,
            drive_thru_amt = @driveThruAmt,
            sm_online_qty = @smOnlineQty,
            sm_online_amt = @smOnlineAmt,
            waste_plain_wp = @wastePlainWp,
            waste_topping_wt = @wasteToppingWt,
            waste_dough_pcs = @wasteDoughPcs,
            waste_dough_grams = @wasteDoughGrams,
            raw_waste = @rawWaste,
            waste_frozen_dough = @wasteFrozenDough,
            waste_estimate_we = @wasteEstimateWe,
            waste_plain_wpl = @wastePlainWpl,
            waste_sales_ws = @wasteSalesWs,
            waste_jpops_boxes = @wasteJpopsBoxes,
            staff_meal_pcs = @staffMealPcs,
            alloc_sold_qty = @allocSoldQty,
            alloc_sold_pct = @allocSoldPct,
            alloc_foc_qty = @allocFocQty,
            alloc_foc_pct = @allocFocPct,
            alloc_waste_qty = @allocWasteQty,
            alloc_waste_pct = @allocWastePct,
            alloc_buffer_qty = @allocBufferQty,
            alloc_buffer_pct = @allocBufferPct,
            alloc_variance_qty = @allocVarianceQty,
            alloc_variance_pct = @allocVariancePct,
            alloc_transfer_qty = @allocTransferQty,
            alloc_transfer_pct = @allocTransferPct,
            alloc_produced_qty = @allocProducedQty,
            last_4_hours_json = @last4HoursJson,
            submitted_by = @submittedBy,
            updated_at = DATEADD(HOUR, 8, SYSUTCDATETIME()),
            sync_id = @syncId,
            headq_synced_at = DATEADD(HOUR, 8, SYSUTCDATETIME()),
            headq_sync_error = NULL
          WHERE locationname = @locationName
            AND businessdate = @businessDate
            AND status <> 'Verified';
        END
        ELSE
        BEGIN
          INSERT INTO dbo.dts_viber_sales_eod (
            locationname, businessdate, status, manager_name, remarks, last_transaction_time,
            net_sales, target_net_sales, net_sales_achieve_pct, cum_net_sales, monthly_target_net_sales, cum_achieve_pct,
            customer_count, apc, man_hours, cost_of_staff, cs_pct,
            sc_disc_qty, sc_disc_amt, pwd_disc_qty, pwd_disc_amt, emp_disc_qty, emp_disc_amt,
            donut_sold_qty, donut_sold_amt, beverage_qty, beverage_amt, jpops_qty, jpops_amt,
            jclub_qty, jclub_amt, pastry_qty, pastry_amt, jcool_qty, jcool_amt,
            family_treats_qty, hot_food_qty, premium_donuts_qty, sig_drinks_20g_qty, sig_drinks_10g_qty,
            merchandise_qty, merchandise_amt, eco_bag_qty, eco_bag_amt,
            food_panda_qty, food_panda_amt, grab_qty, grab_amt, drive_thru_qty, drive_thru_amt, sm_online_qty, sm_online_amt,
            waste_plain_wp, waste_topping_wt, waste_dough_pcs, waste_dough_grams, raw_waste, waste_frozen_dough,
            waste_estimate_we, waste_plain_wpl, waste_sales_ws, waste_jpops_boxes, staff_meal_pcs,
            alloc_sold_qty, alloc_sold_pct, alloc_foc_qty, alloc_foc_pct, alloc_waste_qty, alloc_waste_pct,
            alloc_buffer_qty, alloc_buffer_pct, alloc_variance_qty, alloc_variance_pct,
            alloc_transfer_qty, alloc_transfer_pct, alloc_produced_qty,
            last_4_hours_json, submitted_by, submitted_at, updated_at, sync_id, headq_synced_at, headq_sync_error
          )
          VALUES (
            @locationName, @businessDate, 'Pending', @managerName, @remarks, @lastTransactionTime,
            @netSales, @targetNetSales, @netSalesAchievePct, @cumNetSales, @monthlyTargetNetSales, @cumAchievePct,
            @customerCount, @apc, @manHours, @costOfStaff, @csPct,
            @scDiscQty, @scDiscAmt, @pwdDiscQty, @pwdDiscAmt, @empDiscQty, @empDiscAmt,
            @donutSoldQty, @donutSoldAmt, @beverageQty, @beverageAmt, @jpopsQty, @jpopsAmt,
            @jclubQty, @jclubAmt, @pastryQty, @pastryAmt, @jcoolQty, @jcoolAmt,
            @familyTreatsQty, @hotFoodQty, @premiumDonutsQty, @sigDrinks20gQty, @sigDrinks10gQty,
            @merchandiseQty, @merchandiseAmt, @ecoBagQty, @ecoBagAmt,
            @foodPandaQty, @foodPandaAmt, @grabQty, @grabAmt, @driveThruQty, @driveThruAmt, @smOnlineQty, @smOnlineAmt,
            @wastePlainWp, @wasteToppingWt, @wasteDoughPcs, @wasteDoughGrams, @rawWaste, @wasteFrozenDough,
            @wasteEstimateWe, @wastePlainWpl, @wasteSalesWs, @wasteJpopsBoxes, @staffMealPcs,
            @allocSoldQty, @allocSoldPct, @allocFocQty, @allocFocPct, @allocWasteQty, @allocWastePct,
            @allocBufferQty, @allocBufferPct, @allocVarianceQty, @allocVariancePct,
            @allocTransferQty, @allocTransferPct, @allocProducedQty,
            @last4HoursJson, @submittedBy, DATEADD(HOUR, 8, SYSUTCDATETIME()), DATEADD(HOUR, 8, SYSUTCDATETIME()), @syncId, DATEADD(HOUR, 8, SYSUTCDATETIME()), NULL
          );
        END
      `)

      await localPool
        .request()
        .input('syncId', sql.UniqueIdentifier, syncId)
        .query(`
          UPDATE dbo.dts_viber_sales_eod
          SET headq_synced_at = DATEADD(HOUR, 8, SYSUTCDATETIME()),
              headq_sync_error = NULL
          WHERE sync_id = @syncId
            AND headq_synced_at IS NULL
        `)
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error)
      await localPool
        .request()
        .input('syncId', sql.UniqueIdentifier, syncId)
        .input('syncError', sql.NVarChar(1000), msg.slice(0, 1000))
        .query(`
          UPDATE dbo.dts_viber_sales_eod
          SET headq_sync_error = @syncError
          WHERE sync_id = @syncId
            AND headq_synced_at IS NULL
        `)
      console.error(`Unable to sync Viber Sales EOD ${syncId} to OracleDB:`, error)
    }
  }

  const remainingReq = localPool.request()
  const remainingFilter = syncIds?.length
    ? `AND sync_id IN (${syncIds.map((id, i) => {
        remainingReq.input(`id${i}`, sql.UniqueIdentifier, id)
        return `@id${i}`
      }).join(', ')})`
    : ''
  const remainingRes = await remainingReq.query<{ count: number }>(`
    SELECT COUNT(*) AS count
    FROM dbo.dts_viber_sales_eod
    WHERE sync_id IS NOT NULL
      AND headq_synced_at IS NULL
      ${remainingFilter}
  `)
  return Number(remainingRes.recordset[0]?.count ?? 0)
}
