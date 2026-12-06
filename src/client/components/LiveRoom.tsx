import { useEffect, useRef, useState } from 'react'
import type { Draft } from '../lib/draft'

type PeerCall = {
  answer: (stream: MediaStream) => void
  on: (event: 'stream', cb: (stream: MediaStream) => void) => void
  close: () => void
}

type PeerInstance = {
  on: {
    (event: 'open', cb: () => void): void
    (event: 'call', cb: (call: PeerCall) => void): void
    (event: 'error', cb: (error: { type?: string }) => void): void
  }
  call: (id: string, stream: MediaStream) => PeerCall
  destroy: () => void
}

type IceServer = {
  urls: string | string[]
  username?: string
  credential?: string
}

type PeerCtor = new (
  id?: string,
  options?: { debug?: number; config?: { iceServers: IceServer[] } },
) => PeerInstance

// STUN covers most home networks. The public TURN relay is a fallback for
// carrier-grade NAT on phones; direct/STUN routes are still preferred by ICE.
const ICE_SERVERS: IceServer[] = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  { urls: 'stun:global.stun.twilio.com:3478' },
  { urls: 'stun:stun.cloudflare.com:3478' },
  {
    urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443'],
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
]

const peerOptions = { debug: 0, config: { iceServers: ICE_SERVERS } }

declare global {
  interface Window {
    Peer?: PeerCtor
  }
}

type Props = {
  draft: Draft
  onClose: () => void
  notify: (message: string) => void
}

const roomFromUrl = () => {
  try {
    return new URLSearchParams(location.search).get('live') ?? ''
  } catch {
    return ''
  }
}

const roomLink = (room: string) =>
  `${location.origin}/live-room?live=${encodeURIComponent(room)}`

function drawCover(
  g: CanvasRenderingContext2D,
  media: HTMLVideoElement,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const vw = media.videoWidth
  const vh = media.videoHeight
  if (!vw || !vh) return
  const scale = Math.max(w / vw, h / vh)
  const sw = w / scale
  const sh = h / scale
  const sx = (vw - sw) / 2
  const sy = (vh - sh) / 2
  g.save()
  g.translate(x + w, y)
  g.scale(-1, 1)
  g.drawImage(media, sx, sy, sw, sh, 0, 0, w, h)
  g.restore()
}

