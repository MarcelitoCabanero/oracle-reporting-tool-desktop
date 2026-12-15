import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const notificationBaseUrl = process.env.UPDATE_NOTIFICATION_URL?.trim() ?? ''

let webSocketUrl = ''
if (notificationBaseUrl) {
  const baseUrl = new URL(notificationBaseUrl)
  if (baseUrl.protocol !== 'https:') {
    throw new Error('UPDATE_NOTIFICATION_URL must use https://.')
  }
  baseUrl.protocol = 'wss:'
  baseUrl.pathname = '/ws'
  baseUrl.search = ''
  baseUrl.hash = ''
  webSocketUrl = baseUrl.toString()
}

const outputDirectory = path.join(projectRoot, 'electron-build')
await mkdir(outputDirectory, { recursive: true })
await writeFile(
  path.join(outputDirectory, 'update-notification.json'),
  `${JSON.stringify({ webSocketUrl }, null, 2)}\n`,
  'utf8',
)

if (webSocketUrl) {
  console.log('Configured the GitHub release notification WebSocket URL.')
} else {
  console.warn('UPDATE_NOTIFICATION_URL is not set; the packaged app will use periodic update checks only.')
}
