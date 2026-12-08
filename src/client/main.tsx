import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './style.css'
import type { Booth } from '../shared/types'
import { Capture } from './components/Capture'
import { Landing } from './components/Landing'
import { LiveRoom } from './components/LiveRoom'
import { Result, Sent } from './components/Result'
import { Studio } from './components/Studio'
import { Toast } from './components/bits'
import { copyText, loadSession, saveRightHalf } from './lib/api'
import { DEFAULT_DRAFT, draftFromBooth, type Draft } from './lib/draft'
import type { FilterId } from '../shared/types'
import { readHashBooth, serverLink, statelessLink } from './lib/session'
import {
  buildCoopLink,
  coopLink,
  hasCoopParam,
  readCoopParam,
} from './lib/coop'

type Route =
  | { name: 'home' }
  | { name: 'booth' }
  | { name: 'session'; id: string }
  | { name: 'live' }
  | { name: 'live-room' }
  | { name: 'coop' }

type Screen =
  | 'landing'
  | 'capture'
  | 'studio'
  | 'result'
  | 'sent'
  | 'live'
  | 'loading'
  | 'error'

function parseRoute(): Route {
  if (hasCoopParam()) return { name: 'coop' }
  const { pathname } = location
  if (
    /^\/live-room\/?$/i.test(pathname) ||
    new URLSearchParams(location.search).has('live')
  )
    return { name: 'live-room' }
  if (/^\/session\/live\/?$/i.test(pathname)) return { name: 'live' }
  const session = pathname.match(/^\/session\/([a-z0-9]{6,24})\/?$/i)
  if (session) return { name: 'session', id: session[1] }
  if (pathname === '/booth' || pathname === '/booth/') return { name: 'booth' }
  return { name: 'home' }
}

