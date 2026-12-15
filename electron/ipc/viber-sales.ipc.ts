import { BrowserWindow } from 'electron'
import { handleIpc } from './ipc-handler.js'
import { exportViberSalesPng } from '../viber-sales/viber-sales.export.js'
import {
  loadViberSalesReport,
  submitViberSalesReport,
} from '../viber-sales/viber-sales.service.js'
import type {
  ExportViberSalesPngInput,
  LoadViberSalesInput,
  SubmitViberSalesInput,
} from '../viber-sales/viber-sales.types.js'

export function registerViberSalesIpc(): void {
  handleIpc('viber-sales:load', async (_event, input: LoadViberSalesInput) =>
    loadViberSalesReport(input),
  )

  handleIpc('viber-sales:submit', async (_event, input: SubmitViberSalesInput) =>
    submitViberSalesReport(input),
  )

  handleIpc('viber-sales:export-png', async (event, input: ExportViberSalesPngInput) =>
    exportViberSalesPng(input, BrowserWindow.fromWebContents(event.sender) ?? undefined),
  )
}
