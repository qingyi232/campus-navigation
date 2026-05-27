const fs = require('fs')
const zlib = require('zlib')
const path = require('path')

function crc32(buf) {
  let crc = 0xFFFFFFFF
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i]
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xEDB88320 : 0)
    }
  }
  return (crc ^ 0xFFFFFFFF) >>> 0
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length, 0)
  const tb = Buffer.from(type)
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(Buffer.concat([tb, data])), 0)
  return Buffer.concat([len, tb, data, crcBuf])
}

function createPNG(w, h, drawFn) {
  const pixels = Buffer.alloc(w * h * 4, 0)

  function setPixel(x, y, r, g, b, a) {
    x = Math.round(x); y = Math.round(y)
    if (x < 0 || x >= w || y < 0 || y >= h) return
    const off = (y * w + x) * 4
    const oldA = pixels[off + 3] / 255
    const newA = a / 255
    const outA = newA + oldA * (1 - newA)
    if (outA === 0) return
    pixels[off] = Math.round((r * newA + pixels[off] * oldA * (1 - newA)) / outA)
    pixels[off + 1] = Math.round((g * newA + pixels[off + 1] * oldA * (1 - newA)) / outA)
    pixels[off + 2] = Math.round((b * newA + pixels[off + 2] * oldA * (1 - newA)) / outA)
    pixels[off + 3] = Math.round(outA * 255)
  }

  function drawLine(x0, y0, x1, y1, r, g, b, thickness) {
    const dist = Math.sqrt((x1 - x0) ** 2 + (y1 - y0) ** 2)
    const steps = Math.max(Math.ceil(dist * 2), 1)
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const cx = x0 + (x1 - x0) * t
      const cy = y0 + (y1 - y0) * t
      const rad = thickness / 2
      for (let dy = -rad - 1; dy <= rad + 1; dy++) {
        for (let dx = -rad - 1; dx <= rad + 1; dx++) {
          const d = Math.sqrt(dx * dx + dy * dy)
          if (d <= rad) {
            const a = d > rad - 0.5 ? Math.max(0, (rad - d) * 2) : 1
            setPixel(cx + dx, cy + dy, r, g, b, Math.round(a * 255))
          }
        }
      }
    }
  }

  function drawCircle(cx, cy, radius, r, g, b, thickness) {
    const steps = Math.ceil(radius * 8)
    for (let i = 0; i < steps; i++) {
      const a1 = (i / steps) * Math.PI * 2
      const a2 = ((i + 1) / steps) * Math.PI * 2
      drawLine(
        cx + Math.cos(a1) * radius, cy + Math.sin(a1) * radius,
        cx + Math.cos(a2) * radius, cy + Math.sin(a2) * radius,
        r, g, b, thickness
      )
    }
  }

  function fillCircle(cx, cy, radius, r, g, b) {
    for (let y = -radius - 1; y <= radius + 1; y++) {
      for (let x = -radius - 1; x <= radius + 1; x++) {
        const d = Math.sqrt(x * x + y * y)
        if (d <= radius) {
          const a = d > radius - 0.7 ? Math.max(0, (radius - d) / 0.7) : 1
          setPixel(cx + x, cy + y, r, g, b, Math.round(a * 255))
        }
      }
    }
  }

  drawFn({ setPixel, drawLine, drawCircle, fillCircle, w, h })

  const rawData = Buffer.alloc(h * (1 + w * 4))
  for (let y = 0; y < h; y++) {
    rawData[y * (1 + w * 4)] = 0
    pixels.copy(rawData, y * (1 + w * 4) + 1, y * w * 4, (y + 1) * w * 4)
  }

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8; ihdr[9] = 6

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(rawData)),
    pngChunk('IEND', Buffer.alloc(0))
  ])
}

const S = 40, C = '#333333', R = 51, G = 51, B = 51, TH = 3

const icons = {
  'icon-search.png': (ctx) => {
    ctx.drawCircle(16, 16, 9, R, G, B, TH)
    ctx.drawLine(23, 23, 32, 32, R, G, B, TH)
  },
  'icon-filter.png': (ctx) => {
    ctx.drawLine(5, 8, 35, 8, R, G, B, TH)
    ctx.drawLine(14, 8, 14, 20, R, G, B, TH)
    ctx.drawLine(26, 8, 26, 20, R, G, B, TH)
    ctx.drawLine(14, 20, 20, 32, R, G, B, TH)
    ctx.drawLine(26, 20, 20, 32, R, G, B, TH)
  },
  'icon-home.png': (ctx) => {
    ctx.drawLine(20, 6, 6, 18, R, G, B, TH)
    ctx.drawLine(20, 6, 34, 18, R, G, B, TH)
    ctx.drawLine(8, 17, 8, 34, R, G, B, TH)
    ctx.drawLine(32, 17, 32, 34, R, G, B, TH)
    ctx.drawLine(8, 34, 32, 34, R, G, B, TH)
    ctx.drawLine(16, 34, 16, 24, R, G, B, TH)
    ctx.drawLine(24, 34, 24, 24, R, G, B, TH)
    ctx.drawLine(16, 24, 24, 24, R, G, B, TH)
  },
  'icon-location.png': (ctx) => {
    ctx.drawCircle(20, 20, 14, R, G, B, TH)
    ctx.fillCircle(20, 20, 4, R, G, B)
    ctx.drawLine(20, 3, 20, 8, R, G, B, TH)
    ctx.drawLine(20, 32, 20, 37, R, G, B, TH)
    ctx.drawLine(3, 20, 8, 20, R, G, B, TH)
    ctx.drawLine(32, 20, 37, 20, R, G, B, TH)
  },
  'icon-3d.png': (ctx) => {
    ctx.drawLine(6, 12, 20, 6, R, G, B, TH)
    ctx.drawLine(20, 6, 34, 12, R, G, B, TH)
    ctx.drawLine(34, 12, 34, 28, R, G, B, TH)
    ctx.drawLine(34, 28, 20, 34, R, G, B, TH)
    ctx.drawLine(20, 34, 6, 28, R, G, B, TH)
    ctx.drawLine(6, 28, 6, 12, R, G, B, TH)
    ctx.drawLine(6, 12, 34, 28, R, G, B, 1.5)
    ctx.drawLine(34, 12, 6, 28, R, G, B, 1.5)
  },
  'icon-satellite.png': (ctx) => {
    ctx.drawCircle(20, 20, 6, R, G, B, TH)
    ctx.drawCircle(20, 20, 13, R, G, B, 2)
    ctx.drawLine(20, 2, 20, 5, R, G, B, TH)
    ctx.drawLine(20, 35, 20, 38, R, G, B, TH)
    ctx.drawLine(2, 20, 5, 20, R, G, B, TH)
    ctx.drawLine(35, 20, 38, 20, R, G, B, TH)
    ctx.drawLine(8, 8, 11, 11, R, G, B, 2)
    ctx.drawLine(29, 29, 32, 32, R, G, B, 2)
    ctx.drawLine(29, 8, 32, 11, R, G, B, 2)
    ctx.drawLine(8, 29, 11, 32, R, G, B, 2)
  }
}

const outDir = path.join(__dirname, '..', 'images')

for (const [name, drawFn] of Object.entries(icons)) {
  const png = createPNG(S, S, drawFn)
  fs.writeFileSync(path.join(outDir, name), png)
  console.log(`Created ${name} (${png.length} bytes)`)
}

console.log('Done!')
