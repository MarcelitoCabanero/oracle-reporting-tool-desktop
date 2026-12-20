import {
  contextBridge,
  ipcRenderer,
} from 'electron'

import type {
  AddDepositThreadReplyInput,
  CreateDepositInput,
  DepositListInput,
  ReplenishPettyCashInput,
  RequestDeleteDepositInput,
  RevertDeleteDepositInput,
  UpdateDepositInput,
} from './deposit/deposit.types.js'

import type {
  MenuItemDateRangeInput,
} from './menuitem/menuitem.types.js'

import type {
  FtpConfig,
  MissingMenuItem,
} from './maintenance/maintenance.types.js'
import type {
  CreateHourlyEntriesInput,
  DeleteHourlyRecordInput,
  HourlyDailyReportInput,
  HourlyRecordsInput,
  UpdateHourlyRecordInput,
} from './hourly-sales/hourly-sales.types.js'
import type {
  HourlySummaryInputKey,
  SaveHourlySummaryInput,
} from './hourly-sales/hourly-summary.repository.js'

import type {
  TenderListingInput,
} from './tender-listing/tender-listing.repository.js'
import type {
  ConnectionSettingsView,
  DatabaseKey,
  LocationOption,
} from './settings/settings.types.js'
import type {
  DailyBudgetData,
  LoadManpowerDailyInput,
  SaveManpowerDailyInput,
} from './manpower-budget/manpower-budget.types.js'
import type {
  ExportViberSalesPngInput,
  LoadViberSalesInput,
  SubmitViberSalesInput,
} from './viber-sales/viber-sales.types.js'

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

contextBridge.exposeInMainWorld('api', {
  app: {
    getVersion: () => ipcRenderer.invoke('app:get-version'),
    getUpdateStatus: () => ipcRenderer.invoke('app:get-update-status') as Promise<AppUpdateStatus>,
    getUpdateProgress: () => ipcRenderer.invoke('app:get-update-progress') as Promise<AppUpdateProgress | null>,
    getUpdateVersion: () => ipcRenderer.invoke('app:get-update-version') as Promise<string | null>,
    checkForUpdates: () => ipcRenderer.invoke('app:check-for-updates') as Promise<AppUpdateStatus>,
    installUpdate: () => ipcRenderer.invoke('app:install-update'),
    retryUpdate: () => ipcRenderer.invoke('app:retry-update'),
    onUpdateStatus: (callback: (status: AppUpdateStatus) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, status: AppUpdateStatus) => callback(status)
      ipcRenderer.on('app:update-status', listener)
      return () => ipcRenderer.removeListener('app:update-status', listener)
    },
    onUpdateProgress: (callback: (progress: AppUpdateProgress | null) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, progress: AppUpdateProgress | null) => callback(progress)
      ipcRenderer.on('app:update-progress', listener)
      return () => ipcRenderer.removeListener('app:update-progress', listener)
    },
    onUpdateVersion: (callback: (version: string | null) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, version: string | null) => callback(version)
      ipcRenderer.on('app:update-version', listener)
      return () => ipcRenderer.removeListener('app:update-version', listener)
    },
  },

  auth: {
    login: (username: string, password: string) =>
      ipcRenderer.invoke('auth:login', username, password),
  },

  settings: {
    get: () =>
      ipcRenderer.invoke('settings:get') as Promise<ConnectionSettingsView>,
    unlockAdmin: (password: string) =>
      ipcRenderer.invoke('settings:admin-unlock', password) as Promise<string>,
    getDeviceId: (token: string) =>
      ipcRenderer.invoke('settings:get-device-id', token) as Promise<
        { success: true; deviceId: string } | { success: false; message: string }
      >,
    testDatabase: (
      settings: ConnectionSettingsView,
      key: DatabaseKey,
      token?: string,
    ) => ipcRenderer.invoke('settings:test-database', settings, key, token),
    testFtp: (settings: ConnectionSettingsView, token?: string) =>
      ipcRenderer.invoke('settings:test-ftp', settings, token),
    getLocationOptions: (settings: ConnectionSettingsView, token: string) =>
      ipcRenderer.invoke('settings:location-options', settings, token) as Promise<LocationOption[]>,
    getFirstRunStoreOptions: () =>
      ipcRenderer.invoke('settings:first-run-store-options') as Promise<LocationOption[]>,
    setFirstRunStore: (locationId: number) =>
      ipcRenderer.invoke('settings:first-run-set-store', locationId) as Promise<{ success: boolean; message: string; selectedCount: number }>,
    initializeLocalDatabase: (settings: ConnectionSettingsView) =>
      ipcRenderer.invoke('settings:initialize-local-db', settings),
    setLocalStore: (
      settings: ConnectionSettingsView,
      locationId: number,
      token: string,
    ) => ipcRenderer.invoke('settings:set-local-store', settings, locationId, token),
    saveBootstrap: (settings: ConnectionSettingsView) =>
      ipcRenderer.invoke('settings:save-bootstrap', settings),
    saveAdmin: (settings: ConnectionSettingsView, token: string) =>
      ipcRenderer.invoke('settings:save-admin', settings, token),
  },

  system: {
    healthCheck: () =>
      ipcRenderer.invoke('system:health-check'),

    checkVersion: () =>
      ipcRenderer.invoke('system:check-version'),

    runFirstRunSetup: () =>
      ipcRenderer.invoke('system:run-first-run-setup') as Promise<{ success: boolean; message: string }>,
  },

