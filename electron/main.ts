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
let updateNotificationSocket: WebSocket | null = null
let updateNotificationReconnectTimer: NodeJS.Timeout | null = null
let updateNotificationReconnectAttempt = 0
let isQuitting = false
let updateCheckQueued = false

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

async function checkForUpdates(force = false) {
  const now = Date.now()
  if (
    !app.isPackaged ||
    appUpdateStatus === 'available' ||
    appUpdateStatus === 'downloading' ||
    appUpdateStatus === 'ready'
  ) {
    return
  }

  if (updateCheckInFlight) {
    updateCheckQueued = updateCheckQueued || force
    return
  }

  if (!force && now - lastUpdateCheckAt < updateCheckDebounceMs) {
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
    if (updateCheckQueued) {
      updateCheckQueued = false
      void checkForUpdates(true)
    }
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

  void checkForUpdates(true)
  setInterval(checkForUpdates, updateCheckIntervalMs)
  void startUpdateNotificationSocket()
    .catch((error: unknown) => {
      console.error('Unable to initialize update notifications:', error)
    })
}

function isReleaseNotification(
  value: unknown,
): value is { type: 'release'; version: string } {
  return (
    typeof value === 'object' &&
    value !== null &&
    'type' in value &&
    value.type === 'release' &&
    'version' in value &&
    typeof value.version === 'string'
  )
}

function scheduleUpdateNotificationReconnect(webSocketUrl: string) {
  if (isQuitting || updateNotificationReconnectTimer) {
    return
  }

  const delayMs = Math.min(60_000, 2_000 * (2 ** updateNotificationReconnectAttempt))
  updateNotificationReconnectAttempt += 1
  updateNotificationReconnectTimer = setTimeout(() => {
    updateNotificationReconnectTimer = null
    connectUpdateNotificationSocket(webSocketUrl)
  }, delayMs)
  updateNotificationReconnectTimer.unref()
}

function connectUpdateNotificationSocket(webSocketUrl: string) {
  if (isQuitting) {
    return
  }

  const socket = new WebSocket(webSocketUrl)
  updateNotificationSocket = socket

  socket.addEventListener('open', () => {
    updateNotificationReconnectAttempt = 0
    console.info('Connected to GitHub release update notifications.')
  })

  socket.addEventListener('message', (event) => {
    let message: unknown
    try {
      message = JSON.parse(String(event.data))
    } catch (error) {
      console.error('Received an invalid GitHub release notification:', error)
      return
    }

    if (!isReleaseNotification(message)) {
      console.warn('Received an unsupported GitHub release notification.')
      return
    }

    console.info(`GitHub release ${message.version} detected; checking for updates.`)
    void checkForUpdates(true)
  })

  socket.addEventListener('error', () => {
    console.warn('GitHub release notification connection failed.')
    socket.close()
  })

  socket.addEventListener('close', () => {
    if (updateNotificationSocket === socket) {
      updateNotificationSocket = null
    }
    scheduleUpdateNotificationReconnect(webSocketUrl)
  })
}

async function startUpdateNotificationSocket() {
  if (!app.isPackaged) {
    return
  }

  const configPath = path.join(__dirname, 'update-notification.json')
  const configContents = await fs.readFile(configPath, 'utf8')
  const config: unknown = JSON.parse(configContents)
  if (
    typeof config !== 'object' ||
    config === null ||
    !('webSocketUrl' in config) ||
    typeof config.webSocketUrl !== 'string' ||
    config.webSocketUrl.trim() === ''
  ) {
    console.warn('GitHub release notifications are not configured; periodic update checks remain enabled.')
    return
  }

  const updateUrl = new URL(config.webSocketUrl)
  if (updateUrl.protocol !== 'wss:') {
    throw new Error('The update notification WebSocket URL must use wss://.')
  }
  connectUpdateNotificationSocket(updateUrl.toString())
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

  if (appUpdateStatus === 'downloading') {
    throw new Error('The application update is already downloading.')
  }

  sendUpdateProgress(null)
  sendUpdateStatus('downloading')
  await autoUpdater.downloadUpdate()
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

app.on('before-quit', () => {
  isQuitting = true
  if (updateNotificationReconnectTimer) {
    clearTimeout(updateNotificationReconnectTimer)
    updateNotificationReconnectTimer = null
  }
  updateNotificationSocket?.close()
})
