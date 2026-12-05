import type { Booth } from '../../shared/types'

const PALETTES = [
  {
    bg: ['#f7d5bf', '#e6a284'],
    sun: '#fbf2e2',
    skin: '#f5d6bd',
    shade: '#dda88a',
    hair: '#2a1d19',
    shirt: '#f7efe4',
    lip: '#ad5340',
    accent: '#c47051',
  },
  {
    bg: ['#d3ddc9', '#9db39a'],
    sun: '#edf2e4',
    skin: '#ecc7a8',
    shade: '#c99c7b',
    hair: '#201a16',
    shirt: '#efe6d8',
    lip: '#9e493c',
    accent: '#5e7356',
  },
  {
    bg: ['#ddd2ee', '#b5a4d8'],
    sun: '#f5eefb',
    skin: '#f7dac6',
    shade: '#ddb398',
    hair: '#38251f',
    shirt: '#faf4e9',
    lip: '#b4545e',
    accent: '#6b598f',
  },
  {
    bg: ['#cddfea', '#9dbbd3'],
    sun: '#eff7fc',
    skin: '#f0c9a8',
    shade: '#d09f7b',
    hair: '#241b18',
    shirt: '#f2ecdf',
    lip: '#a64f45',
    accent: '#506f86',
  },
  {
    bg: ['#f4d9e1', '#dfa8ba'],
    sun: '#fdf2f4',
    skin: '#f8daca',
    shade: '#ddac94',
    hair: '#2b1c1c',
    shirt: '#fbf5ee',
    lip: '#b94d5c',
    accent: '#98566f',
  },
]

function rounded(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  g.beginPath()
  g.roundRect(x, y, w, h, r)
}

/**
 * A hand-illustrated studio portrait, drawn locally. Used for demo mode so the
 * whole strip and co-op flow can be tried without a webcam.
 */