rof: {
  loadSource: (businessDate: string, locationName: string) =>
    ipcRenderer.invoke(
      'rof:load-source',
      businessDate,
      locationName,
    ),

  loadDetails: (businessDate: string, locationName: string) =>
    ipcRenderer.invoke(
      'rof:load-details',
      businessDate,
      locationName,
    ),

  loadSummary: (
    dateFrom: string,
    dateTo: string,
    locationName: string,
  ) =>
    ipcRenderer.invoke(
      'rof:load-summary',
      dateFrom,
      dateTo,
      locationName,
    ),

  create: (input: unknown) =>
    ipcRenderer.invoke(
      'rof:create',
      input,
    ),

  delete: (businessDate: string, locationName: string) =>
    ipcRenderer.invoke(
      'rof:delete',
      businessDate,
      locationName,
    ),

getDepositSource: (
  businessDate: string,
  locationName: string,
) =>
  ipcRenderer.invoke(
    'rof:get-deposit-source',
    businessDate,
    locationName,
  ),
},

deposit: {
  checkStatus: (
    businessDate: string,
    locationName: string,
  ) =>
    ipcRenderer.invoke(
      'deposit:check-status',
      businessDate,
      locationName,
    ),

  create: (
      input: CreateDepositInput,
  ) =>
    ipcRenderer.invoke(
      'deposit:create',
      input,
    ),

  list: (
    input: DepositListInput,
  ) =>
    ipcRenderer.invoke(
      'deposit:list',
      input,
    ),

  getById: (
    depositId: number,
    locationName: string,
  ) =>
    ipcRenderer.invoke(
      'deposit:get-by-id',
      depositId,
      locationName,
    ),

  update: (
    input: UpdateDepositInput,
  ) =>
    ipcRenderer.invoke(
      'deposit:update',
      input,
    ),

  delete: (
    depositId: number,
    locationName: string,
  ) =>
    ipcRenderer.invoke(
      'deposit:delete',
      depositId,
      locationName,
    ),

  requestDelete: (
    input: RequestDeleteDepositInput,
  ) =>
    ipcRenderer.invoke(
      'deposit:request-delete',
      input,
    ),

  revertDelete: (
    input: RevertDeleteDepositInput,
  ) =>
    ipcRenderer.invoke(
      'deposit:revert-delete',
      input,
    ),

  selectAttachment: () =>
  ipcRenderer.invoke(
    'deposit:select-attachment',
  ),

  selectMultipleAttachments: () =>
  ipcRenderer.invoke(
    'deposit:select-multiple-attachments',
  ),

  getAttachment: (fileName: string) =>
  ipcRenderer.invoke(
    'deposit:get-attachment',
    fileName,
  ),

downloadAttachment: (fileName: string) =>
  ipcRenderer.invoke(
    'deposit:download-attachment',
    fileName,
  ),

replaceAttachment: (fileName: string) =>
  ipcRenderer.invoke(
    'deposit:replace-attachment',
    fileName,
  ),

  getThread: (
    depositId: number,
    locationName: string,
  ) =>
    ipcRenderer.invoke(
      'deposit:get-thread',
      depositId,
      locationName,
    ),

  addThreadReply: (
    input: AddDepositThreadReplyInput,
  ) =>
    ipcRenderer.invoke(
      'deposit:add-thread-reply',
      input,
    ),

  replenishPettyCash: (
    input: ReplenishPettyCashInput,
  ) =>
    ipcRenderer.invoke(
      'deposit:replenish-petty-cash',
      input,
    ),

  getNotifications: (
    locationName: string,
  ) =>
    ipcRenderer.invoke(
      'deposit:get-notifications',
      locationName,
    ),

},

