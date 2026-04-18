import './style.css'
import { createLibp2p } from 'libp2p'
import { webSockets } from '@libp2p/websockets'
import { webRTC } from '@libp2p/webrtc'
import { noise } from '@chainsafe/libp2p-noise'
import { yamux } from '@libp2p/yamux'
import { gossipsub } from '@chainsafe/libp2p-gossipsub'
import { createOperation, mergeLedgers } from './ledger'

const TOPIC = 'p2p-sync-ledger-v1'
const MAX_LOG_LENGTH = 10000
const encoder = new TextEncoder()
const decoder = new TextDecoder()

let node = null
let localPeerId = ''
let ledger = []
let state = {}
let lamport = 0

document.querySelector('#app').innerHTML = `
<main>
  <h1>P2P JSON Sync (Web + libp2p)</h1>
  <p class="hint">Sync a JSON object between configured participants using an operation ledger and deterministic conflict resolution.</p>
  <section class="panel">
    <h2>Network</h2>
    <label for="peer-addrs">Bootstrap/peer multiaddrs (one per line)</label>
    <textarea id="peer-addrs" rows="4" placeholder="/dns4/example.com/tcp/443/wss/p2p/12D3KooW..."></textarea>
    <label for="allowed-participants">Allowed participant peer IDs (comma separated, optional)</label>
    <input id="allowed-participants" placeholder="12D3KooW..., 12D3KooX..." />
    <button id="start-network" type="button">Start network</button>
    <p>Local peer ID: <code id="peer-id">not started</code></p>
  </section>

  <section class="panel">
    <h2>Ledger update</h2>
    <label for="json-key">Key</label>
    <input id="json-key" placeholder="balance.alice" />
    <label for="json-value">JSON value</label>
    <textarea id="json-value" rows="4" placeholder='{"amount": 12}'></textarea>
    <button id="apply-update" type="button">Append operation</button>
  </section>

  <section class="panel">
    <h2>Replicated object</h2>
    <p>Operations: <strong id="operation-count">0</strong></p>
    <pre id="json-state">{}</pre>
  </section>

  <section class="panel">
    <h2>Log</h2>
    <pre id="log"></pre>
  </section>
</main>
`

const peerIdEl = document.querySelector('#peer-id')
const operationCountEl = document.querySelector('#operation-count')
const jsonStateEl = document.querySelector('#json-state')
const logEl = document.querySelector('#log')

function log(message) {
  logEl.textContent = `${new Date().toISOString()} ${message}\n${logEl.textContent}`.slice(0, MAX_LOG_LENGTH)
}

function parseAllowedParticipants() {
  const raw = document.querySelector('#allowed-participants').value.trim()
  if (raw === '') return new Set()
  return new Set(raw.split(',').map((value) => value.trim()).filter(Boolean))
}

function isParticipantAllowed(peerId) {
  const allowed = parseAllowedParticipants()
  if (allowed.size === 0) return true
  return allowed.has(peerId)
}

function renderState() {
  operationCountEl.textContent = String(ledger.length)
  jsonStateEl.textContent = JSON.stringify(state, null, 2)
}

function mergeIncomingOperations(incoming) {
  const merged = mergeLedgers(ledger, incoming)
  ledger = merged.operations
  state = merged.state
  lamport = Math.max(lamport, merged.maxLamport)
  renderState()
}

function publish(payload) {
  if (node == null) return
  const serialized = JSON.stringify(payload)
  return node.services.pubsub.publish(TOPIC, encoder.encode(serialized))
}

async function startNetwork() {
  if (node != null) {
    log('Network already started')
    return
  }

  node = await createLibp2p({
    transports: [webSockets(), webRTC()],
    connectionEncrypters: [noise()],
    streamMuxers: [yamux()],
    services: {
      pubsub: gossipsub()
    }
  })

  await node.start()
  localPeerId = node.peerId.toString()
  peerIdEl.textContent = localPeerId

  node.services.pubsub.subscribe(TOPIC)
  node.services.pubsub.addEventListener('message', async (event) => {
    const detail = event.detail ?? event
    const from = detail.from?.toString?.() ?? detail.from
    if (!from || from === localPeerId || !isParticipantAllowed(from)) return

    let payload
    try {
      payload = JSON.parse(decoder.decode(detail.data))
    } catch (error) {
      log(`Ignored malformed message from ${from}: ${error.message}`)
      return
    }

    if (payload.type === 'op' && payload.op != null) {
      mergeIncomingOperations([payload.op])
      log(`Applied operation ${payload.op.opId} from ${from}`)
      return
    }

    if (payload.type === 'sync-request') {
      await publish({
        type: 'sync-response',
        to: payload.from,
        ledger
      })
      return
    }

    if (payload.type === 'sync-response' && payload.to === localPeerId && Array.isArray(payload.ledger)) {
      mergeIncomingOperations(payload.ledger)
      log(`Merged ${payload.ledger.length} operations from ${from}`)
    }
  })

  const addrs = document
    .querySelector('#peer-addrs')
    .value
    .split('\n')
    .map((value) => value.trim())
    .filter(Boolean)

  for (const addr of addrs) {
    try {
      await node.dial(addr)
      log(`Dialed ${addr}`)
    } catch (error) {
      log(`Dial failed for ${addr}: ${error.message}`)
    }
  }

  await publish({ type: 'sync-request', from: localPeerId })
  log(`Network started as ${localPeerId}`)
}

async function appendOperation() {
  if (node == null) {
    log('Start network before appending operations')
    return
  }

  const key = document.querySelector('#json-key').value.trim()
  if (key === '') {
    log('Key is required')
    return
  }

  const rawValue = document.querySelector('#json-value').value.trim()
  let value
  try {
    value = JSON.parse(rawValue === '' ? 'null' : rawValue)
  } catch (error) {
    log(`JSON parse error: ${error.message}`)
    return
  }

  lamport += 1
  const op = createOperation({
    key,
    value,
    author: localPeerId,
    lamport
  })

  mergeIncomingOperations([op])
  await publish({ type: 'op', op })
  log(`Published ${op.opId}`)
}

document.querySelector('#start-network').addEventListener('click', () => {
  startNetwork().catch((error) => {
    log(`Network start failed: ${error.message}`)
  })
})

document.querySelector('#apply-update').addEventListener('click', () => {
  appendOperation().catch((error) => {
    log(`Operation failed: ${error.message}`)
  })
})

renderState()
