import {
  getMenuItemSummary,
  getMenuItemsBySalesType,
} from './menuitem.repository.js'

import type {
  MenuItemBySalesTypeResult,
  MenuItemDateRangeInput,
  MenuItemHybridMeta,
  MenuItemSummaryResult,
  MenuItemTotals,
} from './menuitem.types.js'

const EMPTY_META: MenuItemHybridMeta = {
  dataSource: 'none',
  localDaysCount: 0,
  hqDaysCount: 0,
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100
}

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00`)
  return !Number.isNaN(date.getTime())
}

function validateRange(
  input: MenuItemDateRangeInput,
): string | null {
  if (!validDate(input.dateFrom)) return 'From Date is invalid.'
  if (!validDate(input.dateTo)) return 'To Date is invalid.'
  if (input.dateTo < input.dateFrom) {
    return 'To Date cannot be earlier than From Date.'
  }
  return null
}

function totals(
  rows: Array<{
    qty: number
    grossAmount: number
    itemDiscount: number
    netSales: number
  }>,
): MenuItemTotals {
  const sum = rows.reduce(
    (acc, row) => ({
      qty: acc.qty + row.qty,
      grossAmount: acc.grossAmount + row.grossAmount,
      itemDiscount: acc.itemDiscount + row.itemDiscount,
      netSales: acc.netSales + row.netSales,
    }),
    {
      qty: 0,
      grossAmount: 0,
      itemDiscount: 0,
      netSales: 0,
    },
  )

  return {
    qty: sum.qty,
    grossAmount: roundMoney(sum.grossAmount),
    itemDiscount: roundMoney(sum.itemDiscount),
    netSales: roundMoney(sum.netSales),
  }
}

export async function loadMenuItemsBySalesType(
  input: MenuItemDateRangeInput,
): Promise<MenuItemBySalesTypeResult> {
  const error = validateRange(input)

  if (error) {
    return {
      success: false,
      message: error,
      rows: [],
      totals: totals([]),
      ...EMPTY_META,
    }
  }

  try {
    const data = await getMenuItemsBySalesType(
      input.dateFrom,
      input.dateTo,
    )

    return {
      success: true,
      message:
        data.rows.length === 0
          ? 'No Menu Item by Sales Type records found.'
          : `${data.rows.length} Menu Item by Sales Type record(s) found.`,
      rows: data.rows,
      totals: totals(data.rows),
      dataSource: data.dataSource,
      localDaysCount: data.localDaysCount,
      hqDaysCount: data.hqDaysCount,
      warning: data.warning,
    }
  } catch (error) {
    console.error('Load Menu Item by Sales Type failed:', error)

    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : 'Unable to load Menu Item by Sales Type.',
      rows: [],
      totals: totals([]),
      ...EMPTY_META,
    }
  }
}

export async function loadMenuItemSummary(
  input: MenuItemDateRangeInput,
): Promise<MenuItemSummaryResult> {
  const error = validateRange(input)

  if (error) {
    return {
      success: false,
      message: error,
      rows: [],
      totals: totals([]),
      majorGroups: [],
      ...EMPTY_META,
    }
  }

  try {
    const data = await getMenuItemSummary(
      input.dateFrom,
      input.dateTo,
    )

    const majorGroups = Array.from(
      new Set(
        data.rows
          .map((row) => row.majorGroup.trim())
          .filter(Boolean),
      ),
    ).sort((a, b) => a.localeCompare(b))

    return {
      success: true,
      message:
        data.rows.length === 0
          ? 'No Menu Item Summary records found.'
          : `${data.rows.length} Menu Item Summary record(s) found.`,
      rows: data.rows,
      totals: totals(data.rows),
      majorGroups,
      dataSource: data.dataSource,
      localDaysCount: data.localDaysCount,
      hqDaysCount: data.hqDaysCount,
      warning: data.warning,
    }
  } catch (error) {
    console.error('Load Menu Item Summary failed:', error)

    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : 'Unable to load Menu Item Summary.',
      rows: [],
      totals: totals([]),
      majorGroups: [],
      ...EMPTY_META,
    }
  }
}