menuItem: {
  getBySalesType: (
    input: MenuItemDateRangeInput,
  ) =>
    ipcRenderer.invoke(
      'menuitem:by-sales-type',
      input,
    ),

  getSummary: (
    input: MenuItemDateRangeInput,
  ) =>
    ipcRenderer.invoke(
      'menuitem:summary',
      input,
    ),

    exportBySalesType: (input: unknown) =>
  ipcRenderer.invoke(
    'menuitem:export-by-sales-type',
    input,
  ),

exportSummary: (input: unknown) =>
  ipcRenderer.invoke(
    'menuitem:export-summary',
    input,
  ),
},

posJournal: {
  load: (businessDate: string) =>
    ipcRenderer.invoke(
      'pos-journal:load',
      businessDate,
    ),

  loadByCheckNumber: (checkNumber: string) =>
    ipcRenderer.invoke(
      'pos-journal:load-by-check-number',
      checkNumber,
    ),

  exportPdf: (checkNumber: string) =>
    ipcRenderer.invoke(
      'pos-journal:export-pdf',
      checkNumber,
    ),
},

tenderListing: {
  generate: (input: TenderListingInput) =>
    ipcRenderer.invoke('tender-listing:generate', input),
},

  maintenance: {
    getFtpConfig: () =>
      ipcRenderer.invoke('maintenance:ftp-config') as Promise<FtpConfig>,
    testFtp: (config: FtpConfig) =>
      ipcRenderer.invoke('maintenance:ftp-test', config),
    saveFtp: (config: FtpConfig) =>
      ipcRenderer.invoke('maintenance:ftp-save', config),
    loadMissingItems: () =>
      ipcRenderer.invoke('maintenance:missing-items') as Promise<MissingMenuItem[]>,
    syncItems: (rows: MissingMenuItem[]) =>
      ipcRenderer.invoke('maintenance:sync-items', rows),
  },

systemSales: {
  workstations: () => ipcRenderer.invoke('system-sales:workstations'),
  generate: (
    input: {
      dateFrom: string
      dateTo: string
    },
  ) =>
    ipcRenderer.invoke(
      'system-sales:generate',
      input,
    ),

  exportExcel: (input: unknown) =>
    ipcRenderer.invoke(
      'system-sales:export-excel',
      input,
    ),

  exportPdf: (input: unknown) =>
    ipcRenderer.invoke(
      'system-sales:export-pdf',
      input,
    ),
},

hourlySales: {
  getDailyReport: (input: HourlyDailyReportInput) =>
    ipcRenderer.invoke(
      'hourly-sales:get-daily-report',
      input,
    ),
  createEntries: (input: CreateHourlyEntriesInput) =>
    ipcRenderer.invoke(
      'hourly-sales:create-entries',
      input,
    ),
  getRecords: (input: HourlyRecordsInput) =>
    ipcRenderer.invoke(
      'hourly-sales:get-records',
      input,
    ),
  updateRecord: (input: UpdateHourlyRecordInput) =>
    ipcRenderer.invoke(
      'hourly-sales:update-record',
      input,
    ),
  deleteRecord: (input: DeleteHourlyRecordInput) =>
    ipcRenderer.invoke(
      'hourly-sales:delete-record',
      input,
    ),
  getSummaryInput: (input: HourlySummaryInputKey) =>
    ipcRenderer.invoke('hourly-sales:get-summary-input', input),
  saveSummaryInput: (input: SaveHourlySummaryInput) =>
    ipcRenderer.invoke('hourly-sales:save-summary-input', input),
},