export function demoPortrait(seed: number, side: 'a' | 'b' = 'a'): string {
  const canvas = document.createElement('canvas')
  canvas.width = 540
  canvas.height = 720
  const g = canvas.getContext('2d')!
  g.scale(0.9, 0.9)
  const p = PALETTES[(seed * 2 + (side === 'b' ? 2 : 0)) % PALETTES.length]
  const tilt = ((seed % 3) - 1) * 0.05
  const zoom = 1 + ((seed + (side === 'b' ? 1 : 0)) % 2) * 0.06
  const style = (seed + (side === 'b' ? 2 : 0)) % 4

  const bg = g.createLinearGradient(0, 0, 0, 800)
  bg.addColorStop(0, p.bg[0])
  bg.addColorStop(1, p.bg[1])
  g.fillStyle = bg
  g.fillRect(0, 0, 600, 800)

  g.globalAlpha = 0.7
  g.fillStyle = p.sun
  g.beginPath()
  g.arc(300 + tilt * 300, 330, 208, 0, Math.PI * 2)
  g.fill()
  g.globalAlpha = 1

  g.globalAlpha = 0.16
  g.fillStyle = p.accent
  g.fillRect(0, 616, 600, 184)
  g.globalAlpha = 1

  g.fillStyle = 'rgba(35,22,19,0.14)'
  g.beginPath()
  g.ellipse(300, 704, 196, 30, 0, 0, Math.PI * 2)
  g.fill()

  g.save()
  g.translate(300, 410)
  g.rotate(tilt)
  g.scale(zoom, zoom)
  g.translate(-300, -410)

  // shoulders
  g.fillStyle = p.shirt
  g.beginPath()
  g.moveTo(52, 800)
  g.bezierCurveTo(78, 632, 196, 566, 300, 566)
  g.bezierCurveTo(404, 566, 522, 632, 548, 800)
  g.closePath()
  g.fill()

  // collar + sleeve blocks
  g.fillStyle = 'rgba(30,20,18,0.07)'
  g.beginPath()
  g.moveTo(232, 574)
  g.lineTo(300, 660)
  g.lineTo(368, 574)
  g.closePath()
  g.fill()

  // neck
  g.fillStyle = p.shade
  rounded(g, 262, 468, 76, 112, 26)
  g.fill()

  // ears
  g.fillStyle = p.skin
  g.beginPath()
  g.ellipse(184, 366, 20, 32, 0, 0, Math.PI * 2)
  g.ellipse(416, 366, 20, 32, 0, 0, Math.PI * 2)
  g.fill()

  // head
  g.beginPath()
  g.ellipse(300, 358, 118, 146, 0, 0, Math.PI * 2)
  g.fill()

  // hair
  g.fillStyle = p.hair
  if (style === 0) {
    g.beginPath()
    g.ellipse(300, 306, 128, 138, 0, Math.PI, Math.PI * 2)
    g.fill()
    g.beginPath()
    g.ellipse(188, 352, 26, 108, 0, 0, Math.PI * 2)
    g.ellipse(412, 352, 26, 108, 0, 0, Math.PI * 2)
    g.fill()
  } else if (style === 1) {
    g.beginPath()
    g.ellipse(300, 300, 126, 122, 0, Math.PI, Math.PI * 2)
    g.fill()
    g.beginPath()
    g.arc(300, 186, 46, 0, Math.PI * 2)
    g.fill()
    g.beginPath()
    g.ellipse(300, 238, 130, 36, 0, 0, Math.PI * 2)
    g.fill()
  } else if (style === 2) {
    g.beginPath()
    g.ellipse(300, 318, 132, 150, 0, Math.PI, Math.PI * 2)
    g.fill()
    g.beginPath()
    g.moveTo(170, 316)
    g.quadraticCurveTo(196, 470, 168, 540)
    g.lineTo(216, 540)
    g.quadraticCurveTo(236, 430, 224, 320)
    g.fill()
    g.beginPath()
    g.moveTo(430, 316)
    g.quadraticCurveTo(404, 470, 432, 540)
    g.lineTo(384, 540)
    g.quadraticCurveTo(364, 430, 376, 320)
    g.fill()
  } else {
    g.beginPath()
    g.ellipse(300, 316, 130, 130, 0, Math.PI, Math.PI * 2)
    g.fill()
    g.beginPath()
    g.ellipse(300, 338, 142, 92, 0, Math.PI * 1.05, Math.PI * 1.95)
    g.fill()
  }

  // brows
  g.strokeStyle = p.hair
  g.lineWidth = 7
  g.lineCap = 'round'
  g.beginPath()
  g.moveTo(248, 330)
  g.quadraticCurveTo(264, 320, 280, 330)
  g.moveTo(320, 330)
  g.quadraticCurveTo(336, 320, 352, 330)
  g.stroke()

  // eyes
  g.fillStyle = '#241a18'
  g.beginPath()
  g.ellipse(264, 356, 11, 8, 0, 0, Math.PI * 2)
  g.ellipse(336, 356, 11, 8, 0, 0, Math.PI * 2)
  g.fill()

  // nose
  g.strokeStyle = p.shade
  g.lineWidth = 5
  g.beginPath()
  g.moveTo(300, 366)
  g.quadraticCurveTo(294, 398, 306, 404)
  g.stroke()

  // lips
  g.fillStyle = p.lip
  g.beginPath()
  g.ellipse(300, 436, 26, 12, 0, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = 'rgba(80,25,30,0.25)'
  g.beginPath()
  g.ellipse(300, 461, 34, 9, 0, 0, Math.PI * 2)
  g.fill()

  // blush
  g.fillStyle = 'rgba(214,110,96,0.22)'
  g.beginPath()
  g.ellipse(232, 404, 26, 14, 0, 0, Math.PI * 2)
  g.ellipse(368, 404, 26, 14, 0, 0, Math.PI * 2)
  g.fill()

  // accessories
  if (seed % 3 === 1) {
    g.strokeStyle = 'rgba(40,30,28,0.75)'
    g.lineWidth = 4
    g.beginPath()
    g.roundRect(234, 334, 58, 40, 12)
    g.roundRect(308, 334, 58, 40, 12)
    g.moveTo(292, 352)
    g.lineTo(308, 352)
    g.stroke()
  }
  if (seed % 2 === 0) {
    g.strokeStyle = '#e2c07a'
    g.lineWidth = 5
    g.beginPath()
    g.arc(184, 404, 22, 0, Math.PI * 2)
    g.arc(416, 404, 22, 0, Math.PI * 2)
    g.stroke()
  }

  g.restore()

  // film grain
  g.globalAlpha = 0.05
  for (let i = 0; i < 1600; i++) {
    g.fillStyle = i % 2 ? '#ffffff' : '#000000'
    g.fillRect(Math.random() * 600, Math.random() * 800, 2, 2)
  }
  g.globalAlpha = 1

  // warm vignette
  const vignette = g.createRadialGradient(300, 380, 200, 300, 380, 560)
  vignette.addColorStop(0, 'rgba(0,0,0,0)')
  vignette.addColorStop(1, 'rgba(40,18,12,0.22)')
  g.fillStyle = vignette
  g.fillRect(0, 0, 600, 800)

  return canvas.toDataURL('image/jpeg', 0.78)
}

export function demoPoses(seed = 0, side: 'a' | 'b' = 'a'): string[] {
  return [0, 1, 2, 3].map((i) => demoPortrait(seed + i, side))
}

export function poseForSettings(
  settings: Pick<Booth, 'mode'>,
  side: 'a' | 'b',
): string[] {
  return demoPoses(settings.mode === 'coop' && side === 'b' ? 7 : 3, side)
}
