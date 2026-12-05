import { useEffect, useMemo, useRef, useState } from 'react'
import { music } from '../lib/audio'
import { demoPortrait } from '../lib/demo'
import { POSE_PROMPTS, type Draft } from '../lib/draft'
import { compressFrame } from '../lib/image'
import { Lyrics, SoundToggle, ThemeTag, Vinyl } from './bits'

type Permission = 'pending' | 'ready' | 'denied' | 'unsupported'

type Props = {
  draft: Draft
  role: 'host' | 'guest'
  leftPoses: string[] | null
  retakeIndex: number | null
  existing: string[] | null
  onChange: (patch: Partial<Draft>) => void
  onFinished: (poses: string[]) => void
  onCancel: () => void
  notify: (message: string) => void
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function Capture({
  draft,
  role,
  leftPoses,
  retakeIndex,
  existing,
  onChange,
  onFinished,
  onCancel,
  notify,
}: Props) {
  const track = draft.track
  const side = role === 'guest' ? 'b' : 'a'
  const demoSeed = side === 'b' ? 17 : 5
  const [permission, setPermission] = useState<Permission>('pending')
  const [demo, setDemo] = useState(false)
  const [shots, setShots] = useState<string[]>(() =>
    existing ? [...existing] : ['', '', '', ''],
  )
  const [phase, setPhase] = useState<'ready' | 'shooting'>('ready')
  const [active, setActive] = useState<number | null>(null)
  const [count, setCount] = useState<number>(draft.countdown)
  const [flash, setFlash] = useState(false)
  const [ghost, setGhost] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const cancelled = useRef(false)
  const mounted = useRef(true)

  const indices = useMemo(
    () => (retakeIndex !== null ? [retakeIndex] : [0, 1, 2, 3]),
    [retakeIndex],
  )

  const stopStream = () => {
    streamRef.current?.getTracks().forEach((stream) => stream.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
  }

  const openCamera = async () => {
    setPermission('pending')
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setPermission('unsupported')
        return
      }
      stopStream()
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      })
      if (!mounted.current) {
        stream.getTracks().forEach((stream) => stream.stop())
        return
      }
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play().catch(() => undefined)
      }
      setDemo(false)
      setPermission('ready')
    } catch {
      setPermission('denied')
    }
  }

  useEffect(() => {
    mounted.current = true
    void openCamera()
    return () => {
      mounted.current = false
      cancelled.current = true
      stopStream()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!demo || !videoRef.current) return
    videoRef.current.srcObject = null
    stopStream()
  }, [demo])

  const demoPreview = useMemo(
    () => (demo ? demoPortrait(demoSeed + (active ?? 0), side) : ''),
    [demo, active, side, demoSeed],
  )

  function captureShot(index: number): string {
    if (demo) return demoPortrait(demoSeed + index, side)
    const video = videoRef.current
    if (!video || !video.videoWidth) return ''
    const canvas = document.createElement('canvas')
    canvas.width = 600
    canvas.height = 800
    const g = canvas.getContext('2d')!
    g.save()
    g.translate(600, 0)
    g.scale(-1, 1)
    const scale = Math.max(600 / video.videoWidth, 800 / video.videoHeight)
    const w = video.videoWidth * scale
    const h = video.videoHeight * scale
    g.drawImage(video, (600 - w) / 2, (800 - h) / 2, w, h)
    g.restore()
    return canvas.toDataURL('image/jpeg', 0.76)
  }

  const waitForVideo = async () => {
    const video = videoRef.current
    if (!video || demo) return
    const started = Date.now()
    while (video.videoWidth === 0 && Date.now() - started < 2500)
      await sleep(100)
  }

  const startShooting = async () => {
    if (phase === 'shooting') return
    if (!demo && permission !== 'ready') return
    cancelled.current = false
    setPhase('shooting')
    if (track) void music.play(track)
    await waitForVideo()
    const next = [...shots]
    for (const index of indices) {
      if (cancelled.current) break
      setActive(index)
      setCount(draft.countdown)
      await sleep(260)
      for (let n = draft.countdown; n > 0; n--) {
        if (cancelled.current) break
        setCount(n)
        await sleep(1000)
      }
      if (cancelled.current) break
      setCount(0)
      void music.shutter()
      setFlash(true)
      window.setTimeout(() => {
        if (mounted.current) setFlash(false)
      }, 460)
      const raw = captureShot(index)
      if (!raw) {
        notify('The camera did not hand over a frame. Try demo mode.')
        cancelled.current = true
        break
      }
      next[index] = await compressFrame(raw)
      setShots([...next])
      await sleep(950)
    }
    if (!mounted.current) return
    setPhase('ready')
    setActive(null)
    if (!cancelled.current) onFinished(next)
  }

  const stopShooting = () => {
    cancelled.current = true
    setPhase('ready')
    setActive(null)
    setCount(draft.countdown)
  }

  const retaking = retakeIndex !== null
  const currentPair = role === 'guest' ? draft.nameB : draft.nameA
  const currentCity = role === 'guest' ? draft.cityB : draft.cityA
  const canShoot = demo || permission === 'ready'

  return (
    <div className="screen capture">
      <header className="booth-header">
        <button
          type="button"
          className="back-btn"
          onClick={onCancel}
          aria-label="Leave the booth"
        >
          ←
        </button>
        <div className="booth-title">
          <span className="micro-label">
            {phase === 'shooting'
              ? `Shooting · frame ${(active ?? 0) + 1} of 4`
              : retaking
                ? `Retake frame ${retakeIndex! + 1}`
                : role === 'guest'
                  ? 'The other half'
                  : 'Get ready'}
          </span>
          <h1>
            {phase === 'shooting'
              ? 'Look up, smile.'
              : retaking
                ? 'One more take.'
                : role === 'guest'
                  ? `Shoot your half, ${currentPair || 'you'}.`
                  : 'Get in the frame.'}
          </h1>
        </div>
        <div className="booth-tools">
          <ThemeTag theme={draft.theme} />
          <SoundToggle />
        </div>
      </header>

      <div className={`booth-grid ${draft.theme}`}>
        <aside className="booth-rail">
          <div>
            <span className="rail-brand">SIDEB</span>
            <p className="rail-slogan">4 poses · 1 song · 2 cities</p>
          </div>
          <div className="rail-card">
            <span className="micro-label">
              {draft.mode === 'coop' ? 'Co-op booth' : 'Solo booth'}
            </span>
            <p className="rail-card-title">
              {draft.mode === 'coop'
                ? role === 'guest'
                  ? 'Right column · frames 5–8'
                  : 'Left column · frames 1–4'
                : draft.layout === 'grid'
                  ? '2×2 grid'
                  : draft.layout === 'album'
                    ? 'Album collector strip'
                    : '1×4 vertical strip'}
            </p>
            <p className="rail-card-copy">
              {role === 'guest'
                ? `You are shooting beside ${draft.nameA || 'your person'} in ${draft.cityA || 'their city'} — to the same song.`
                : draft.mode === 'coop'
                  ? 'You shoot four. Then send the link and they shoot four beside yours.'
                  : 'Four frames, one song. Customise the film afterwards.'}
            </p>
          </div>
          <div className="rail-track">
            <span className="micro-label">Now playing</span>
            <p>{track?.title ?? 'No track yet'}</p>
            <span>{track?.artist ?? 'Pick one before you start'}</span>
          </div>
          <span className="rail-foot">
            Mirrored front camera · nothing uploaded until you send
          </span>
        </aside>

        <div className="booth-main">
          <div className="stage-wrap">
            {leftPoses && (
              <aside className="ghost-col">
                <div className="ghost-head">
                  <span className="micro-label">Person A</span>
                  <span>{draft.cityA}</span>
                </div>
                <div className="ghost-list">
                  {leftPoses.map((pose, i) => (
                    <button
                      key={i}
                      type="button"
                      className={`ghost-thumb ${ghost ? 'on' : ''} ${active === i ? 'active' : ''}`}
                      onClick={() => setGhost((current) => !current)}
                      aria-label={`Toggle ghost guide for frame ${i + 1}`}
                    >
                      <img src={pose} alt="" />
                      <span>{i + 1}</span>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className={`pill ${ghost ? 'on' : ''}`}
                  onClick={() => setGhost((current) => !current)}
                >
                  {ghost ? 'Ghost guide on' : 'Ghost guide off'}
                </button>
                <p className="ghost-note">
                  Line up a hand heart with their frame.
                </p>
              </aside>
            )}

            <div className="stage">
              <div className={`vf-frame ${phase === 'shooting' ? 'is-shooting' : ''}`}>
                <video
                  ref={videoRef}
                  className={`vf-video ${demo || permission !== 'ready' ? 'is-hidden' : ''}`}
                  autoPlay
                  muted
                  playsInline
                />
                {demo && demoPreview && (
                  <img className="vf-demo" src={demoPreview} alt="" />
                )}
                {!demo && permission !== 'ready' && (
                  <div className="vf-offline">
                    <span className="vf-offline-ring" />
                    <p>Camera is off</p>
                    <span>Demo mode still shoots the whole strip.</span>
                  </div>
                )}
                {ghost && leftPoses && (
                  <img
                    className="vf-ghost"
                    src={leftPoses[Math.min(active ?? 0, 3)]}
                    alt=""
                  />
                )}
                <span className="vf-badge">
                  <i className={demo ? 'led demo' : 'led'} />
                  {demo ? 'Demo portraits' : 'Live · front cam'}
                </span>
                <span className="vf-frame-no">
                  {String((active ?? 0) + 1).padStart(2, '0')} / 04
                </span>
                {phase === 'shooting' && (
                  <div className="countdown" aria-live="polite">
                    <span>{count > 0 ? count : 'SMILE'}</span>
                    <p>{POSE_PROMPTS[Math.min(active ?? 0, 3)]}</p>
                  </div>
                )}
                {phase === 'ready' && (
                  <div className="vf-ready">
                    <p>
                      {retaking
                        ? 'Frame the shot again. The shutter fires after the countdown.'
                        : 'When the countdown hits zero, the shutter clicks and the frame locks in.'}
                    </p>
                  </div>
                )}
              </div>

              <div className="slots" aria-label="Captured frames">
                {shots.map((shot, i) => (
                  <div
                    key={i}
                    className={`slot ${shot ? 'filled' : ''} ${active === i ? 'active' : ''} ${retaking && retakeIndex === i ? 'retake' : ''}`}
                  >
                    {shot ? (
                      <img src={shot} alt={`Frame ${i + 1}`} />
                    ) : (
                      <span className="slot-empty">
                        <em>{String(i + 1).padStart(2, '0')}</em>
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {phase === 'ready' ? (
            <div className="getready">
              {permission === 'denied' || permission === 'unsupported' ? (
                <div className="permission" role="alert">
                  <div>
                    <strong>
                      {permission === 'unsupported'
                        ? 'This browser cannot see a camera.'
                        : 'The camera is playing hard to get.'}
                    </strong>
                    <p>
                      Allow camera access in the address bar and try again — or
                      take the demo booth with illustrated sample portraits.
                    </p>
                  </div>
                  <div className="permission-actions">
                    <button
                      type="button"
                      className="cta small"
                      onClick={() => void openCamera()}
                    >
                      Retry camera
                    </button>
                    <button
                      type="button"
                      className="quiet"
                      onClick={() => setDemo(true)}
                    >
                      Demo mode (sample portraits)
                    </button>
                  </div>
                </div>
              ) : null}

              <div className="gr-fields">
                <label className="field">
                  <span>Your name</span>
                  <input
                    value={currentPair}
                    maxLength={24}
                    placeholder="Mina"
                    onChange={(e) =>
                      onChange(
                        role === 'guest'
                          ? { nameB: e.target.value }
                          : { nameA: e.target.value },
                      )
                    }
                  />
                </label>
                <label className="field">
                  <span>Your city</span>
                  <input
                    value={currentCity}
                    maxLength={40}
                    placeholder={role === 'guest' ? 'Seoul' : 'Johannesburg'}
                    onChange={(e) =>
                      onChange(
                        role === 'guest'
                          ? { cityB: e.target.value }
                          : { cityA: e.target.value },
                      )
                    }
                  />
                </label>
                <div className="field field-static">
                  <span>Song</span>
                  <p>{track?.title ?? 'No track yet'}</p>
                </div>
              </div>

              <div className="gr-options">
                <div className="seg-block">
                  <span className="micro-label">Countdown</span>
                  <div className="seg" role="group" aria-label="Countdown length">
                    {([3, 5] as const).map((n) => (
                      <button
                        key={n}
                        type="button"
                        className={draft.countdown === n ? 'on' : ''}
                        onClick={() => {
                          onChange({ countdown: n })
                          setCount(n)
                        }}
                      >
                        {n}s
                      </button>
                    ))}
                  </div>
                </div>
                <div className="gr-start">
                  <button
                    type="button"
                    className="cta large"
                    onClick={() => void startShooting()}
                    disabled={!canShoot}
                  >
                    {retaking ? 'Retake frame' : 'Start booth'}
                  </button>
                  <span className="gr-caption">
                    {demo
                      ? 'Demo mode · sample portraits, no camera needed'
                      : permission === 'ready'
                        ? '4 poses · shutter sound on'
                        : 'Waiting for the camera'}
                  </span>
                </div>
              </div>

              <div className="gr-foot">
                <button
                  type="button"
                  className={`pill ${demo ? 'on' : ''}`}
                  onClick={() => setDemo(true)}
                >
                  Use demo portraits
                </button>
                {demo && (
                  <button
                    type="button"
                    className="pill"
                    onClick={() => void openCamera()}
                  >
                    Use my camera
                  </button>
                )}
                {retaking && (
                  <button
                    type="button"
                    className="pill"
                    onClick={stopShooting}
                  >
                    Cancel retake
                  </button>
                )}
                <span className="gr-city">
                  {draft.mode === 'coop' ? (
                    <>
                      {draft.cityA || 'City A'} <span className="dot" />{' '}
                      {draft.cityB || 'City B'}
                    </>
                  ) : (
                    draft.cityA || 'Somewhere'
                  )}
                </span>
              </div>
            </div>
          ) : (
            <div className="shooting-bar">
              <div>
                <span className="micro-label">
                  Frame {(active ?? 0) + 1} of 4
                </span>
                <p>{POSE_PROMPTS[Math.min(active ?? 0, 3)]}</p>
              </div>
              <button type="button" className="quiet" onClick={stopShooting}>
                Stop
              </button>
            </div>
          )}

          {draft.theme === 'velvet' && (
            <div className="velvet-under">
              <Vinyl track={track} />
              <Lyrics track={track} compact />
            </div>
          )}
        </div>

        {draft.theme === 'editorial' && <Lyrics track={track} />}
      </div>

      {flash && <div className="flash-screen" aria-hidden="true" />}
    </div>
  )
}
