export type ViberSalesEodStatus = 'Draft' | 'Pending' | 'Verified'

export type ViberSalesSyncStatus = 'not_submitted' | 'synced' | 'pending' | 'error'

export interface ViberSalesLastHourRow {
  hourLabel: string
  ringQty: number
  shellQty: number
}

export interface ViberSalesMetrics {
  sales: {
    netSales: number
    targetNetSales: number
    achievePct: number
    cumNetSales: number
    monthlyTargetNetSales: number
    cumAchievePct: number
    customerCount: number
    apc: number
  }
  manpower: {
    manHours: number
    costOfStaff: number
    csPct: number
  }
  discounts: {
    scQty: number
    scAmt: number
    pwdQty: number
    pwdAmt: number
    empQty: number
    empAmt: number
  }
  msrCategories: {
    donutQty: number
    donutAmt: number
    beverageQty: number
    beverageAmt: number
    jpopsQty: number
    jpopsAmt: number
    jclubQty: number
    jclubAmt: number
    pastryQty: number
    pastryAmt: number
    jcoolQty: number
    jcoolAmt: number
  }
  menuHighlights: {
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
  channels: {
    foodPandaQty: number
    foodPandaAmt: number
    grabQty: number
    grabAmt: number
    driveThruQty: number
    driveThruAmt: number
    smOnlineQty: number
    smOnlineAmt: number
  }
  donutWaste: {
    wp: number
    wt: number
    wasteDoughPcs: number
    wasteDoughGrams: number
    rawWaste: number
    wFrozenDough: number
    we: number
    wpl: number
    ws: number
    wJpopsBoxes: number
    staffMealPcs: number
  }
  allocation: {
    soldQty: number
    soldPct: number
    focQty: number
    focPct: number
    wasteQty: number
    wastePct: number
    bufferQty: number
    bufferPct: number
    varianceQty: number
    variancePct: number
    transferQty: number
    transferPct: number
    producedQty: number
  }
  lastFourHours: ViberSalesLastHourRow[]
  lastTransactionTime: string
}

export interface LoadViberSalesInput {
  businessDate: string
}

export interface ViberSalesLoadResult {
  success: boolean
  message?: string
  locationName: string
  businessDate: string
  status: ViberSalesEodStatus
  syncStatus: ViberSalesSyncStatus
  syncError: string | null
  isLocked: boolean
  managerName: string
  remarks: string
  verifiedBy: string | null
  verifiedAt: string | null
  submittedAt: string | null
  metrics: ViberSalesMetrics
  warnings: string[]
}

export interface SubmitViberSalesInput {
  businessDate: string
  managerName: string
  remarks: string
}

export interface SubmitViberSalesResult {
  success: boolean
  message: string
  data?: ViberSalesLoadResult
}

export interface ExportViberSalesPngInput {
  locationName: string
  businessDate: string
  pngDataUrl: string
}

export interface ExportViberSalesPngResult {
  success: boolean
  canceled: boolean
  message: string
  filePath?: string
}
