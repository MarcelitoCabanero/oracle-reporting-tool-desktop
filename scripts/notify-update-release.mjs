const notificationUrl = process.env.UPDATE_NOTIFICATION_URL?.trim()
const notificationSecret = process.env.UPDATE_NOTIFICATION_SECRET
const releaseVersion = process.env.UPDATE_RELEASE_VERSION?.trim()

if (!notificationUrl && !notificationSecret) {
  console.warn('Update notification was skipped because UPDATE_NOTIFICATION_URL and UPDATE_NOTIFICATION_SECRET are not configured.')
  process.exit(0)
}

if (!notificationUrl || !notificationSecret || !releaseVersion) {
  throw new Error('UPDATE_NOTIFICATION_URL, UPDATE_NOTIFICATION_SECRET, and UPDATE_RELEASE_VERSION are required to notify connected apps.')
}

const endpoint = new URL('/notify', notificationUrl)
if (endpoint.protocol !== 'https:') {
  throw new Error('UPDATE_NOTIFICATION_URL must use https://.')
}

const response = await fetch(endpoint, {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${notificationSecret}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    type: 'release',
    version: releaseVersion,
  }),
  signal: AbortSignal.timeout(15_000),
})

if (!response.ok) {
  throw new Error(`Update notification service returned HTTP ${response.status}.`)
}

console.log(`Notified connected applications about release ${releaseVersion}.`)
