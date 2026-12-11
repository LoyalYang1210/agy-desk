import fs from 'fs'
import path from 'path'
import zlib from 'zlib'

const resourcesDir = path.resolve('resources')
fs.mkdirSync(resourcesDir, { recursive: true })

function crc32(buf) {
  let crc = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i]
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
    }
  }
  return (crc ^ 0xffffffff) >>> 0
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii')
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length, 0)
  const crcInput = Buffer.concat([typeBuf, data])
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(crcInput), 0)
  return Buffer.concat([len, typeBuf, data, crcBuf])
}

function encodePNG(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  const stride = width * 4
  const raw = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1)
    raw[rowStart] = 0 // filter none
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride)
  }

  const compressed = zlib.deflateSync(raw, { level: 9 })
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0))
  ])
}

function clamp(v, min = 0, max = 255) {
  return Math.max(min, Math.min(max, Math.round(v)))
}

function blendPixel(rgba, idx, r, g, b, a) {
  const alpha = Math.max(0, Math.min(1, a))
  if (alpha <= 0) return
  const dstA = rgba[idx + 3] / 255
  const outA = alpha + dstA * (1 - alpha)
  if (outA <= 0) return
  rgba[idx] = clamp((r * alpha + rgba[idx] * dstA * (1 - alpha)) / outA)
  rgba[idx + 1] = clamp((g * alpha + rgba[idx + 1] * dstA * (1 - alpha)) / outA)
  rgba[idx + 2] = clamp((b * alpha + rgba[idx + 2] * dstA * (1 - alpha)) / outA)
  rgba[idx + 3] = clamp(outA * 255)
}

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4)
  const cx = (size - 1) / 2
  const cy = (size - 1) / 2
  const radius = size * 0.45
  const cornerR = size * 0.24
  const halfBox = size * 0.44

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4
      const dx = x - cx
      const dy = y - cy

      // Signed distance to rounded rectangle background
      const qx = Math.abs(dx) - (halfBox - cornerR)
      const qy = Math.abs(dy) - (halfBox - cornerR)
      const sdBox =
        Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - cornerR

      if (sdBox < 1.2) {
        const edgeAlpha = Math.max(0, Math.min(1, 0.8 - sdBox))
        const t = (x + y) / (2 * size)
        // Rich obsidian gradient
        const bgR = 16 + t * 14
        const bgG = 19 + t * 16
        const bgB = 28 + t * 22
        blendPixel(rgba, idx, bgR, bgG, bgB, edgeAlpha)

        // Subtle rim highlight
        if (Math.abs(sdBox) < size * 0.032) {
          const rimA = Math.max(0, 1 - Math.abs(sdBox) / (size * 0.032)) * 0.35
          blendPixel(rgba, idx, 96, 165, 250, rimA * edgeAlpha)
        }
      }

      // Outer gauge arc (emerald -> cyan -> blue)
      const dist = Math.hypot(dx, dy)
      const ringR = radius * 0.64
      const ringThick = Math.max(1.5, size * 0.095)
      const ringDist = Math.abs(dist - ringR) - ringThick / 2
      if (ringDist < 1.0) {
        const angle = Math.atan2(dy, dx) // -PI..PI
        // Small gap at bottom-right to look like a modern quota gauge
        const inGap = angle > 0.55 && angle < 1.15
        const ringAlpha = Math.max(0, Math.min(1, 0.7 - ringDist))
        if (!inGap) {
          const grad = (angle + Math.PI) / (2 * Math.PI)
          const r = 34 + grad * 40
          const g = 211 - grad * 35
          const b = 153 + grad * 95
          blendPixel(rgba, idx, r, g, b, ringAlpha)
        } else {
          blendPixel(rgba, idx, 55, 65, 85, ringAlpha * 0.55)
        }
      }

      // Center 4-point Antigravity sparkle star
      const starScale = radius * 0.34
      const sx = Math.abs(dx) / starScale
      const sy = Math.abs(dy) / starScale
      const starField = Math.pow(sx, 0.55) + Math.pow(sy, 0.55)
      if (starField < 1.08) {
        const sa = Math.max(0, Math.min(1, (1.05 - starField) * 4.5))
        blendPixel(rgba, idx, 240, 249, 255, sa)
      }
    }
  }

  return encodePNG(size, size, rgba)
}

function createICO(pngBuffersWithSizes) {
  const count = pngBuffersWithSizes.length
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0) // reserved
  header.writeUInt16LE(1, 2) // type = icon
  header.writeUInt16LE(count, 4)

  const dirEntries = []
  let offset = 6 + count * 16
  for (const { size, data } of pngBuffersWithSizes) {
    const entry = Buffer.alloc(16)
    entry[0] = size >= 256 ? 0 : size
    entry[1] = size >= 256 ? 0 : size
    entry[2] = 0
    entry[3] = 0
    entry.writeUInt16LE(1, 4) // planes
    entry.writeUInt16LE(32, 6) // bit count
    entry.writeUInt32LE(data.length, 8)
    entry.writeUInt32LE(offset, 12)
    dirEntries.push(entry)
    offset += data.length
  }

  return Buffer.concat([header, ...dirEntries, ...pngBuffersWithSizes.map((x) => x.data)])
}

const png16 = renderIcon(16)
const png32 = renderIcon(32)
const png48 = renderIcon(48)
const png256 = renderIcon(256)

fs.writeFileSync(path.join(resourcesDir, 'icon.png'), png256)
fs.writeFileSync(path.join(resourcesDir, 'tray-icon.png'), png32)
fs.writeFileSync(
  path.join(resourcesDir, 'icon.ico'),
  createICO([
    { size: 16, data: png16 },
    { size: 32, data: png32 },
    { size: 48, data: png48 },
    { size: 256, data: png256 }
  ])
)

console.log('Generated resources/icon.png, resources/tray-icon.png, resources/icon.ico')
