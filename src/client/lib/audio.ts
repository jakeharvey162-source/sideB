import type { Track } from '../../shared/types'

/**
 * Plays real 30-second catalogue previews or a local MP3, and keeps a
 * synthesized shutter click for the booth itself.
 */
class MusicEngine {
  private audio: HTMLAudioElement | null = null
  private ctx: AudioContext | null = null
  private noise: AudioBuffer | null = null
  private track: Track | null = null
  private muted = false
  private previewTimer: number | null = null

  get current() {
    return this.track
  }
  get isPlaying() {
    return Boolean(this.audio && this.track && !this.audio.paused)
  }
  get isMuted() {
    return this.muted
  }

  private element(): HTMLAudioElement {
    if (!this.audio) {
      const audio = new Audio()
      audio.loop = true
      audio.preload = 'auto'
      audio.volume = 0.8
      audio.addEventListener('ended', () => {
        audio.currentTime = 0
        void audio.play().catch(() => undefined)
      })
      this.audio = audio
    }
    return this.audio
  }

  async play(track: Track) {
    this.clearPreview()
    this.track = track
    if (!track.previewUrl) {
      this.audio?.pause()
      return
    }
    const audio = this.element()
    if (audio.dataset.trackId !== track.id) {
      audio.dataset.trackId = track.id
      audio.src = track.previewUrl
    }
    audio.muted = this.muted
    try {
      await audio.play()
    } catch {
      // Autoplay is blocked until a gesture; the next tap will start it.
    }
  }

  /** Play five seconds, then stop. */
  async preview(track: Track, seconds = 5) {
    await this.play(track)
    this.clearPreview()
    this.previewTimer = window.setTimeout(() => this.pause(), seconds * 1000)
  }

  pause() {
    this.clearPreview()
    this.audio?.pause()
  }

  stop() {
    this.pause()
    if (this.audio) this.audio.currentTime = 0
    this.track = null
  }

  toggleMute() {
    this.muted = !this.muted
    if (this.audio) this.audio.muted = this.muted
    return this.muted
  }

  position() {
    return this.audio?.currentTime ?? 0
  }

  duration() {
    const measured = this.audio?.duration
    if (measured && Number.isFinite(measured) && measured > 1) return measured
    return this.track?.duration || 30
  }

  private clearPreview() {
    if (this.previewTimer !== null) window.clearTimeout(this.previewTimer)
    this.previewTimer = null
  }

  private ensureCtx() {
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext
      this.ctx = new Ctor()
      this.noise = this.makeNoise(this.ctx)
    }
    return this.ctx
  }

  private makeNoise(ctx: AudioContext) {
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let last = 0
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1
      last = last * 0.2 + white * 0.8
      data[i] = last
    }
    return buffer
  }

  /** A synthesized two-stage shutter click. */
  async shutter() {
    const ctx = this.ensureCtx()
    await ctx.resume()
    const t = ctx.currentTime
    if (this.noise) {
      for (const [offset, level] of [
        [0, 0.32],
        [0.045, 0.18],
      ] as const) {
        const src = ctx.createBufferSource()
        src.buffer = this.noise
        const band = ctx.createBiquadFilter()
        band.type = 'bandpass'
        band.frequency.value = 2400
        band.Q.value = 1.2
        const gain = ctx.createGain()
        gain.gain.setValueAtTime(level, t + offset)
        gain.gain.exponentialRampToValueAtTime(0.0001, t + offset + 0.07)
        src.connect(band)
        band.connect(gain)
        gain.connect(ctx.destination)
        src.start(t + offset)
        src.stop(t + offset + 0.09)
      }
    }
    const osc = ctx.createOscillator()
    osc.type = 'square'
    osc.frequency.setValueAtTime(1500, t)
    osc.frequency.exponentialRampToValueAtTime(320, t + 0.05)
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.06, t)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.06)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(t)
    osc.stop(t + 0.07)
  }
}

export const music = new MusicEngine()
