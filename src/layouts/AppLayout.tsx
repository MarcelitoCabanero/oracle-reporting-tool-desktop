import {
  useEffect,
  useState,
} from 'react'

import type {
  ReactNode,
} from 'react'

import Sidebar from '../components/navigation/Sidebar'
import TopHeader from '../components/navigation/TopHeader'
import type { DepositNotificationItem } from '../components/navigation/TopHeader'
import ConfirmDialog from '../components/common/ConfirmDialog'

import type {
  Page,
} from '../types/navigation'
import type { Theme } from '../App'
import type { MissingMenuItem } from '../pages/MaintenancePage'
import type { AppUpdateProgress, AppUpdateStatus } from '../types/electron'

import {
  useAuth,
} from '../auth/useAuth'

interface AppLayoutProps {
  activePage: Page
  onNavigate: (page: Page) => void
  theme: Theme
  onThemeChange: (theme: Theme) => void
  missingMenuItems?: MissingMenuItem[]
  depositNotifications?: DepositNotificationItem[]
  checkingNotifications?: boolean
  lastCheckedAt?: Date | null
  onRefreshNotifications?: () => void
  onNotificationClick?: () => void
  onDepositNotificationClick?: (depositId: number) => void
  onMarkDepositNotificationsSeen?: (depositIds?: number[]) => void
  children: ReactNode
}

function getPageTitle(page: Page): string {
  switch (page) {
    case 'dashboard':
      return 'Dashboard'

    case 'finance-insight':
      return 'Finance Insight'

    case 'hourly-sales':
      return 'Hourly Sales'

    case 'system-sales':
      return 'System Sales'

    case 'menu-item':
      return 'Menu Item'

    case 'sales-target':
      return 'DSR'

    case 'manpower-budget':
      return 'Manpower Budget'

    case 'viber-sales':
      return 'Viber Sales'

    case 'pos-journal':
      return 'POS Journal'

    case 'tender-listing':
      return 'Tender Listing'

    case 'rof':
      return 'Remittance of Funds'

    case 'deposit':
      return 'Deposit Monitoring'

    case 'maintenance':
      return 'Maintenance'

    case 'settings':
      return 'Settings'

    default:
      return 'Oracle Reporting Tool'
  }
}

function AppLayout({
  activePage,
  onNavigate,
  theme,
  onThemeChange,
  missingMenuItems,
  depositNotifications,
  checkingNotifications,
  lastCheckedAt,
  onRefreshNotifications,
  onNotificationClick,
  onDepositNotificationClick,
  onMarkDepositNotificationsSeen,
  children,
}: AppLayoutProps) {
  const [appVersion, setAppVersion] = useState('v1.0.0')
const { user, logout } = useAuth()
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [updateStatus, setUpdateStatus] = useState<AppUpdateStatus>('idle')
  const [updateProgress, setUpdateProgress] = useState<AppUpdateProgress | null>(null)
  const [showLogoutDialog, setShowLogoutDialog] = useState(false)

  useEffect(() => {
    async function loadAppVersion() {
      try {
        if (!window.api?.app?.getVersion) {
          console.warn(
            'Electron API is not available. Using fallback version.',
          )

          return
        }

        const version =
          await window.api.app.getVersion()

        setAppVersion(`v${version}`)
      } catch (error) {
        console.error(
          'Unable to load application version:',
          error,
        )
      }
    }

    loadAppVersion()
  }, [])

  useEffect(() => {
    const unsubscribeStatus = window.api.app.onUpdateStatus(setUpdateStatus)
    const unsubscribeProgress = window.api.app.onUpdateProgress(setUpdateProgress)
    void window.api.app.getUpdateStatus()
      .then(setUpdateStatus)
      .catch((error: unknown) => {
        console.error('Unable to read application update status:', error)
      })
    void window.api.app.getUpdateProgress()
      .then(setUpdateProgress)
      .catch((error: unknown) => {
        console.error('Unable to read application update progress:', error)
      })

    return () => {
      unsubscribeStatus()
      unsubscribeProgress()
    }
  }, [])

  async function installUpdate() {
    try {
      await window.api.app.installUpdate()
    } catch (error) {
      console.error('Unable to install application update:', error)
    }
  }

 return (
  <div className="app-layout">
    <Sidebar
      activePage={activePage}
      userRole={user?.role ?? ''}
      onNavigate={onNavigate}
      collapsed={sidebarCollapsed}
      onToggleCollapse={() =>
        setSidebarCollapsed((current) => !current)
      }
      theme={theme}
      onThemeChange={onThemeChange}
      onLogout={() =>
        setShowLogoutDialog(true)
      }
    />

    <div className="app-main">
      <TopHeader
        title={getPageTitle(activePage)}
        version={appVersion}
        sidebarCollapsed={sidebarCollapsed}
        onToggleSidebar={() =>
          setSidebarCollapsed((current) => !current)
        }
        updateStatus={updateStatus}
        updateProgressPercent={updateProgress?.percent ?? null}
        onUpdateClick={updateStatus === 'ready' ? () => void installUpdate() : undefined}
        userName={user?.displayName}
        userRole={user?.role}
        missingMenuItems={missingMenuItems}
        depositNotifications={depositNotifications}
        checkingNotifications={checkingNotifications}
        lastCheckedAt={lastCheckedAt}
        onRefreshNotifications={onRefreshNotifications}
        onNotificationClick={onNotificationClick}
        onDepositNotificationClick={onDepositNotificationClick}
        onMarkDepositNotificationsSeen={onMarkDepositNotificationsSeen}
      />

      <main className="main-content">
        {children}
      </main>
    </div>

    <ConfirmDialog
      open={showLogoutDialog}
      title="Sign out?"
      message="Are you sure you want to sign out of Oracle Reporting Tool?"
      cancelText="Cancel"
      confirmText="Sign Out"
      onCancel={() =>
        setShowLogoutDialog(false)
      }
      onConfirm={() => {
        setShowLogoutDialog(false)
        logout()
      }}
    />
  </div>
)
}

export default AppLayout
