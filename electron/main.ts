import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import updater from 'electron-updater'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { registerAuthIpc } from './ipc/auth.ipc.js'
import {registerSystemIpc} from './ipc/system.ipc.js'
import { registerRofIpc } from './ipc/rof.ipc.js'
import {registerDepositIpc} from './ipc/deposit.ipc.js'
import {registerMenuItemIpc} from './ipc/menuitem.ipc.js'
import { registerPosJournalIpc } from './ipc/pos-journal.ipc.js'
import { registerTenderListingIpc } from './ipc/tender-listing.ipc.js'
import { registerMaintenanceIpc } from './ipc/maintenance.ipc.js'
import {registerSystemSalesIpc} from './ipc/system-sales.ipc.js'
import { registerVarianceCheckingIpc } from './ipc/variance-checking.ipc.js'
import { registerEmployeeSalesIpc } from './ipc/employee-sales.ipc.js'
import { registerHourlySalesIpc } from './ipc/hourly-sales.ipc.js'
import { syncPendingHourlyEntries } from './hourly-sales/hourly-sales.repository.js'
import { syncPendingSummaryInputs } from './hourly-sales/hourly-summary.repository.js'
import { getLocalDbPool } from './database/localdb.js'
import { getHourlyDbPool } from './database/hourlydb.js'
import { runDatabaseMigrations } from './database/migrations.js'
import { registerScPwdIpc } from './ipc/sc-pwd.ipc.js'
import { registerSalesTargetIpc } from './ipc/sales-target.ipc.js'
import { registerFinanceInsightIpc } from './ipc/finance-insight.ipc.js'
import { registerDashboardIpc } from './ipc/dashboard.ipc.js'
import { registerSettingsIpc } from './ipc/settings.ipc.js'
import { registerVoidSummaryIpc } from './ipc/void-summary.ipc.js'
import { registerManpowerBudgetIpc } from './ipc/manpower-budget.ipc.js'
import { registerViberSalesIpc } from './ipc/viber-sales.ipc.js'
import { syncPendingViberSalesEods } from './viber-sales/viber-sales.repository.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

let mainWindow: BrowserWindow | null = null
const { autoUpdater } = updater
const updateCheckIntervalMs = 60 * 1000
const updateCheckDebounceMs = 15 * 1000
let updateCheckInFlight = false
let lastUpdateCheckAt = 0

type AppUpdateStatus =
  | 'checking'
  | 'available'
  | 'downloading'
  | 'ready'
  | 'error'
  | 'idle'

interface AppUpdateProgress {
  percent: number
  transferred: number
  total: number
  bytesPerSecond: number
}

let appUpdateStatus: AppUpdateStatus = 'idle'
let appUpdateProgress: AppUpdateProgress | null = null
let availableUpdateVersion: string | null = null
let updateFound = false

async function runConfiguredDatabaseMigrations() {
  const targets = [
    { name: 'checkpostingdb' as const, connect: getLocalDbPool },
    { name: 'oracledb' as const, connect: getHourlyDbPool },
  ]

  await Promise.all(targets.map(async ({ name, connect }) => {
    try {
      await runDatabaseMigrations(await connect(), name)
    } catch (error) {
      console.error(`Unable to apply ${name} database migrations:`, error)
    }
  }))
}

function sendUpdateStatus(status: AppUpdateStatus) {
  appUpdateStatus = status
  if (status === 'checking' || status === 'available' || status === 'error' || status === 'idle') {
    sendUpdateProgress(null)
  }
  mainWindow?.webContents.send('app:update-status', status)
}

function sendUpdateProgress(progress: AppUpdateProgress | null) {
  appUpdateProgress = progress
  mainWindow?.webContents.send('app:update-progress', progress)
}

async function checkForUpdates() {
  const now = Date.now()
  if (
    !app.isPackaged ||
    updateCheckInFlight ||
    now - lastUpdateCheckAt < updateCheckDebounceMs ||
    appUpdateStatus === 'available' ||
    appUpdateStatus === 'downloading' ||
    appUpdateStatus === 'ready'
  ) {
    return
  }

  updateCheckInFlight = true
  lastUpdateCheckAt = now
  try {
    await autoUpdater.checkForUpdates()
  } catch (error) {
    console.error('Unable to check for application updates:', error)
    sendUpdateStatus(updateFound ? 'error' : 'idle')
  } finally {
    updateCheckInFlight = false
  }
}

