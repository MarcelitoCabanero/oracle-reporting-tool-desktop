import { BrowserWindow, dialog } from 'electron'
import fs from 'node:fs/promises'
import type {
  ExportViberSalesPngInput,
  ExportViberSalesPngResult,
} from './viber-sales.types.js'

function safeFilePart(value: string): string {
  return value.replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'Store'
}

export async function exportViberSalesPng(
  input: ExportViberSalesPngInput,
  parent?: BrowserWindow,
): Promise<ExportViberSalesPngResult> {
  const dataUrl = String(input?.pngDataUrl ?? '')
  const prefix = 'data:image/png;base64,'
  if (!dataUrl.startsWith(prefix)) {
    return {
      success: false,
      canceled: false,
      message: 'Invalid PNG image payload.',
    }
  }

  const locationPart = safeFilePart(String(input.locationName ?? ''))
  const datePart = safeFilePart(String(input.businessDate ?? ''))
  const defaultPath = `ViberSales_${locationPart}_${datePart}.png`

  const options: Electron.SaveDialogOptions = {
    title: 'Export Viber Sales EOD PNG',
    defaultPath,
    filters: [{ name: 'PNG Image', extensions: ['png'] }],
  }

  const save = parent
    ? await dialog.showSaveDialog(parent, options)
    : await dialog.showSaveDialog(options)

  if (save.canceled || !save.filePath) {
    return {
      success: false,
      canceled: true,
      message: 'PNG export canceled.',
    }
  }

  const base64Data = dataUrl.slice(prefix.length)
  const pngBuffer = Buffer.from(base64Data, 'base64')
  await fs.writeFile(save.filePath, pngBuffer)

  return {
    success: true,
    canceled: false,
    message: `Viber Sales PNG exported to ${save.filePath}`,
    filePath: save.filePath,
  }
}