varianceChecking: {
  generate: (input: { dateFrom: string; dateTo: string; employeeName?: string }) =>
    ipcRenderer.invoke('variance-checking:generate', input),
  receipt: (input: { checkNumber: string }) =>
    ipcRenderer.invoke('variance-checking:receipt', input),
},

employeeSales: {
  employees: () => ipcRenderer.invoke('employee-sales:employees'),
  generate: (input: { employeeName: string; dateFrom: string; dateTo: string }) =>
    ipcRenderer.invoke('employee-sales:generate', input),
  generateAll: (input: { dateFrom: string; dateTo: string }) =>
    ipcRenderer.invoke('employee-sales:generate-all', input),
  exportExcel: (input: unknown) => ipcRenderer.invoke('employee-sales:export-excel', input),
  exportPdf: (input: unknown) => ipcRenderer.invoke('employee-sales:export-pdf', input),
},
voidSummary: {
  generate: (input: { dateFrom: string; dateTo: string }) => ipcRenderer.invoke('void-summary:generate', input),
  exportExcel: (input: unknown) => ipcRenderer.invoke('void-summary:export-excel', input),
  exportPdf: (input: unknown) => ipcRenderer.invoke('void-summary:export-pdf', input),
},
scPwd: { generate: (input: { dateFrom: string; dateTo: string; type: string }) => ipcRenderer.invoke('sc-pwd:generate', input), exportExcel: (input: unknown) => ipcRenderer.invoke('sc-pwd:export-excel', input), exportPdf: (input: unknown) => ipcRenderer.invoke('sc-pwd:export-pdf', input) },
salesTarget: {
  load: (input: { targetYear: number; targetQuarter: number }) => ipcRenderer.invoke('sales-target:load', input),
  loadSales: (input: { dateFrom: string; dateTo: string }) => ipcRenderer.invoke('sales-target:load-sales', input),
  exportWorksheetExcel: (input: unknown) => ipcRenderer.invoke('sales-target:export-worksheet-excel', input),
  exportWorksheetPdf: (input: unknown) => ipcRenderer.invoke('sales-target:export-worksheet-pdf', input),
  exportAnalyticsExcel: (input: unknown) => ipcRenderer.invoke('sales-target:export-analytics-excel', input),
  exportAnalyticsPdf: (input: unknown) => ipcRenderer.invoke('sales-target:export-analytics-pdf', input),
  exportMsrExcel: (input: unknown) => ipcRenderer.invoke('sales-target:export-msr-excel', input),
  exportMsrPdf: (input: unknown) => ipcRenderer.invoke('sales-target:export-msr-pdf', input),
  exportSalesExcel: (input: unknown) => ipcRenderer.invoke('sales-target:export-sales-excel', input),
  exportSalesPdf: (input: unknown) => ipcRenderer.invoke('sales-target:export-sales-pdf', input),
},
financeInsight: {
  load: (input: { dateFrom: string; dateTo: string }) => ipcRenderer.invoke('finance-insight:load', input),
},
dashboard: {
  load: (input?: { locationName?: string }) =>
    ipcRenderer.invoke('dashboard:load', input),
},
manpowerBudget: {
  load: (input: LoadManpowerDailyInput) =>
    ipcRenderer.invoke('manpower-budget:load', input),
  save: (input: SaveManpowerDailyInput) =>
    ipcRenderer.invoke('manpower-budget:save', input),
  exportExcel: (data: DailyBudgetData) =>
    ipcRenderer.invoke('manpower-budget:export-excel', data),
},
viberSales: {
  load: (input: LoadViberSalesInput) =>
    ipcRenderer.invoke('viber-sales:load', input),
  submit: (input: SubmitViberSalesInput) =>
    ipcRenderer.invoke('viber-sales:submit', input),
  exportPng: (input: ExportViberSalesPngInput) =>
    ipcRenderer.invoke('viber-sales:export-png', input),
},
})

console.log('Electron preload loaded')
