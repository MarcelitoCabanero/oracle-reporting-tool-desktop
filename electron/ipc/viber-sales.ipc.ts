import { handleIpc } from './ipc-handler.js'
import {
  loadViberSalesReport,
  submitViberSalesReport,
} from '../viber-sales/viber-sales.service.js'
import type {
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
}
