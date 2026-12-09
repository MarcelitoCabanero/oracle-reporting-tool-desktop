import { BrowserWindow } from 'electron'
import { exportManpowerDailyExcel } from '../manpower-budget/manpower-budget.export.js'
import {
  loadManpowerDailyBudget,
  saveManpowerDailyBudget,
} from '../manpower-budget/manpower-budget.repository.js'
import type {
  DailyBudgetData,
  LoadManpowerDailyInput,
  SaveManpowerDailyInput,
} from '../manpower-budget/manpower-budget.types.js'
import { handleIpc } from './ipc-handler.js'

export function registerManpowerBudgetIpc(): void {
  handleIpc(
    'manpower-budget:load',
    (_event, input: LoadManpowerDailyInput) =>
      loadManpowerDailyBudget(Number(input?.year), Number(input?.month)),
  )

  handleIpc(
    'manpower-budget:save',
    (_event, input: SaveManpowerDailyInput) => saveManpowerDailyBudget(input),
  )

  handleIpc(
    'manpower-budget:export-excel',
    (event, data: DailyBudgetData) =>
      exportManpowerDailyExcel(data, BrowserWindow.fromWebContents(event.sender) ?? undefined),
  )
}
