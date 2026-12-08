import { useEffect, useRef, useState } from 'react'
import type { Draft } from '../lib/draft'
import { FILTER_OPTIONS, filterById } from '../../shared/filters'
import { FacePaint } from './FacePaint'

type PeerCall = {
  answer: (stream: MediaStream) => void
  peerConnection?: RTCPeerConnection
  on: {
    (event: 'stream', cb: (stream: MediaStream) => void): void
    (event: 'close', cb: () => void): void
    (event: 'error', cb: () => void): void
  }
  close: () => void
}

type PeerInstance = {
  on: {
    (event: 'open', cb: () => void): void
    (event: 'call', cb: (call: PeerCall) => void): void
    (event: 'error', cb: (error: { type?: string }) => void): void
    (event: 'disconnected', cb: () => void): void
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
  const [reconnecting, setReconnecting] = useState(false)
  const [error, setError] = useState('')
  const [cameraBlocked, setCameraBlocked] = useState(false)
  const [copied, setCopied] = useState(false)
  const [flash, setFlash] = useState(false)
  const [filter, setFilter] = useState(draft.filter ?? 'original')
  const [micMuted, setMicMuted] = useState(true)
  const [guestCount, setGuestCount] = useState(0)
  const [remoteStreams, setRemoteStreams] = useState<MediaStream[]>([])
  const [backgrounded, setBackgrounded] = useState(false)
  const filterSpec = filterById(filter)
  const localRef = useRef<HTMLVideoElement>(null)
  const remoteRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const micRef = useRef<MediaStream | null>(null)
  const silenceRef = useRef<MediaStreamTrack | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const remoteStreamRef = useRef<MediaStream | null>(null)
  const peerRef = useRef<PeerInstance | null>(null)
  const reconnectRef = useRef<number | null>(null)
  const callRef = useRef<PeerCall | null>(null)
  const joined = useRef(false)

  const stopEverything = () => {
    callRef.current?.close()
    callRef.current = null
    peerRef.current?.destroy()
    peerRef.current = null
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    micRef.current?.getTracks().forEach((track) => track.stop())
    micRef.current = null
    silenceRef.current?.stop()
    silenceRef.current = null
    void audioCtxRef.current?.close().catch(() => undefined)
    audioCtxRef.current = null
    remoteStreamRef.current?.getTracks().forEach((track) => track.stop())
    remoteStreamRef.current = null
    if (localRef.current) localRef.current.srcObject = null
    if (remoteRef.current) remoteRef.current.srcObject = null
  }

  // A silent audio track is created once and travels in every outgoing stream.
  // It makes the very first handshake negotiate an audio m-line, which is what
  // lets the real microphone be swapped in later with replaceTrack(): PeerJS
  // cannot renegotiate an open call, so adding a track mid-call would reach
  // nobody.
  const silentTrack = () => {
    if (silenceRef.current && silenceRef.current.readyState === 'live') {
      return silenceRef.current
    }
    try {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext
      if (!Ctor) return null
      const context = new Ctor()
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      gain.gain.value = 0
      const destination = context.createMediaStreamDestination()
      oscillator.connect(gain)
      gain.connect(destination)
      oscillator.start()
      audioCtxRef.current = context
      const track = destination.stream.getAudioTracks()[0] ?? null
      silenceRef.current = track
      return track
    } catch {
      return null
    }
  }

  // The microphone is requested on its own, only when the mic button is
  // tapped. Asking for audio and video together is what makes Android Chrome
  // report "Camera blocked" when the mic permission is refused.
  const toggleMic = async () => {
    const current = streamRef.current
    if (!micMuted) {
      setMicMuted(true)
      micRef.current?.getAudioTracks().forEach((track) => {
        track.enabled = false
      })
      return
    }
    let track = micRef.current?.getAudioTracks()[0]
    if (!track) {
      try {
        const mic = await navigator.mediaDevices.getUserMedia({ audio: true })
        micRef.current = mic
        track = mic.getAudioTracks()[0]
      } catch {
        notify('Mic blocked — allow the microphone, then tap again.')
        return
      }
    }
    if (!track) return
    track.enabled = true
    if (current) {
      // The stream carries exactly one audio track: swap the placeholder out
      // so guests who join later are answered with the real mic.
      current.getAudioTracks().forEach((other) => {
        if (other !== track) current.removeTrack(other)
      })
      if (!current.getAudioTracks().includes(track)) current.addTrack(track)
    }
    const connection = callRef.current?.peerConnection
    const sender = connection
      ?.getSenders()
      .find((candidate) => candidate.track?.kind === 'audio')
    if (sender) {
      // No renegotiation needed: the negotiated audio sender just changes
      // source, so the other person starts hearing you immediately.
      try {
        await sender.replaceTrack(track)
      } catch {
        notify('The live audio swap failed — tap Reconnect to retry.')
      }
    }
    setMicMuted(false)
    notify('Mic is live — your person can hear you.')
  }

  const attachRemote = (stream: MediaStream) => {
    const video = remoteRef.current
    // PeerJS emits 'stream' once per remote track — video first, then audio —
    // and both events carry the same MediaStream. Treating the second one as a
    // replacement stopped the tracks that had just started, which is why both
    // sides saw an ended video track and a black frame.
    if (remoteStreamRef.current === stream) {
      if (video && video.srcObject !== stream) video.srcObject = stream
      void video?.play().catch(() => undefined)
      setRemoteReady(true)
      setReconnecting(false)
      setError('')
      setStatus('Connected — you are both live.')
      return
    }
    // Track multiple remote streams for multi-guest support.
    setRemoteStreams((prev) => [...prev.filter((s) => s !== stream), stream])
    setGuestCount((prev) => Math.max(prev, 1))
    if (!video) return
    // Only the stream being replaced is stopped; the incoming one is live.
    remoteStreamRef.current?.getTracks().forEach((track) => track.stop())
    remoteStreamRef.current = stream
    stream.getVideoTracks().forEach((track) => {
      track.onended = () =>
        remoteLost('The other camera stopped sending video. Tap Reconnect.')
    })
    stream.getAudioTracks().forEach((track) => {
      track.onended = () =>
        remoteLost('The other camera stopped sending audio. Tap Reconnect.')
    })
    video.srcObject = stream
    // Keep audio unmuted so the remote user can be heard; mobile Safari
    // may still require a user gesture — the tap-to-play overlay handles it.
    video.muted = false
    setRemoteReady(true)
    setRemotePlaying(false)
    setReconnecting(false)
    setError('')
    setStatus('Connected — you are both live.')
    // Browsers block autoplay with sound, and a blocked play leaves the frame
    // black. Fall back to a muted play so the picture always shows, and let
    // the tap-to-play overlay turn the sound on.
    const start = () => {
      void video.play().catch(() => {
        video.muted = true
        void video.play().catch(() => undefined)
      })
    }
    start()
    video.addEventListener('loadedmetadata', start, { once: true })
  }

  const remoteLost = (message: string) => {
    remoteStreamRef.current?.getTracks().forEach((track) => track.stop())
    remoteStreamRef.current = null
    if (remoteRef.current) remoteRef.current.srcObject = null
    setRemoteReady(false)
    setRemotePlaying(false)
    setReconnecting(false)
    setError(message)
    setStatus('Media connection lost.')
  }

  const watchCall = (call: PeerCall) => {
    callRef.current = call
    call.on('stream', attachRemote)
    call.on('close', () => {
      if (callRef.current !== call) return
      callRef.current = null
      setGuestCount((prev) => Math.max(0, prev - 1))
      setRemoteStreams((prev) => prev.filter((s) => s !== remoteStreamRef.current))
      remoteLost('The other camera disconnected. Tap Reconnect.')
    })
    call.on('error', () => {
      if (callRef.current !== call) return
      callRef.current = null
      remoteLost('The camera connection dropped. Tap Reconnect.')
    })
  }

  const connectGuest = (id: string) => {
    if (!streamRef.current) {
      setError('The camera is not ready yet.')
      return
    }
    const Ctor = window.Peer
    if (!Ctor) {
      setError('Live rooms could not load. Check your connection and try again.')
      setStatus('Live rooms could not load.')
      return
    }
    joined.current = true
    setRole('guest')
    setRoom(id)
    setStatus('Joining the room…')
    setError('')
    setRemoteReady(false)
    setRemotePlaying(false)
    const peer = new Ctor(undefined, peerOptions)
    peerRef.current = peer
    peer.on('open', () => {
      if (peerRef.current !== peer || !streamRef.current) return
      watchCall(peer.call(id, streamRef.current))
    })
    peer.on('error', (peerError) => {
      if (peerRef.current !== peer) return
      setReconnecting(false)
      const message =
        peerError.type === 'peer-unavailable'
          ? 'That room is closed. Ask for a fresh live link.'
          : peerError.type === 'unavailable-id'
            ? 'The room id is no longer available. Create a new room.'
            : 'The live room hit a snag. Tap Reconnect to try again.'
      setError(message)
      setStatus('Live room connection failed.')
    })
    peer.on('disconnected', () => {
      if (peerRef.current !== peer || !callRef.current) return
      setError('Lost the room signal. Tap Reconnect.')
      setStatus('Signalling connection lost.')
    })
  }

  const joinRoom = (id: string) => {
    if (joined.current || !streamRef.current) return
    connectGuest(id)
  }

  const startCamera = async () => {
    setCameraReady(false)
    setCameraBlocked(false)
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('This browser cannot open a camera.')
        return
      }
      // Release the previous camera before asking again — Android Chrome
      // refuses a second stream while the first one still holds the lens.
      streamRef.current?.getVideoTracks().forEach((track) => track.stop())
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      })
      // Retrying the camera must not throw away a mic the user already gave us.
      // Otherwise a silent track keeps the call's audio line open for later.
      const micTrack = micRef.current?.getAudioTracks()[0]
      if (micTrack) {
        micTrack.enabled = !micMuted
        stream.addTrack(micTrack)
      } else {
        const quiet = silentTrack()
        if (quiet) stream.addTrack(quiet)
      }
      streamRef.current = stream
      setMicMuted(!micTrack)
      if (localRef.current) {
        localRef.current.srcObject = stream
        void localRef.current.play().catch(() => undefined)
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
      setCameraBlocked(true)
      setStatus('Camera blocked — allow access, then tap Retry camera.')
    }
  }

  useEffect(() => {
    void startCamera()
    return () => stopEverything()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Background / tab recovery: when the tab becomes visible again, check if
  // the connection is still alive and re-attempt if needed. Clean up on
  // beforeunload so we don't leave a dead peer connection behind.
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        setBackgrounded(false)
        // Resume video playback (mobile browsers pause on background).
        void localRef.current?.play().catch(() => undefined)
        void remoteRef.current?.play().catch(() => undefined)
        // If we were backgrounded and the connection dropped, reconnect.
        if (backgrounded && room && !remoteReady && !error) {
          reconnect()
        }
      } else {
        setBackgrounded(true)
      }
    }
    const handleBeforeUnload = () => {
      stopEverything()
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('beforeunload', handleBeforeUnload)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backgrounded, room, remoteReady, error])

  useEffect(() => {
    if (!remoteReady) return
    const video = remoteRef.current as
      | (HTMLVideoElement & { webkitDecodedFrameCount?: number })
      | null
    if (!video) return
    const frameCount = () => {
      const quality = video.getVideoPlaybackQuality?.()
      const decoded = video.webkitDecodedFrameCount ?? 0
      return Math.max(quality?.totalVideoFrames ?? 0, decoded)
    }
    const supported =
      typeof video.getVideoPlaybackQuality === 'function' ||
      typeof video.webkitDecodedFrameCount === 'number'
    if (!supported) return
    let lastFrames = frameCount()
    let lastMoved = Date.now()
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        lastFrames = frameCount()
        lastMoved = Date.now()
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    // A live MediaStream can keep advancing currentTime after frames stop, so
    // watch the decoded/painted frame count instead.
    const timer = window.setInterval(() => {
      if (video.paused || document.visibilityState !== 'visible') {
        lastFrames = frameCount()
        lastMoved = Date.now()
        return
      }
      const frames = frameCount()
      if (frames !== lastFrames) {
        lastFrames = frames
        lastMoved = Date.now()
        return
      }
      if (Date.now() - lastMoved > 7000) {
        remoteLost('The other camera froze. Tap Reconnect to try again.')
      }
    }, 1000)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remoteReady])

  useEffect(() => {
    if (!room || remoteReady || error) return
    const timer = window.setTimeout(
      () => {
        setError(
          role === 'host'
            ? 'No camera connection yet. Ask them to tap Reconnect, or copy the link again.'
            : 'Could not connect the cameras. Tap Reconnect below.',
        )
        setStatus('Media connection timed out.')
      },
      role === 'host' ? 25000 : 15000,
    )
    return () => window.clearTimeout(timer)
  }, [room, remoteReady, role, error])

  const connectHost = (id: string) => {
    const Ctor = window.Peer
    if (!Ctor) {
      setError('Live rooms could not load. Check your connection and try again.')
      setStatus('Live rooms could not load.')
      return
    }
    const peer = new Ctor(id, peerOptions)
    peerRef.current = peer
    setRole('host')
    setRoom(id)
    setStatus('Room open — waiting for your person.')
    setError('')
    setRemoteReady(false)
    setRemotePlaying(false)
    peer.on('open', () => {
      if (peerRef.current !== peer) return
      setStatus('Room open — send the link.')
    })
    peer.on('call', (call) => {
      if (peerRef.current !== peer || !streamRef.current) return
      call.answer(streamRef.current)
      setGuestCount((prev) => prev + 1)
      watchCall(call)
    })
    peer.on('error', (peerError) => {
      if (peerRef.current !== peer) return
      setReconnecting(false)
      const message =
        peerError.type === 'unavailable-id'
          ? 'The room id is no longer available. Create a new room.'
          : 'The live room hit a snag. Tap Reconnect to try again.'
      setError(message)
      setStatus('Live room connection failed.')
    })
    peer.on('disconnected', () => {
      if (peerRef.current !== peer) return
      setError('Lost the room signal. Tap Reconnect.')
      setStatus('Signalling connection lost.')
    })
  }

  const createRoom = () => {
    if (!streamRef.current) {
      setStatus('The camera is not ready yet.')
      return
    }
    if (peerRef.current) {
      peerRef.current.destroy()
      peerRef.current = null
    }
    const id = `sideb-live-${Math.random().toString(36).slice(2, 8)}`
    connectHost(id)
  }

  const reconnect = () => {
    if (!room || !streamRef.current || !cameraReady) {
      setError('Camera is not ready. Allow camera access, then try again.')
      return
    }
    // Cancel any pending reconnect timeout to avoid races.
    if (reconnectRef.current) window.clearTimeout(reconnectRef.current)
    setReconnecting(true)
    setError('')
    setStatus('Reconnecting…')
    setRemoteReady(false)
    setRemotePlaying(false)
    setGuestCount(0)
    setRemoteStreams([])
    if (remoteRef.current) remoteRef.current.srcObject = null
    callRef.current?.close()
    callRef.current = null
    peerRef.current?.destroy()
    peerRef.current = null
    joined.current = false
    // Give PeerJS a moment to release the old peer id before reclaiming it.
    reconnectRef.current = window.setTimeout(() => {
      if (role === 'host') connectHost(room)
      else connectGuest(room)
    }, role === 'host' ? 300 : 0)
  }

  // Ensure the timeout is cleared when the component unmounts.
  useEffect(() => {
    return () => {
      if (reconnectRef.current) window.clearTimeout(reconnectRef.current as number)
    }
  }, [])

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
    g.filter = filterSpec.ctx
    g.fillStyle = '#0b0b0b'
    g.fillRect(0, 0, canvas.width, canvas.height)
    drawCover(g, local, 0, 0, 800, 1200)
    drawCover(g, remote, 800, 0, 800, 1200)
    g.filter = 'none'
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
          <div className="vf-frame live-blend">
            <div className="live-feed local">
              <video
                ref={localRef}
                className="vf-video"
                style={{ filter: filterSpec.css }}
                autoPlay
                muted
                playsInline
              />
              <span className="live-tag">You</span>
            </div>
            <div className="live-feed remote">
              <video
                ref={remoteRef}
                className="vf-video"
                style={{ filter: filterSpec.css }}
                autoPlay
                muted
                playsInline
                onPlaying={() => setRemotePlaying(true)}
                onClick={() => {
                  const remote = remoteRef.current
                  if (!remote) return
                  remote.muted = false
                  void remote.play().catch(() => {
                    remote.muted = true
                    void remote.play().catch(() => undefined)
                  })
                }}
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
                  onClick={() => {
                    const remote = remoteRef.current
                    if (!remote) return
                    remote.muted = false
                    void remote.play().catch(() => {
                      remote.muted = true
                      void remote.play().catch(() => undefined)
                    })
                  }}
                >
                  Tap to start the video
                </button>
              )}
              <span className="live-tag">Them</span>
            </div>
            <span className="live-divider" aria-hidden="true" />
            {flash && <div className="live-flash" aria-hidden="true" />}
          </div>

          {/* Live filter bar — below the blended camera frame */}
          <div className="filter-bar" role="group" aria-label="Live photobooth filter">
            <span className="micro-label filter-bar-label">Look</span>
            {FILTER_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                className={`filter-pill ${filter === option.id ? 'on' : ''}`}
                onClick={() => setFilter(option.id)}
                aria-pressed={filter === option.id}
                title={option.note}
              >
                {option.label}
              </button>
            ))}
          </div>
        {filter === 'face-paint' && (
          <FacePaint
            videoRef={localRef}
            onFacePainted={() => notify('Face paint captured.')}
            onCancel={() => setFilter('original')}
          />
        )}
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
            {guestCount > 1 && (
              <span className="live-guest-count"> · {guestCount} connected</span>
            )}
          </p>

          {cameraBlocked && (
            <p className="live-tip" role="alert">
              Tap the lock / tune icon in your browser address bar → Permissions
              → Allow camera, then tap Retry camera.
            </p>
          )}

          <button
            type="button"
            className={`pill ${!micMuted ? 'on' : ''}`}
            onClick={() => void toggleMic()}
            aria-pressed={!micMuted}
            aria-label={micMuted ? 'Turn on the microphone' : 'Mute microphone'}
          >
            {micMuted ? '🔇 Mic off — tap for sound' : '🎤 Mic live'}
          </button>

          {error && (
            <p className="live-error" role="alert">
              {error}
            </p>
          )}

          {room && error && (
            <button
              type="button"
              className="cta large outline"
              onClick={reconnect}
              disabled={reconnecting || !cameraReady}
            >
              {reconnecting ? 'Reconnecting…' : 'Reconnect'}
            </button>
          )}

          <button
            type="button"
            className="cta large"
            onClick={takePicture}
            disabled={!remoteReady}
          >
            Take a picture
          </button>
          {!cameraReady && (
            <button
              type="button"
              className="quiet retry-camera"
              onClick={() => void startCamera()}
            >
              Retry camera
            </button>
          )}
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
