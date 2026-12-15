const releaseVersionPattern = /^v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/

function matchesSecret(expected, received) {
  if (expected.length !== received.length) {
    return false
  }

  let difference = 0
  for (let index = 0; index < expected.length; index += 1) {
    difference |= expected.charCodeAt(index) ^ received.charCodeAt(index)
  }
  return difference === 0
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)

    if (url.pathname === '/health' && request.method === 'GET') {
      return Response.json({ ok: true }, {
        headers: { 'Cache-Control': 'no-store' },
      })
    }

    const room = env.UPDATE_ROOM.get(
      env.UPDATE_ROOM.idFromName('stable'),
    )

    if (url.pathname === '/ws' && request.method === 'GET') {
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
        return new Response('WebSocket upgrade required.', { status: 426 })
      }
      return room.fetch(request)
    }

    if (url.pathname !== '/notify' || request.method !== 'POST') {
      return new Response('Not found.', { status: 404 })
    }

    const expectedSecret = env.UPDATE_NOTIFICATION_SECRET
    const authorization = request.headers.get('Authorization') ?? ''
    const prefix = 'Bearer '
    const receivedSecret = authorization.startsWith(prefix)
      ? authorization.slice(prefix.length)
      : ''

    if (!expectedSecret || !matchesSecret(expectedSecret, receivedSecret)) {
      return new Response('Unauthorized.', { status: 401 })
    }

    let payload
    try {
      payload = await request.json()
    } catch {
      return new Response('Invalid JSON body.', { status: 400 })
    }

    if (
      typeof payload !== 'object' ||
      payload === null ||
      payload.type !== 'release' ||
      typeof payload.version !== 'string' ||
      !releaseVersionPattern.test(payload.version)
    ) {
      return new Response('Invalid release notification.', { status: 400 })
    }

    const result = await room.fetch('https://update-room/publish', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'release',
        version: payload.version,
      }),
    })
    return new Response(await result.text(), {
      status: result.status,
      headers: {
        'Cache-Control': 'no-store',
        'Content-Type': 'application/json',
      },
    })
  },
}

export class UpdateRoom {
  constructor(state) {
    this.state = state
  }

  async fetch(request) {
    const url = new URL(request.url)
    if (url.pathname === '/publish' && request.method === 'POST') {
      const message = await request.text()
      let notified = 0
      for (const socket of this.state.getWebSockets()) {
        try {
          socket.send(message)
          notified += 1
        } catch (error) {
          console.error('Unable to send release notification to a connected app:', error)
          try {
            socket.close(1011, 'Unable to send release notification.')
          } catch (closeError) {
            console.error('Unable to close a failed update-notification socket:', closeError)
          }
        }
      }

      return Response.json({ notified }, {
        headers: { 'Cache-Control': 'no-store' },
      })
    }

    if (url.pathname !== '/ws' || request.method !== 'GET') {
      return new Response('Not found.', { status: 404 })
    }

    const pair = new WebSocketPair()
    this.state.acceptWebSocket(pair[1])
    return new Response(null, {
      status: 101,
      webSocket: pair[0],
    })
  }
}
