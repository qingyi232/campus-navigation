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

function createMarkerPNG(w, h, r, g, b) {
  const cx = w / 2, pinTop = w / 2, pinRadius = w / 2 - 2
  const dotRadius = 3
  const pointY = h - 1

  const pixels = Buffer.alloc(w * h * 4, 0)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const off = (y * w + x) * 4
      const dx = x - cx, dy = y - pinTop
      const distCenter = Math.sqrt(dx * dx + dy * dy)

      let alpha = 0
      if (distCenter <= pinRadius) {
        const edge = pinRadius - distCenter
        alpha = Math.min(edge * 2, 1)
        const dotDist = Math.sqrt(dx * dx + dy * dy)
        if (dotDist <= dotRadius) {
          pixels[off] = 255; pixels[off + 1] = 255; pixels[off + 2] = 255
        } else if (distCenter > pinRadius - 2) {
          pixels[off] = 255; pixels[off + 1] = 255; pixels[off + 2] = 255
        } else {
          pixels[off] = r; pixels[off + 1] = g; pixels[off + 2] = b
        }
        pixels[off + 3] = Math.round(alpha * 255)
      } else if (y > pinTop) {
        const triW = pinRadius * (1 - (y - pinTop) / (pointY - pinTop))
        if (Math.abs(dx) <= triW && y <= pointY) {
          const edgeX = triW - Math.abs(dx)
          alpha = Math.min(edgeX * 2, 1)
          if (edgeX < 2) {
            pixels[off] = 255; pixels[off + 1] = 255; pixels[off + 2] = 255
          } else {
            pixels[off] = r; pixels[off + 1] = g; pixels[off + 2] = b
          }
          pixels[off + 3] = Math.round(alpha * 255)
        }
      }
    }
  }

  const rawData = Buffer.alloc(h * (1 + w * 4))
  for (let y = 0; y < h; y++) {
    rawData[y * (1 + w * 4)] = 0
    pixels.copy(rawData, y * (1 + w * 4) + 1, y * w * 4, (y + 1) * w * 4)
  }

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8; ihdr[9] = 6

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(rawData)),
    pngChunk('IEND', Buffer.alloc(0))
  ])
}

const markers = {
  'marker-red.png': [234, 67, 53],
  'marker-blue.png': [37, 99, 235],
  'marker-green.png': [22, 163, 106],
  'marker-orange.png': [234, 88, 12],
  'marker-purple.png': [124, 58, 237]
}

const outDir = path.join(__dirname, '..', 'images')

for (const [name, [r, g, b]] of Object.entries(markers)) {
  const png = createMarkerPNG(28, 40, r, g, b)
  fs.writeFileSync(path.join(outDir, name), png)
  console.log(`Created ${name} (${png.length} bytes)`)
}

console.log('Done!')
