export type PayBasis = 'MONTHLY' | 'DAILY'
export type CsStatus = 'OK' | 'WARNING' | 'BREACH' | 'NA'
export type ManpowerErrorCode =
  | 'SCHEMA_NOT_INSTALLED'
  | 'MONTH_LOCKED'
  | 'STORE_NOT_RESOLVED'
  | 'DB_UNAVAILABLE'
  | 'INVALID_INPUT'
  | 'UNKNOWN'

export interface ManpowerPosition {
  positionCode: string
  positionName: string
  shortLabel: string
  payBasis: PayBasis
  sortOrder: number
}

export interface DailyBudgetCell {
  headcountMr: number
  shiftHours: number
  manHours: number
  dailyRate: number
  csPhp: number
  plantillaCount: number
  existingCount: number
  exceedsPlantilla: boolean
  sourceApp: string | null
  updatedBy: string | null
  updatedAt: string | null
}

export interface DailyBudgetDayRow {
  dayNum: number
  budgetDate: string
  actualNetSales: number
  totalMr: number
  totalMh: number
  totalCsPhp: number
  csPct: number | null
  csStatus: CsStatus
  isUnencodedSalesDay: boolean
  exceedsPlantillaCount: number
  primarySourceApp: string | null
  remarks: string
  isLiveLocalSales?: boolean
  cells: Record<string, DailyBudgetCell>
}

export interface DailyPositionTotal {
  positionCode: string
  sortOrder: number
  totalMr: number
  totalMh: number
  totalCsPhp: number
  plantillaCount: number
  existingCount: number
  isOver26Mandays: boolean
  isUnderEncodedMandays: boolean
}

export interface DailyBudgetSummary {
  locationName: string
  year: number
  month: number
  tierId: number
  tierCode: string
  tierName: string
  targetCsPct: number
  isLockedForDesktop: boolean
  lockOverride: boolean | null
  lockReason: string | null
  matchedDaysCsPhp: number
  matchedDaysNetSales: number
  mtdCsPct: number | null
  mtdCsStatus: CsStatus
  fullMonthScheduledCsPhp: number
  fullMonthMh: number
  totalActualNetSales: number
  encodedSalesDays: number
  totalSalesDays: number
  unencodedSalesDays: number
  exceedsPlantillaCells: number
}

export interface DailyBudgetData {
  positions: ManpowerPosition[]
  summary: DailyBudgetSummary
  days: DailyBudgetDayRow[]
  positionTotals: DailyPositionTotal[]
}

export interface LoadManpowerDailyInput {
  year: number
  month: number
}

export interface SaveManpowerDailyEntry {
  budgetDate: string
  positionCode: string
  headcountMr: number
}

export interface SaveManpowerDailyRemark {
  budgetDate: string
  remarks: string
}

export interface SaveManpowerDailyInput {
  year: number
  month: number
  entries: SaveManpowerDailyEntry[]
  remarks: SaveManpowerDailyRemark[]
}

export type ManpowerBudgetResult =
  | {
      success: true
      data: DailyBudgetData
    }
  | {
      success: false
      errorCode: ManpowerErrorCode
      message: string
    }

export interface ManpowerBudgetExportResult {
  success: boolean
  canceled: boolean
  message: string
  filePath?: string
}
