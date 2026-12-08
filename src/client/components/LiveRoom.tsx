import { useEffect, useRef, useState } from 'react'
import type { Draft } from '../lib/draft'
import { FILTER_OPTIONS, filterById } from '../../shared/filters'
import { FacePaint } from './FacePaint'

type PeerCall = {
  answer: (stream: MediaStream) => void
  // PeerJS puts the remote peer id on the MediaConnection.
  peer?: string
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
  reconnect?: () => void
  open?: boolean
  disconnected?: boolean
  destroy: () => void
  openDataChannel: (label: string) => DataConn
}

type DataConn = {
  id: string
  peer: string
  label: string
  open: boolean
  on: (event: string, cb: (data: unknown) => void) => void
  send: (data: unknown) => void
  close: () => void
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
  // Recovery reads these from timers, where React state would be stale.
  const roleRef = useRef<'host' | 'guest'>('host')
  const roomRef = useRef('')
  const remotePeerRef = useRef('')
  const recoveringRef = useRef(false)
  const recoveryRef = useRef<{
    attempts: number
    timer: number | null
    watchdog: number | null
    kind: 'signal' | 'network' | ''
  }>({ attempts: 0, timer: null, watchdog: null, kind: '' })
  // Which half of the link broke: the room server (signal) or the path
  // between the two cameras (network).
  const [linkIssue, setLinkIssue] = useState<'signal' | 'network' | ''>('')
  const [attempts, setAttempts] = useState(0)
  // Shutter sync: a tap on either side fires both cameras together.
  const [syncReady, setSyncReady] = useState(false)
  const [firing, setFiring] = useState(false)
  const [shutterNote, setShutterNote] = useState('')
  const dataRef = useRef<DataConn | null>(null)

  useEffect(() => {
    roleRef.current = role
    roomRef.current = room
  }, [role, room])

  const stopEverything = () => {
    clearRecoveryTimers()
    recoveringRef.current = false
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
    settleConnected()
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

  const clearRecoveryTimers = () => {
    const state = recoveryRef.current
    if (state.timer) window.clearTimeout(state.timer)
    if (state.watchdog) window.clearTimeout(state.watchdog)
    state.timer = null
    state.watchdog = null
  }

  const settleConnected = () => {
    clearRecoveryTimers()
    recoveringRef.current = false
    recoveryRef.current.attempts = 0
    setAttempts(0)
    setLinkIssue('')
  }

  const MAX_RECOVERY_ATTEMPTS = 3

  const describeLink = (kind: 'signal' | 'network') =>
    kind === 'signal'
      ? '— the room server dropped the connection. Your camera and their picture are not the problem.'
      : '— the two cameras could not reach each other. That is the pair of networks, not the room.'

  // Rebuild the media connection over the signalling socket that is still
  // open. PeerJS 1.5 never renegotiates (it only listens for the first offer),
  // so a fresh call is how a new ICE generation is negotiated.
  const recoverMedia = (kind: 'signal' | 'network') => {
    const peer = peerRef.current
    const stream = streamRef.current
    if (!peer || !stream || !roomRef.current || recoveringRef.current) return
    // A host with nobody in the room has nothing to rebuild yet.
    if (kind === 'network' && roleRef.current === 'host' && !remotePeerRef.current) {
      return
    }

    clearRecoveryTimers()
    const attempt = recoveryRef.current.attempts + 1
    recoveryRef.current.attempts = attempt
    recoveryRef.current.kind = kind
    setAttempts(attempt)
    setLinkIssue(kind)
    setError('')
    setRemoteReady(false)
    setRemotePlaying(false)

    if (attempt > MAX_RECOVERY_ATTEMPTS) {
      recoveringRef.current = false
      setReconnecting(false)
      setStatus('Could not recover the live link.')
      setError(
        kind === 'signal'
          ? 'The room server kept dropping you. Reload, then open the room again.'
          : 'Your two networks cannot reach each other. This pair needs a TURN relay — a public one is only a stopgap.',
      )
      return
    }

    recoveringRef.current = true
    setReconnecting(true)
    setStatus(
      kind === 'signal'
        ? `Room signal lost — rebuilding the link (${attempt}/${MAX_RECOVERY_ATTEMPTS})…`
        : `Network dropped — restarting the camera link (${attempt}/${MAX_RECOVERY_ATTEMPTS})…`,
    )

    // A dead signalling socket cannot carry a new call: go straight to a
    // fresh peer while keeping the attempt count.
    if (kind === 'signal' && (peer.disconnected || peer.open === false)) {
      rebuildPeer('signal')
      return
    }

    // Drop only the dead media connection: the signalling socket stays up, so
    // this is a fresh ICE negotiation rather than a whole new room.
    callRef.current?.close()
    callRef.current = null
    remoteStreamRef.current?.getTracks().forEach((track) => track.stop())
    remoteStreamRef.current = null
    if (remoteRef.current) remoteRef.current.srcObject = null
    setGuestCount(0)
    setRemoteStreams([])

    recoveryRef.current.timer = window.setTimeout(() => {
      const target =
        roleRef.current === 'host' ? remotePeerRef.current : roomRef.current
      if (!target) return
      try {
        watchCall(peer.call(target, stream))
      } catch {
        rebuildPeer(kind)
        return
      }
      // No picture from the rebuilt call: the signalling path itself is
      // suspect, so start the room over from scratch.
      recoveryRef.current.watchdog = window.setTimeout(() => {
        if (remoteStreamRef.current) return
        rebuildPeer(kind)
      }, 9000)
    }, 500)
  }

  // Last resort: throw the whole peer away and rejoin, keeping the attempt
  // count so a hopeless pair of networks stops looping.
  const rebuildPeer = (kind: 'signal' | 'network') => {
    const id = roomRef.current
    if (!id) return
    clearRecoveryTimers()
    callRef.current?.close()
    callRef.current = null
    peerRef.current?.destroy()
    peerRef.current = null
    joined.current = false
    remoteStreamRef.current?.getTracks().forEach((track) => track.stop())
    remoteStreamRef.current = null
    if (remoteRef.current) remoteRef.current.srcObject = null
    setRemoteReady(false)
    setRemotePlaying(false)
    setStatus(
      kind === 'signal' ? 'Rejoining the room…' : 'Restarting the room connection…',
    )
    recoveringRef.current = true
    setReconnecting(true)
    if (roleRef.current === 'host') connectHost(id)
    else connectGuest(id)
  }

  const watchCall = (call: PeerCall) => {
    callRef.current = call
    if (call.peer) remotePeerRef.current = call.peer
    call.on('stream', attachRemote)

    // ICE tells us whether the cameras can see each other; the peer socket
    // tells us whether the room server can.
    const connection = call.peerConnection
    if (connection) {
      const onIceState = () => {
        if (callRef.current !== call) return
        const state = connection.iceConnectionState
        if (state === 'connected' || state === 'completed') {
          settleConnected()
          return
        }
        if (recoveringRef.current) return
        if (state === 'failed') {
          recoverMedia('network')
          return
        }
        if (state === 'disconnected') {
          // Phones drop a beat when they change towers; only a stuck one is a
          // failure. Re-check after the grace period.
          clearRecoveryTimers()
          recoveryRef.current.timer = window.setTimeout(() => {
            const now = connection.iceConnectionState
            if (now === 'failed' || now === 'disconnected') {
              recoverMedia('network')
            }
          }, 3000)
        }
      }
      connection.addEventListener('iceconnectionstatechange', onIceState)
      // connectionState adds the browser's own verdict (failed/closed), which
      // sometimes lands before ICE reports anything.
      connection.addEventListener('connectionstatechange', () => {
        if (callRef.current !== call || recoveringRef.current) return
        const state = connection.connectionState
        if (state === 'connected') {
          settleConnected()
        } else if (state === 'failed' || state === 'closed') {
          recoverMedia('network')
        }
      })
    }

    call.on('close', () => {
      if (callRef.current !== call) return
      callRef.current = null
      setGuestCount(0)
      setRemoteStreams([])
      remoteLost('The other camera disconnected. Rebuilding the link…')
      recoverMedia('network')
    })
    call.on('error', () => {
      if (callRef.current !== call) return
      callRef.current = null
      remoteLost('The camera connection dropped. Rebuilding the link…')
      recoverMedia('network')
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
    // Either side may rebuild the media connection, so the guest answers
    // incoming calls too — otherwise a host-initiated recovery rings into
    // nothing.
    peer.on('call', (call) => {
      if (peerRef.current !== peer || !streamRef.current) return
      call.answer(streamRef.current)
      watchCall(call)
      openDataChannel(peer)
    })
    peer.on('error', (peerError) => {
      if (peerRef.current !== peer) return
      const signalTypes = [
        'network',
        'server-error',
        'socket-error',
        'socket-closed',
      ]
      if (peerError.type && signalTypes.includes(peerError.type)) {
        recoverMedia('signal')
        return
      }
      // Mid-recovery errors are expected; the ladder handles them.
      if (recoveringRef.current) return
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
      if (peerRef.current !== peer) return
      setLinkIssue('signal')
      setError('')
      setStatus('Room signal lost — reconnecting to the room server…')
      try {
        peer.reconnect?.()
      } catch {
        // The timed recheck below covers a reconnect that cannot start.
      }
      window.setTimeout(() => {
        if (peerRef.current !== peer) return
        if (peer.disconnected || peer.open === false) {
          recoverMedia('signal')
        } else if (!remoteStreamRef.current) {
          recoverMedia('signal')
        }
      }, 3000)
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
        remoteLost('The other camera froze. Rebuilding the link…')
        recoverMedia('network')
      }
    }, 1000)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remoteReady])

  // Supervisor: while there is no picture, keep rebuilding the link instead of
  // sitting on a dead one. recoverMedia stops itself after its attempt limit
  // and says which half of the link kept failing.
  useEffect(() => {
    if (!room || remoteReady) return
    // A host who is simply waiting for the link to be opened is not a failure.
    if (role === 'host' && !remotePeerRef.current) return
    let interval: number | undefined
    const grace = window.setTimeout(() => {
      interval = window.setInterval(() => {
        if (recoveringRef.current || remoteStreamRef.current) return
        recoverMedia(recoveryRef.current.kind === 'signal' ? 'signal' : 'network')
      }, 8000)
    }, 12000)
    return () => {
      window.clearTimeout(grace)
      if (interval) window.clearInterval(interval)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room, remoteReady])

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
      openDataChannel(peer)
    })
    peer.on('error', (peerError) => {
      if (peerRef.current !== peer) return
      const signalTypes = [
        'network',
        'server-error',
        'socket-error',
        'socket-closed',
      ]
              if (peerError.type && signalTypes.includes(peerError.type)) {
        recoverMedia('signal')
        return
      }
      // Mid-recovery errors are expected; the ladder handles them.
      if (recoveringRef.current) return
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
      setLinkIssue('signal')
      setError('')
      setStatus('Room signal lost — reconnecting to the room server…')
      try {
        peer.reconnect?.()
      } catch {
        // The timed recheck below covers a reconnect that cannot start.
      }
      window.setTimeout(() => {
        if (peerRef.current !== peer) return
        if (peer.disconnected || peer.open === false) {
          recoverMedia('signal')
        } else if (!remoteStreamRef.current) {
          recoverMedia('signal')
        }
      }, 3000)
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
    // A manual retry starts the automatic ladder over again.
    recoveryRef.current.attempts = 0
    recoveryRef.current.kind = ''
    recoveringRef.current = false
    setAttempts(0)
    setLinkIssue('')
    clearRecoveryTimers()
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

  // Shutter sync: open a data channel between peers so both cameras capture together
  const openDataChannel = (peer: PeerInstance) => {
    const dc = peer.openDataChannel('shutter')
    if (!dc) return
    dc.on('open', () => {
      setSyncReady(true)
      setShutterNote('Connection established')
    })
    dc.on('shutter', () => {
      if (!firing) takePicture()
    })
    dataRef.current = dc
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

          {linkIssue && (
            <p className="live-diagnosis" role="status">
              <strong>{linkIssue === 'signal' ? 'Signal' : 'Network'}</strong>{' '}
              {describeLink(linkIssue)}
              {attempts > 0 && attempts <= MAX_RECOVERY_ATTEMPTS && (
                <span className="live-diagnosis-count">
                  {' '}
                  Recovery {attempts} of {MAX_RECOVERY_ATTEMPTS}.
                </span>
              )}
            </p>
          )}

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
          <div className="live-shutter-row">
            <button
              type="button"
              className="pill ${syncReady ? 'on' : ''}"
              onClick={() => {
                if (firing) return
                setFiring(true)
                void takePicture()
                setTimeout(() => setFiring(false), 400)
                setShutterNote('Shutter fired by you')
              }}
              aria-label="Take a picture"
            >
              {syncReady ? 'Shutter' : 'Sync shutter'}
            </button>
            {!syncReady && (
              <span className="live-note" style={{ marginLeft: '12px' }}>
                Tap on either side to fire both cameras.
              </span>
            )}
          </div>
          <p className="live-note">
            No account, no recording, nothing stored. Just the two cameras.
          </p>
        </aside>
      </div>
    </div>
  )
}
