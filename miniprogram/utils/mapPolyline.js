/**
 * 微信 <map> 组件 polyline：points 须为 { latitude, longitude } 数字；
 * 画折线至少需要 2 个有效点（见官方组件文档）。
 */

function normalizeMapPoints(raw) {
  if (!raw || !Array.isArray(raw)) return []
  const out = []
  for (let i = 0; i < raw.length; i++) {
    const p = raw[i]
    if (!p) continue
    const lat = Number(p.latitude)
    const lng = Number(p.longitude)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) continue
    out.push({ latitude: lat, longitude: lng })
  }
  return out
}

/**
 * @param {Array} points 云函数返回的折线
 * @param {{latitude,longitude}} [fallbackStart] 如当前定位或起点 POI
 * @param {{latitude,longitude}} [fallbackEnd] 终点 POI
 */
function ensurePolylineForMap(points, fallbackStart, fallbackEnd) {
  let list = normalizeMapPoints(points)
  if (list.length >= 2) return list

  const a = fallbackStart && Number.isFinite(Number(fallbackStart.latitude)) && Number.isFinite(Number(fallbackStart.longitude))
    ? { latitude: Number(fallbackStart.latitude), longitude: Number(fallbackStart.longitude) }
    : null
  const b = fallbackEnd && Number.isFinite(Number(fallbackEnd.latitude)) && Number.isFinite(Number(fallbackEnd.longitude))
    ? { latitude: Number(fallbackEnd.latitude), longitude: Number(fallbackEnd.longitude) }
    : null

  if (a && b) return [a, b]
  if (list.length === 1 && b) return [list[0], b]
  if (list.length === 1 && a) return [a, list[0]]
  if (list.length === 1) {
    const p = list[0]
    return [p, { latitude: p.latitude + 0.00002, longitude: p.longitude + 0.00002 }]
  }
  return []
}

module.exports = {
  normalizeMapPoints,
  ensurePolylineForMap
}
