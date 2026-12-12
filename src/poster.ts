import { tr } from './lang.ts'
/** Paint a local PNG from the visible chart. No DOM serialization, remote images or uploads. */
export async function exportPoster(el: HTMLElement, title: string, status: string): Promise<void> {
  await document.fonts.ready
  const bounds = el.getBoundingClientRect()
  const orbs = Array.from(el.querySelectorAll<HTMLElement>('.orb-frame'))
  if (!bounds.width || !bounds.height || !orbs.length)
    throw Error(tr('当前没有可导出的气泡', 'There are no visible bubbles to export.'))
  const width = Math.max(360, bounds.width)
  const height = bounds.height + 144
  const scale = Math.min(3, 3000 / width, 3200 / height)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  const c = canvas.getContext('2d')
  if (!c) throw Error(tr('无法创建海报', 'Unable to create a poster.'))
  c.scale(scale, scale)
  c.fillStyle = '#080b10'
  c.fillRect(0, 0, width, height)
  c.textBaseline = 'middle'
  c.fillStyle = '#f1f7fc'
  c.font = '700 21px Figtree, sans-serif'
  c.fillText('Asset Bubble', 20, 33)
  c.fillStyle = '#a9bcca'
  c.font = '500 15px Figtree, sans-serif'
  c.fillText(title, 20, 62, width - 40)
  c.fillText(status, 20, height - 26, width - 40)
  c.fillStyle = '#28323c'
  c.fillRect(20, 84, width - 40, 1)
  c.translate((width - bounds.width) * 0.5, 94)
  c.textAlign = 'center'
  for (const label of el.querySelectorAll<HTMLElement>('.cluster-name')) {
    const r = label.getBoundingClientRect()
    c.fillStyle = '#adbac9'
    c.font = '500 12px Figtree, sans-serif'
    c.fillText(
      label.innerText,
      r.left - bounds.left + r.width / 2,
      r.top - bounds.top + r.height / 2,
      r.width,
    )
  }
  for (const orb of orbs) {
    const rect = orb.getBoundingClientRect()
    const cx = rect.left + rect.width / 2,
      cy = rect.top + rect.height / 2,
      r = rect.width / 2
    if (r < 1) continue
    const styles = getComputedStyle(orb)
    const soft = styles.getPropertyValue('--soft').trim().split(/\s+/).map(Number)
    const rgb = styles.getPropertyValue('--rgb').trim().split(/\s+/).map(Number)
    const power = Number(styles.getPropertyValue('--intensity'))
    const tint = rgb.map((n, i) => Math.round(n * power + soft[i] * (1 - power)))
    const tone = (a: number) => 'rgba(' + tint.join(',') + ',' + a + ')'
    c.save()
    c.translate(cx - bounds.left, cy - bounds.top)
    c.beginPath()
    const sides = Number(orb.dataset.sides)
    if (!sides) c.arc(0, 0, r, 0, Math.PI * 2)
    else {
      const rotation = (parseFloat(styles.getPropertyValue('--angle')) * Math.PI) / 180
      for (let i = 0; i < sides; i++) {
        const t = rotation + (sides === 4 ? Math.PI / 4 : 0) + (i * 2 * Math.PI) / sides
        c.lineTo(r * Math.sin(t), -r * Math.cos(t))
      }
      c.closePath()
    }
    c.fillStyle = '#0b111b'
    c.fill()
    const g = c.createRadialGradient(-r * 0.32, -r * 0.36, 0, 0, 0, r)
    g.addColorStop(0, tone(0.5))
    g.addColorStop(0.62, tone(0.19))
    g.addColorStop(0.91, tone(0.47 + power * 0.28))
    g.addColorStop(1, tone(0.8))
    c.fillStyle = g
    c.fill()
    c.strokeStyle = 'rgba(240,253,255,.47)'
    c.lineWidth = Math.max(1, r * 0.022)
    c.stroke()
    for (const label of orb.querySelectorAll<HTMLElement>('.orb-text > *')) {
      const box = label.getBoundingClientRect()
      const x = box.left + box.width / 2 - cx,
        y = box.top + box.height / 2 - cy
      if (label instanceof HTMLImageElement) {
        if (label.complete && label.naturalWidth && new URL(label.src).origin === location.origin)
          c.drawImage(label, x - box.width / 2, y - box.height / 2, box.width, box.height)
      } else {
        const s = getComputedStyle(label)
        c.fillStyle = s.color
        c.font = s.fontWeight + ' ' + s.fontSize + ' ' + s.fontFamily
        c.fillText(label.innerText, x, y, Math.min(rect.width * 0.93, box.width + 2))
      }
    }
    const dot = orb.querySelector<HTMLElement>('.orb-dot')
    if (dot) {
      const box = dot.getBoundingClientRect()
      c.beginPath()
      c.arc(box.left + box.width / 2 - cx, box.top + box.height / 2 - cy, box.width / 2, 0, Math.PI * 2)
      c.fillStyle = getComputedStyle(dot).backgroundColor
      c.fill()
      c.strokeStyle = '#0b111b'
      c.lineWidth = 1
      c.stroke()
    }
    const star = orb.querySelector<HTMLElement>('.orb-star.saved')
    if (star) {
      const box = star.getBoundingClientRect()
      c.fillStyle = '#ffd35e'
      c.beginPath()
      for (let i = 0; i < 10; i++) {
        const angle = (i * Math.PI) / 5 - Math.PI / 2
        const radius = Math.min(box.width, box.height, 21, r * 0.26) * (i % 2 ? 0.24 : 0.49)
        c.lineTo(
          box.left + box.width / 2 - cx + Math.cos(angle) * radius,
          box.top + box.height / 2 - cy + Math.sin(angle) * radius,
        )
      }
      c.closePath()
      c.fill()
    }
    c.restore()
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve))
  if (!blob) throw Error(tr('生成图片失败', 'Image export failed.'))
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = 'Asset-Bubble-' + new Date().toISOString().slice(0, 10) + '.png'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 4000)
}