function initializeAutoUpdater() {
  if (!app.isPackaged) {
    return
  }

  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.on('checking-for-update', () => {
    if (!updateFound) {
      sendUpdateStatus('checking')
    }
  })
  autoUpdater.on('update-available', (updateInfo) => {
    updateFound = true
    availableUpdateVersion = updateInfo.version
    mainWindow?.webContents.send('app:update-version', availableUpdateVersion)
    sendUpdateStatus('available')
  })
  autoUpdater.on('download-progress', (progressInfo) => {
    sendUpdateStatus('downloading')
    sendUpdateProgress({
      percent: Number.isFinite(progressInfo.percent)
        ? Math.min(100, Math.max(0, progressInfo.percent))
        : 0,
      transferred: Number(progressInfo.transferred) || 0,
      total: Number(progressInfo.total) || 0,
      bytesPerSecond: Number(progressInfo.bytesPerSecond) || 0,
    })
  })
  autoUpdater.on('update-downloaded', () => {
    sendUpdateProgress({
      percent: 100,
      transferred: appUpdateProgress?.total ?? 0,
      total: appUpdateProgress?.total ?? 0,
      bytesPerSecond: 0,
    })
    sendUpdateStatus('ready')
  })
  autoUpdater.on('update-not-available', () => {
    sendUpdateStatus(updateFound ? 'error' : 'idle')
  })
  autoUpdater.on('error', (error) => {
    console.error('Application update check failed:', error)
    sendUpdateStatus(updateFound ? 'error' : 'idle')
  })

  void checkForUpdates()
  setInterval(checkForUpdates, updateCheckIntervalMs)
}

function createWindow() {
 mainWindow = new BrowserWindow({
  width: 1440,
  height: 900,

  minWidth: 1024,
  icon: app.isPackaged
    ? path.join(process.resourcesPath, 'J-co_logo_updated.png')
    : path.join(app.getAppPath(), 'public', 'J-co_logo_updated.png'),
  minHeight: 700,

  webPreferences: {
    preload: path.join(
      __dirname,
      'preload.cjs',
    ),

    contextIsolation: true,
    nodeIntegration: false,
  },
})

  if (app.isPackaged) {
    void mainWindow.loadFile(path.join(__dirname, '../dist/index.html'))
  } else {
    void mainWindow.loadURL('http://localhost:5172')
  }
}
ipcMain.handle('app:get-version', () => {
  return app.getVersion()
})

ipcMain.handle('app:get-update-status', () => appUpdateStatus)

ipcMain.handle('app:get-update-progress', () => appUpdateProgress)

ipcMain.handle('app:get-update-version', () => availableUpdateVersion)

ipcMain.handle('app:check-for-updates', async () => {
  await checkForUpdates()
  return appUpdateStatus
})

ipcMain.handle('app:install-update', () => {
  if (!app.isPackaged) {
    throw new Error('Application updates are only available in the installed app.')
  }

  autoUpdater.quitAndInstall(true, true)
})

ipcMain.handle('app:retry-update', async () => {
  if (!app.isPackaged || !updateFound) {
    throw new Error('There is no required application update to retry.')
  }

  await checkForUpdates()
})

registerAuthIpc()
registerSystemIpc()
registerRofIpc()
registerDepositIpc()
registerMenuItemIpc()
registerPosJournalIpc()
registerTenderListingIpc()
registerMaintenanceIpc()
registerSystemSalesIpc()
registerVarianceCheckingIpc()
registerEmployeeSalesIpc()
registerScPwdIpc()
registerSalesTargetIpc()
registerFinanceInsightIpc()
registerDashboardIpc()
registerVoidSummaryIpc()
registerSettingsIpc()
registerHourlySalesIpc()
registerManpowerBudgetIpc()
registerViberSalesIpc()

function retryPendingHourlySync() {
  void syncPendingHourlyEntries().catch((error: unknown) => {
    console.error('Unable to check pending hourly entries for OracleDB synchronization.', error)
  })
  void syncPendingSummaryInputs().catch((error: unknown) => {
    console.error('Unable to check pending Donut summary input synchronization.', error)
  })
  void syncPendingViberSalesEods().catch((error: unknown) => {
    console.error('Unable to check pending Viber Sales EOD synchronization.', error)
  })
}

ipcMain.handle('pos-journal:export-pdf', async (_event, checkNumber: string) => {
  if (!mainWindow) {
    throw new Error('Application window is not available.')
  }

  const safeCheckNumber = checkNumber.replace(/[^0-9]/g, '')
  const fileName = safeCheckNumber
    ? `Receipt_${safeCheckNumber}.pdf`
    : 'Receipt.pdf'

  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Export POS Journal PDF',
    defaultPath: fileName,
    filters: [{ name: 'PDF files', extensions: ['pdf'] }],
  })

  if (result.canceled || !result.filePath) {
    return {
      success: false,
      message: 'PDF export canceled.',
    }
  }

  const pdf = await mainWindow.webContents.printToPDF({
    printBackground: true,
    pageSize: 'A4',
    margins: {
      top: 0.35,
      bottom: 0.35,
      left: 0.35,
      right: 0.35,
    },
  })

  await fs.writeFile(result.filePath, pdf)

  return {
    success: true,
    message: 'Successfuly Expprted',
  }
})


app.whenReady().then(async () => {
  app.setAppUserModelId('com.cfi.oracle-reporting-tool')
  initializeAutoUpdater()
  app.on('browser-window-focus', () => {
    void checkForUpdates()
  })
  await runConfiguredDatabaseMigrations()
  createWindow()
  setInterval(() => void runConfiguredDatabaseMigrations(), 60_000)
  retryPendingHourlySync()
  setInterval(retryPendingHourlySync, 60_000)

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
    void checkForUpdates()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