export function LiveRoom({ draft, onClose, notify }: Props) {
  const invitedRoom = roomFromUrl()
  const [room, setRoom] = useState(invitedRoom)
  const [role, setRole] = useState<'host' | 'guest'>(
    invitedRoom ? 'guest' : 'host',
  )
  const [status, setStatus] = useState('Opening your camera…')
  const [cameraReady, setCameraReady] = useState(false)
  const [remoteReady, setRemoteReady] = useState(false)
  const [remotePlaying, setRemotePlaying] = useState(false)
  const [copied, setCopied] = useState(false)
  const [flash, setFlash] = useState(false)
  const localRef = useRef<HTMLVideoElement>(null)
  const remoteRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const peerRef = useRef<PeerInstance | null>(null)
  const callRef = useRef<PeerCall | null>(null)
  const joined = useRef(false)

  const stopEverything = () => {
    callRef.current?.close()
    callRef.current = null
    peerRef.current?.destroy()
    peerRef.current = null
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (localRef.current) localRef.current.srcObject = null
    if (remoteRef.current) remoteRef.current.srcObject = null
  }

  const attachRemote = (stream: MediaStream) => {
    const video = remoteRef.current
    if (!video) return
    video.srcObject = stream
    video.muted = true
    setRemoteReady(true)
    setRemotePlaying(false)
    setStatus('Connected — you are both live.')
    // Mobile Safari can refuse to start a remote video until it is muted or a
    // user taps it. Try immediately, then expose a tap-to-play overlay.
    const start = () => {
      void video.play().catch(() => undefined)
    }
    start()
    video.addEventListener('loadedmetadata', start, { once: true })
  }

  const joinRoom = (id: string) => {
    if (joined.current || !streamRef.current) return
    const Ctor = window.Peer
    if (!Ctor) {
      setStatus('Live rooms could not load. Check your connection and try again.')
      return
    }
    joined.current = true
    setRole('guest')
    setRoom(id)
    setStatus('Joining the room…')
    const peer = new Ctor(undefined, peerOptions)
    peerRef.current = peer
    peer.on('open', () => {
      if (!streamRef.current) return
      const call = peer.call(id, streamRef.current)
      callRef.current = call
      call.on('stream', attachRemote)
    })
    peer.on('error', (error) => {
      if (error.type === 'peer-unavailable') {
        setStatus('That room is closed. Ask for a fresh live link.')
      } else {
        setStatus('The live room hit a snag. Try a new room.')
      }
    })
  }

  const startCamera = async () => {
    setCameraReady(false)
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('This browser cannot open a camera.')
        return
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      })
      streamRef.current = stream
      if (localRef.current) {
        localRef.current.srcObject = stream
        await localRef.current.play().catch(() => undefined)
      }
      setCameraReady(true)
      if (invitedRoom) {
        setStatus('Camera ready — joining your person…')
        joinRoom(invitedRoom)
      } else {
        setStatus('Camera ready. Create a room when you are.')
      }
    } catch {
      setCameraReady(false)
      setStatus('Camera blocked — allow access, then try again.')
    }
  }

  useEffect(() => {
    void startCamera()
    return () => stopEverything()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const createRoom = () => {
    const Ctor = window.Peer
    if (!Ctor) {
      setStatus('Live rooms could not load. Check your connection and try again.')
      return
    }
    if (!streamRef.current) {
      setStatus('The camera is not ready yet.')
      return
    }
    const id = `sideb-live-${Math.random().toString(36).slice(2, 8)}`
    const peer = new Ctor(id, peerOptions)
    peerRef.current = peer
    setRole('host')
    setRoom(id)
    setStatus('Room open — waiting for your person.')
    peer.on('open', () => {
      setStatus('Room open — send the link.')
    })
    peer.on('call', (call) => {
      if (!streamRef.current) return
      call.answer(streamRef.current)
      callRef.current = call
      call.on('stream', attachRemote)
    })
    peer.on('error', (error) => {
      setStatus(
        error.type === 'unavailable-id'
          ? 'That room name was taken. Create another.'
          : 'The live room hit a snag. Try again.',
      )
    })
  }

  const copyLink = async () => {
    if (!room) return
    try {
      await navigator.clipboard.writeText(roomLink(room))
      setCopied(true)
      notify('Live room link copied.')
      window.setTimeout(() => setCopied(false), 2200)
    } catch {
      notify('Could not copy automatically — select the link and copy it.')
    }
  }

  const takePicture = () => {
    const local = localRef.current
    const remote = remoteRef.current
    if (!local || !remote || !local.videoWidth || !remote.videoWidth) {
      notify('Wait for both cameras to connect, then take the picture.')
      return
    }
    const canvas = document.createElement('canvas')
    canvas.width = 1600
    canvas.height = 1200
    const g = canvas.getContext('2d')
    if (!g) return
    g.fillStyle = '#0b0b0b'
    g.fillRect(0, 0, canvas.width, canvas.height)
    drawCover(g, local, 0, 0, 800, 1200)
    drawCover(g, remote, 800, 0, 800, 1200)
    g.fillStyle = 'rgba(255, 252, 245, 0.86)'
    g.fillRect(799, 0, 2, 1200)
    setFlash(true)
    window.setTimeout(() => setFlash(false), 420)
    canvas.toBlob((blob) => {
      if (!blob) {
        notify('The picture did not render. Try again.')
        return
      }
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'sideb-live-room.png'
      a.click()
      URL.revokeObjectURL(url)
      notify('Live picture saved.')
    }, 'image/png')
  }

  const link = room ? roomLink(room) : ''

  return (
    <div className="screen live-room">
      <header className="booth-header">
        <button
          type="button"
          className="back-btn"
          onClick={onClose}
          aria-label="Leave the live room"
        >
          ←
        </button>
        <div className="booth-title">
          <span className="micro-label">Optional · 2 cities live</span>
          <h1>See them live.</h1>
        </div>
        <div className="booth-tools">
          <span className="theme-tag">
            {draft.theme === 'editorial' ? 'Editorial Minimal' : 'Velvet CD Studio'}
          </span>
        </div>
      </header>

      <div className="live-grid">
        <div className="live-stage">
          <div className="live-feed local">
            <video ref={localRef} autoPlay muted playsInline />
            <span className="live-tag">You</span>
          </div>
          <div className="live-feed remote">
            <video
              ref={remoteRef}
              autoPlay
              muted
              playsInline
              onPlaying={() => setRemotePlaying(true)}
              onClick={() => void remoteRef.current?.play().catch(() => undefined)}
            />
            {!remoteReady && (
              <div className="live-waiting">
                <span className="live-pulse" />
                <p>{room ? 'Waiting for your person' : 'Your person will appear here'}</p>
              </div>
            )}
            {remoteReady && !remotePlaying && (
              <button
                type="button"
                className="live-play"
                onClick={() => void remoteRef.current?.play().catch(() => undefined)}
              >
                Tap to start the video
              </button>
            )}
            <span className="live-tag">Them</span>
          </div>
          {flash && <div className="live-flash" aria-hidden="true" />}
        </div>

        <aside className="live-panel">
          <p className="eyebrow">Live co-op · optional</p>
          <h2>
            Two cameras,
            <br />
            <em>one frame.</em>
          </h2>
          <p className="live-copy">
            Open a room and send the link. You will see each other while you
            shoot, then take one picture with both of you in it.
          </p>

          {!room ? (
            <>
              <button
                type="button"
                className="cta large"
                onClick={createRoom}
                disabled={!cameraReady}
              >
                Create a live room
              </button>
              {!cameraReady && (
                <button
                  type="button"
                  className="quiet"
                  onClick={() => void startCamera()}
                >
                  Retry camera
                </button>
              )}
            </>
          ) : (
            <div className="live-invite">
              <span className="micro-label">
                {role === 'host' ? 'Your live room link' : 'Room link'}
              </span>
              <div className="live-link-row">
                <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
                <button type="button" className="cta small" onClick={() => void copyLink()}>
                  {copied ? 'Copied ✓' : 'Copy'}
                </button>
              </div>
            </div>
          )}

          <p className="live-status" role="status">
            <span className={remoteReady ? 'live-dot' : 'live-pulse'} />
            {status}
          </p>

          <button
            type="button"
            className="cta large"
            onClick={takePicture}
            disabled={!remoteReady}
          >
            Take a picture
          </button>
          <button type="button" className="quiet" onClick={onClose}>
            Leave live room
          </button>
          <p className="live-note">
            No account, no recording, nothing stored. Just the two cameras.
          </p>
        </aside>
      </div>
    </div>
  )
}
