import { useEffect, useState } from 'react'

import ConnectionSettingsForm from '../components/settings/ConnectionSettingsForm'

function SettingsPage() {
  const [adminPassword, setAdminPassword] = useState('')
  const [adminToken, setAdminToken] = useState('')
  const [deviceId, setDeviceId] = useState('')
  const [deviceIdError, setDeviceIdError] = useState('')
  const [loadingDeviceId, setLoadingDeviceId] = useState(false)
  const [deviceIdRefreshKey, setDeviceIdRefreshKey] = useState(0)
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)

  useEffect(() => {
    if (!adminToken) return

    let cancelled = false

    void window.api.settings.getDeviceId(adminToken)
      .then((result) => {
        if (cancelled) return
        if (!result.success) {
          setDeviceIdError(result.message)
          return
        }
        setDeviceId(result.deviceId)
      })
      .catch((deviceIdLoadError: unknown) => {
        console.error('Unable to load the local sync device ID:', deviceIdLoadError)
        if (!cancelled) {
          setDeviceIdError(
            deviceIdLoadError instanceof Error
              ? deviceIdLoadError.message
              : 'Unable to load the device ID.',
          )
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingDeviceId(false)
      })

    return () => {
      cancelled = true
    }
  }, [adminToken, deviceIdRefreshKey])

  async function unlockSettings(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setChecking(true)
    setError('')
    try {
      const token = await window.api.settings.unlockAdmin(adminPassword)
      setDeviceId('')
      setDeviceIdError('')
      setLoadingDeviceId(true)
      setAdminToken(token)
      setAdminPassword('')
    } catch (unlockError) {
      setError(unlockError instanceof Error ? unlockError.message : 'Admin password validation failed.')
    } finally {
      setChecking(false)
    }
  }

  if (!adminToken) {
    return (
      <section className="mx-auto" style={{ maxWidth: 520 }}>
        <h1 className="h4 fw-bold">Settings authorization</h1>
        <p className="text-secondary">Enter an active admin account password to access connection settings.</p>
        <form className="card card-body" onSubmit={(event) => void unlockSettings(event)}>
          <label className="form-label" htmlFor="settings-admin-password">Admin password</label>
          <input
            id="settings-admin-password"
            className="form-control mb-3"
            type="password"
            autoComplete="current-password"
            value={adminPassword}
            onChange={(event) => setAdminPassword(event.target.value)}
            required
          />
          {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
          <button type="submit" className="btn btn-primary" disabled={checking}>
            {checking ? 'Checking...' : 'Continue'}
          </button>
        </form>
      </section>
    )
  }

  return (
    <section>
      <h1 className="h4 fw-bold mb-1">Connection settings</h1>
      <p className="text-secondary">Manage and test database and FTP connections.</p>
      <div className="small text-secondary mb-3 d-flex flex-wrap align-items-baseline gap-2" role="status" aria-live="polite">
        <span className="fw-semibold">Sync device ID</span>
        {loadingDeviceId
          ? <span>Loading...</span>
          : deviceIdError
            ? <span className="text-danger">{deviceIdError}</span>
            : <code className="text-break">{deviceId || 'Unavailable'}</code>}
      </div>
      <ConnectionSettingsForm
        mode="admin"
        adminToken={adminToken}
        onSaved={() => {
          setDeviceId('')
          setDeviceIdError('')
          setLoadingDeviceId(true)
          setDeviceIdRefreshKey((key) => key + 1)
        }}
      />
    </section>
  )
}

export default SettingsPage