function App() {
  const [route, setRoute] = useState<Route>(() => parseRoute())
  const [screen, setScreen] = useState<Screen>(() => {
    const name = parseRoute().name
    if (name === 'home') return 'landing'
    if (name === 'booth') return 'capture'
    if (name === 'live-room') return 'live'
    return 'loading'
  })
  const [draft, setDraft] = useState<Draft>(DEFAULT_DRAFT)
  const [posesA, setPosesA] = useState<string[]>([])
  const [posesB, setPosesB] = useState<string[]>([])
  const [role, setRole] = useState<'host' | 'guest'>('host')
  const [boothId, setBoothId] = useState<string | null>(null)
  const [localBooth, setLocalBooth] = useState<Booth | null>(null)
  const [shareLink, setShareLink] = useState('')
  const [retakeIndex, setRetakeIndex] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [hostFilter, setHostFilter] = useState<FilterId>('original')
  const [toast, setToast] = useState('')
  const [copied, setCopied] = useState(false)
  const [loadError, setLoadError] = useState('')
  const toastTimer = useRef<number | null>(null)
  const copyTimer = useRef<number | null>(null)

  const notify = (message: string) => {
    setToast(message)
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(''), 4200)
  }

  useEffect(
    () => () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current)
      if (copyTimer.current) window.clearTimeout(copyTimer.current)
    },
    [],
  )

  useEffect(() => {
    const onPop = () => {
      const next = parseRoute()
      setRoute(next)
      if (next.name === 'home') setScreen('landing')
      if (next.name === 'live-room') setScreen('live')
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const go = (path: string) => {
    if (location.pathname !== path) history.pushState({}, '', path)
    setRoute(parseRoute())
  }

  const onChange = (patch: Partial<Draft>) =>
    setDraft((current) => ({ ...current, ...patch }))

  const routeKey = route.name === 'session' ? `session:${route.id}` : route.name

  useEffect(() => {
    if (
      route.name !== 'session' &&
      route.name !== 'live' &&
      route.name !== 'coop'
    )
      return
    let alive = true
    setScreen('loading')
    setLoadError('')

    const apply = (booth: Booth, stateless: boolean) => {
      setDraft(draftFromBooth(booth))
      setPosesA(booth.posesA)
      setPosesB(booth.posesB)
      setBoothId(stateless ? null : booth.id)
      setLocalBooth(stateless ? booth : null)
      setShareLink(stateless ? statelessLink(booth) : serverLink(booth.id))
      setRole('guest')
      setRetakeIndex(null)
      setHostFilter(booth.filter)
      setScreen(booth.posesB.length === 4 ? 'result' : 'capture')
    }

    if (route.name === 'coop') {
      const booth = readCoopParam()
      if (!booth) {
        setLoadError('This co-op link is missing its photos. Ask for a fresh one.')
        setScreen('error')
        return
      }
      apply(booth, true)
      setShareLink(coopLink(booth))
      return
    }

    if (route.name === 'live') {
      const booth = readHashBooth()
      if (booth) apply(booth, true)
      else {
        setLoadError('This share link is missing its photos. Ask for a fresh one.')
        setScreen('error')
      }
      return
    }

    loadSession(route.id)
      .then(({ booth }) => {
        if (alive) apply(booth, false)
      })
      .catch((error: unknown) => {
        if (!alive) return
        setLoadError(
          error instanceof Error
            ? error.message
            : 'That booth link is not working right now.',
        )
        setScreen('error')
      })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey])

  const startBooth = () => {
    setPosesA([])
    setPosesB([])
    setBoothId(null)
    setLocalBooth(null)
    setShareLink('')
    setRole('host')
    setHostFilter('original')
    setRetakeIndex(null)
    setCopied(false)
    go('/booth')
    setScreen('capture')
  }

  const startLive = () => {
    go('/live-room')
    setScreen('live')
  }

  const closeLive = () => {
    go('/')
    setScreen('landing')
  }

  const leaveBooth = () => {
    if (retakeIndex !== null) {
      setRetakeIndex(null)
      setScreen('studio')
      return
    }
    go('/')
    setScreen('landing')
  }

  const captured = (poses: string[]) => {
    if (role === 'guest') setPosesB(poses)
    else setPosesA(poses)
    setRetakeIndex(null)
    setScreen('studio')
  }

  const copyLink = async () => {
    if (!shareLink) return
    const ok = await copyText(shareLink)
    setCopied(ok)
    if (copyTimer.current) window.clearTimeout(copyTimer.current)
    copyTimer.current = window.setTimeout(() => setCopied(false), 3000)
    notify(
      ok
        ? 'Link copied. Send it to your person.'
        : 'Could not copy automatically — select the link and copy it.',
    )
  }

  const finish = async () => {
    if (saving) return
    setSaving(true)
    try {
      if (role === 'guest' && boothId) {
        await saveRightHalf(boothId, {
          posesB,
          cityB: draft.cityB,
          nameB: draft.nameB,
          filter: draft.filter,
          frame: draft.frame,
          showDate: draft.showDate,
          showCities: draft.showCities,
        })
        setScreen('result')
        notify('Your half is in. The full strip is ready.')
        return
      }
      if (role === 'guest' && localBooth) {
        const next: Booth = {
          ...localBooth,
          posesB: [],
          cityB: draft.cityB,
          nameB: draft.nameB,
          filter: draft.filter,
          frame: draft.frame,
          showDate: draft.showDate,
          showCities: draft.showCities,
          updatedAt: Date.now(),
        }
        if (draft.mode === 'coop') {
          const { booth: updated, link } = await buildCoopLink(next, { posesB })
          setLocalBooth(updated)
          setShareLink(link)
        } else {
          const updated: Booth = { ...next, posesB }
          setLocalBooth(updated)
          setShareLink(statelessLink(updated))
        }
        setScreen('result')
        notify('Your half is in. The full strip is ready to save.')
        return
      }
      if (draft.mode === 'coop') {
        // 100% client-side, stateless co-op link: 480px webp frames compressed
        // with lz-string into /?coop=... — no server, no database, no 404s.
        const now = Date.now()
        const booth: Booth = {
          id: 'live',
          mode: 'coop',
          layout: 'strip',
          theme: draft.theme,
          track: draft.track
            ? {
                ...draft.track,
                syncedLyrics: (draft.track.syncedLyrics ?? '').slice(0, 1200),
              }
            : null,
          filter: draft.filter,
          frame: draft.frame,
          cityA: draft.cityA,
          cityB: draft.cityB,
          nameA: draft.nameA,
          nameB: draft.nameB,
          showDate: draft.showDate,
          showCities: draft.showCities,
          showGrain: draft.showGrain,
          partnerMaskDataUrl: draft.partnerMaskDataUrl,
          surpriseReveal: draft.surpriseReveal,
          posesA: [],
          posesB: [],
          createdAt: now,
          updatedAt: now,
        }
        // Adaptive: 480px webp, quality stepped down until the URL is
        // WhatsApp-sized (or the quality floor is reached).
        const { booth: linkedBooth, link } = await buildCoopLink(booth, {
          posesA,
        })
        setBoothId(null)
        setLocalBooth(linkedBooth)
        setShareLink(link)
        const ok = await copyText(link)
        setCopied(ok)
        setScreen('sent')
        notify(
          ok
            ? 'Link Copied! Send it to your person.'
            : 'Your co-op link is ready. Copy it below.',
        )
        return
      }
      setScreen('result')
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : 'The booth jammed. Please try again.',
      )
    } finally {
      setSaving(false)
    }
  }

  const restart = () => {
    setPosesA([])
    setPosesB([])
    setBoothId(null)
    setLocalBooth(null)
    setShareLink('')
    setRole('host')
    setRetakeIndex(null)
    go('/')
    setScreen('landing')
  }

  const theme = draft.theme

  return (
    <div className={`app theme-${theme}`} data-theme={theme}>
      {screen === 'landing' && (
        <Landing
          draft={draft}
          onChange={onChange}
          onStart={startBooth}
          onLive={startLive}
        />
      )}

      {screen === 'live' && (
        <LiveRoom draft={draft} onClose={closeLive} notify={notify} />
      )}

      {screen === 'capture' && (
        <Capture
          draft={draft}
          role={role}
          leftPoses={draft.mode === 'coop' && role === 'guest' ? posesA : null}
          retakeIndex={retakeIndex}
          existing={
            retakeIndex !== null
              ? role === 'guest'
                ? posesB
                : posesA
              : role === 'guest'
                ? posesB.length === 4
                  ? posesB
                  : null
                : posesA.length === 4
                  ? posesA
                  : null
          }
          onChange={onChange}
          onFinished={captured}
          onCancel={leaveBooth}
          notify={notify}
        />
      )}

      {screen === 'studio' && (
        <Studio
          draft={draft}
          role={role}
          posesA={posesA}
          posesB={posesB}
          saving={saving}
          hostFilter={hostFilter}
          onChange={onChange}
          onRetake={(index) => {
            setRetakeIndex(index)
            setScreen('capture')
          }}
          onRetakeAll={() => {
            setRetakeIndex(null)
            if (role === 'guest') setPosesB([])
            else setPosesA([])
            setScreen('capture')
          }}
          onFinish={() => void finish()}
          onBack={() => setScreen('capture')}
        />
      )}

      {screen === 'result' && (
        <Result
          draft={draft}
          role={role}
          posesA={posesA}
          posesB={posesB}
          link={shareLink}
          copied={copied}
          onCopyLink={() => void copyLink()}
          onRestart={restart}
          notify={notify}
        />
      )}

      {screen === 'sent' && shareLink && (
        <Sent
          draft={draft}
          posesA={posesA}
          link={shareLink}
          copied={copied}
          onCopyLink={() => void copyLink()}
          onRestart={restart}
          notify={notify}
        />
      )}

      {screen === 'loading' && (
        <div className="screen center-screen">
          <span className="brand">SIDEB</span>
          <div className="loader" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <p className="micro-label">Warming up the booth…</p>
        </div>
      )}

      {screen === 'error' && (
        <div className="screen center-screen error-screen">
          <span className="brand">SIDEB</span>
          <h1 className="display">
            That link slipped
            <br />
            <em>out of the slot.</em>
          </h1>
          <p className="result-sub">{loadError}</p>
          <div className="hero-actions">
            <button type="button" className="cta" onClick={restart}>
              Open a new booth
            </button>
            <button
              type="button"
              className="quiet"
              onClick={() => window.location.reload()}
            >
              Try the link again
            </button>
          </div>
        </div>
      )}

      {toast && <Toast message={toast} />}
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
