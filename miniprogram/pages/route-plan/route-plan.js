const app = getApp()
const { ensurePolylineForMap } = require('../../utils/mapPolyline')

const DEFAULT_CENTER = { latitude: 25.3115, longitude: 110.4159 }

Page({
  data: {
    latitude: DEFAULT_CENTER.latitude,
    longitude: DEFAULT_CENTER.longitude,
    scale: 15,
    markers: [],
    polyline: [],
    travelMode: 'walking',
    startPoint: null,
    endPoint: null,
    waypoints: [],
    allSpots: [],
    filteredSpots: [],
    showSpotPicker: false,
    pickerTarget: '',
    pickerIndex: -1,
    pickerKeyword: '',
    showResult: false,
    totalDistance: '',
    totalDuration: '',
    routeSteps: []
  },

  onLoad(options) {
    this.loadSpots()
    if (options.endId) {
      this._pendingEndId = options.endId
    }
  },

  loadSpots() {
    const db = wx.cloud.database()
    db.collection('spots').limit(100).get()
      .then(res => {
        this.setData({
          allSpots: res.data,
          filteredSpots: res.data
        })
        this.updateMarkers()
        if (this._pendingEndId) {
          const spot = res.data.find(s => s._id === this._pendingEndId)
          if (spot) {
            this._pendingEndId = null
            this.setData({ endPoint: spot })
            this.updateMarkers()
          }
        }
      })
      .catch(err => console.error('加载景点失败', err))
  },

  // ===== 模式切换 =====
  switchMode(e) {
    const mode = e.currentTarget.dataset.mode
    this.setData({ travelMode: mode })
    if (this.data.showResult) {
      this.startPlanning()
    }
  },

  // ===== 地点选择 =====
  selectStart() {
    this.setData({
      showSpotPicker: true,
      pickerTarget: 'start',
      pickerIndex: -1,
      pickerKeyword: '',
      filteredSpots: this.data.allSpots
    })
  },

  selectEnd() {
    this.setData({
      showSpotPicker: true,
      pickerTarget: 'end',
      pickerIndex: -1,
      pickerKeyword: '',
      filteredSpots: this.data.allSpots
    })
  },

  selectWaypoint(e) {
    const index = e.currentTarget.dataset.index
    this.setData({
      showSpotPicker: true,
      pickerTarget: 'waypoint',
      pickerIndex: index,
      pickerKeyword: '',
      filteredSpots: this.data.allSpots
    })
  },

  addWaypoint() {
    this.setData({
      showSpotPicker: true,
      pickerTarget: 'waypoint',
      pickerIndex: -1,
      pickerKeyword: '',
      filteredSpots: this.data.allSpots
    })
  },

  removeWaypoint(e) {
    const index = e.currentTarget.dataset.index
    const waypoints = this.data.waypoints.slice()
    waypoints.splice(index, 1)
    this.setData({ waypoints })
    this.updateMarkers()
  },

  clearStart() {
    this.setData({ startPoint: null })
    this.updateMarkers()
  },

  clearEnd() {
    this.setData({ endPoint: null, showResult: false, polyline: [], routeSteps: [] })
    this.updateMarkers()
  },

  closeSpotPicker() {
    this.setData({ showSpotPicker: false })
  },

  onPickerSearch(e) {
    const keyword = e.detail.value.trim().toLowerCase()
    this.setData({ pickerKeyword: keyword })
    if (!keyword) {
      this.setData({ filteredSpots: this.data.allSpots })
      return
    }
    // 模糊搜索：支持部分匹配、多字段、乱序字符
    const scored = []
    for (const s of this.data.allSpots) {
      let score = 0
      const name = (s.name || '').toLowerCase()
      const addr = (s.address || '').toLowerCase()
      const cat = (s.category || '').toLowerCase()
      const desc = (s.description || '').toLowerCase()

      if (name.includes(keyword)) score += 100
      else if ([...keyword].every(c => name.includes(c))) score += 60
      if (cat.includes(keyword)) score += 50
      if (addr.includes(keyword)) score += 30
      if (desc.includes(keyword)) score += 20
      for (const c of keyword) { if (name.includes(c)) score += 5 }

      if (score > 0) scored.push({ spot: s, score })
    }
    scored.sort((a, b) => b.score - a.score)
    this.setData({ filteredSpots: scored.map(x => x.spot) })
  },

  pickCurrentLocation() {
    wx.showLoading({ title: '定位中...' })
    wx.getLocation({
      type: 'gcj02',
      success: (res) => {
        wx.hideLoading()
        const point = {
          name: '我的位置',
          latitude: res.latitude,
          longitude: res.longitude,
          _isMyLocation: true
        }
        this.applyPickedPoint(point)
      },
      fail: () => {
        wx.hideLoading()
        wx.showToast({ title: '定位失败', icon: 'none' })
      }
    })
  },

  pickSpot(e) {
    const index = e.currentTarget.dataset.index
    const spot = this.data.filteredSpots[index]
    if (spot) this.applyPickedPoint(spot)
  },

  applyPickedPoint(point) {
    const { pickerTarget, pickerIndex } = this.data

    if (pickerTarget === 'start') {
      this.setData({ startPoint: point, showSpotPicker: false })
    } else if (pickerTarget === 'end') {
      this.setData({ endPoint: point, showSpotPicker: false })
    } else if (pickerTarget === 'waypoint') {
      const waypoints = this.data.waypoints.slice()
      if (pickerIndex >= 0) {
        waypoints[pickerIndex] = point
      } else {
        waypoints.push(point)
      }
      this.setData({ waypoints, showSpotPicker: false })
    }
    this.updateMarkers()
  },

  // ===== 地图标记 =====
  updateMarkers() {
    const markers = []
    let id = 0

    const { startPoint, endPoint, waypoints } = this.data

    if (startPoint) {
      markers.push({
        id: id++,
        latitude: startPoint.latitude,
        longitude: startPoint.longitude,
        iconPath: '/images/marker-green.png',
        width: 32,
        height: 42,
        label: {
          content: '起',
          color: '#fff',
          fontSize: 12,
          bgColor: '#22c55e',
          borderRadius: 10,
          padding: 6,
          textAlign: 'center',
          anchorX: 0,
          anchorY: -10,
          display: 'ALWAYS'
        }
      })
    }

    waypoints.forEach((wp, i) => {
      markers.push({
        id: id++,
        latitude: wp.latitude,
        longitude: wp.longitude,
        iconPath: '/images/marker-orange.png',
        width: 28,
        height: 38,
        label: {
          content: wp.name,
          color: '#fff',
          fontSize: 11,
          bgColor: '#f59e0b',
          borderRadius: 8,
          padding: 5,
          textAlign: 'center',
          anchorX: 0,
          anchorY: -8,
          display: 'ALWAYS'
        }
      })
    })

    if (endPoint) {
      markers.push({
        id: id++,
        latitude: endPoint.latitude,
        longitude: endPoint.longitude,
        iconPath: '/images/marker-red.png',
        width: 32,
        height: 42,
        label: {
          content: '终',
          color: '#fff',
          fontSize: 12,
          bgColor: '#ef4444',
          borderRadius: 10,
          padding: 6,
          textAlign: 'center',
          anchorX: 0,
          anchorY: -10,
          display: 'ALWAYS'
        }
      })
    }

    this.setData({ markers })
  },

  // ===== 路径规划（Dijkstra 自建路网算法）=====
  startPlanning() {
    const { startPoint, endPoint, waypoints, travelMode } = this.data

    if (!endPoint) {
      wx.showToast({ title: '请选择终点', icon: 'none' })
      return
    }

    wx.showLoading({ title: '路径规划中...' })

    const doPlanning = (from) => {
      // 构建完整路径点序列: 起点 → 途经点们 → 终点
      const allPoints = [from, ...waypoints, endPoint]
      const segments = []
      for (let i = 0; i < allPoints.length - 1; i++) {
        segments.push({ from: allPoints[i], to: allPoints[i + 1] })
      }
      // 逐段调用 campusRoute 云函数
      this.planSegments(segments, 0, [], 0, 0, travelMode)
    }

    if (startPoint) {
      doPlanning(startPoint)
    } else {
      wx.getLocation({
        type: 'gcj02',
        success: (res) => {
          const myLoc = {
            name: '我的位置',
            latitude: res.latitude,
            longitude: res.longitude,
            _isMyLocation: true
          }
          this.setData({ startPoint: myLoc })
          this.updateMarkers()
          doPlanning(myLoc)
        },
        fail: () => {
          wx.hideLoading()
          wx.showToast({ title: '请选择起点或授权定位', icon: 'none' })
        }
      })
    }
  },

  planSegments(segments, index, allPoints, totalDist, totalDur, mode, allSteps) {
    if (!allSteps) allSteps = []
    if (index >= segments.length) {
      wx.hideLoading()
      this.showRouteResult(allPoints, totalDist, totalDur, allSteps)
      return
    }

    const seg = segments[index]
    wx.cloud.callFunction({
      name: 'campusRoute',
      data: {
        fromLat: seg.from.latitude,
        fromLng: seg.from.longitude,
        toLat: seg.to.latitude,
        toLng: seg.to.longitude,
        mode: mode
      },
      success: (res) => {
        const result = res.result
        if (result && result.status === 0 && result.result && result.result.routes && result.result.routes.length > 0) {
          const route = result.result.routes[0]
          // campusRoute 直接返回 [{latitude, longitude}] 格式，无需解码
          const points = Array.isArray(route.polyline) ? route.polyline : []
          if (points.length === 0) {
            const fallbackPoints = [
              { latitude: seg.from.latitude, longitude: seg.from.longitude },
              { latitude: seg.to.latitude, longitude: seg.to.longitude }
            ]
            const dist = this.calcDistance(seg.from.latitude, seg.from.longitude, seg.to.latitude, seg.to.longitude)
            const dur = Math.ceil(dist / (mode === 'bicycling' ? 3.3 : 1.2))
            const merged = allPoints.length > 0 ? allPoints.concat(fallbackPoints.slice(1)) : fallbackPoints
            const fallbackStep = [{
              instruction: '直行前往目的地',
              distance: Math.round(dist) + '米',
              duration: Math.ceil(dur / 60) + '分钟'
            }]
            this.planSegments(segments, index + 1, merged, totalDist + dist, totalDur + dur, mode, allSteps.concat(fallbackStep))
            return
          }
          const merged = allPoints.length > 0 ? allPoints.concat(points.slice(1)) : points

          // 提取 Dijkstra 算法返回的导航步骤
          const steps = (route.steps || []).map(step => ({
            instruction: step.instruction || '继续前行',
            distance: step.distance >= 1000 ? (step.distance / 1000).toFixed(1) + '公里' : step.distance + '米',
            duration: step.duration >= 60 ? Math.ceil(step.duration / 60) + '分钟' : step.duration + '秒'
          }))

          this.planSegments(
            segments, index + 1, merged,
            totalDist + (Number(route.distance) || 0),
            totalDur + (Number(route.duration) || 0),
            mode,
            allSteps.concat(steps)
          )
        } else {
          // 失败时直线连接
          const fallbackPoints = [
            { latitude: seg.from.latitude, longitude: seg.from.longitude },
            { latitude: seg.to.latitude, longitude: seg.to.longitude }
          ]
          const dist = this.calcDistance(seg.from.latitude, seg.from.longitude, seg.to.latitude, seg.to.longitude)
          const dur = Math.ceil(dist / (mode === 'bicycling' ? 3.3 : 1.2))
          const merged = allPoints.length > 0 ? allPoints.concat(fallbackPoints.slice(1)) : fallbackPoints
          const fallbackStep = [{
            instruction: '直行前往目的地',
            distance: Math.round(dist) + '米',
            duration: Math.ceil(dur / 60) + '分钟'
          }]
          this.planSegments(segments, index + 1, merged, totalDist + dist, totalDur + dur, mode, allSteps.concat(fallbackStep))
        }
      },
      fail: (err) => {
        console.error('campusRoute 调用失败', err)
        const fallbackPoints = [
          { latitude: seg.from.latitude, longitude: seg.from.longitude },
          { latitude: seg.to.latitude, longitude: seg.to.longitude }
        ]
        const dist = this.calcDistance(seg.from.latitude, seg.from.longitude, seg.to.latitude, seg.to.longitude)
        const dur = Math.ceil(dist / (mode === 'bicycling' ? 3.3 : 1.2))
        const merged = allPoints.length > 0 ? allPoints.concat(fallbackPoints.slice(1)) : fallbackPoints
        const fallbackStep = [{
          instruction: '直行前往目的地',
          distance: Math.round(dist) + '米',
          duration: Math.ceil(dur / 60) + '分钟'
        }]
        this.planSegments(segments, index + 1, merged, totalDist + dist, totalDur + dur, mode, allSteps.concat(fallbackStep))
      }
    })
  },

  showRouteResult(points, distanceM, durationS, apiSteps) {
    const { startPoint, endPoint } = this.data
    if (!endPoint) {
      wx.hideLoading()
      return
    }

    const safePoints = ensurePolylineForMap(points, startPoint, endPoint)
    if (safePoints.length < 2) {
      wx.hideLoading()
      wx.showToast({ title: '未生成有效路线', icon: 'none' })
      return
    }

    const distNum = Number(distanceM) || 0
    const durNum = Number(durationS) || 0

    let totalDistance = ''
    if (distNum >= 1000) {
      totalDistance = (distNum / 1000).toFixed(1) + '公里'
    } else {
      totalDistance = Math.round(distNum) + '米'
    }

    let totalDuration = ''
    if (durNum >= 3600) {
      const h = Math.floor(durNum / 3600)
      const m = Math.ceil((durNum % 3600) / 60)
      totalDuration = h + '小时' + (m > 0 ? m + '分' : '')
    } else if (durNum >= 60) {
      totalDuration = Math.ceil(durNum / 60) + '分钟'
    } else {
      totalDuration = durNum + '秒'
    }

    const routeSteps = []

    // 起点
    routeSteps.push({
      instruction: '从 ' + (startPoint ? startPoint.name : '当前位置') + ' 出发',
      distance: '',
      duration: ''
    })

    // 路网节点间转向指引（方向 + 节点名称）
    if (apiSteps && apiSteps.length > 0) {
      apiSteps.forEach(step => {
        routeSteps.push({
          instruction: step.instruction || '继续前行',
          distance: step.distance,
          duration: step.duration
        })
      })
    }

    // 终点
    routeSteps.push({
      instruction: '到达终点 ' + endPoint.name,
      distance: totalDistance,
      duration: totalDuration
    })

    const polyline = [{
      points: safePoints,
      color: '#1a1a1a',
      width: 6,
      arrowLine: true,
      borderColor: '#ffffff',
      borderWidth: 2
    }]

    // 调整视野
    let minLat = 90
    let maxLat = -90
    let minLng = 180
    let maxLng = -180
    safePoints.forEach(p => {
      if (p.latitude < minLat) minLat = p.latitude
      if (p.latitude > maxLat) maxLat = p.latitude
      if (p.longitude < minLng) minLng = p.longitude
      if (p.longitude > maxLng) maxLng = p.longitude
    })

    this.setData({
      polyline,
      latitude: (minLat + maxLat) / 2,
      longitude: (minLng + maxLng) / 2,
      scale: 15,
      showResult: true,
      totalDistance,
      totalDuration,
      routeSteps
    })
  },

  clearRoute() {
    this.setData({
      polyline: [],
      showResult: false,
      routeSteps: [],
      totalDistance: '',
      totalDuration: ''
    })
  },

  openSystemNav() {
    const spot = this.data.endPoint
    if (!spot) return
    wx.openLocation({
      latitude: spot.latitude,
      longitude: spot.longitude,
      name: spot.name,
      address: spot.address || '',
      scale: 18
    })
  },

  onMarkerTap(e) {
    // 点击标记不做特殊处理
  },

  // ===== 工具函数 =====
  decodePolyline(encoded) {
    if (!encoded || encoded.length === 0) return []
    const points = []
    let lat = 0, lng = 0
    for (let i = 0; i < encoded.length; i += 2) {
      lat += encoded[i]
      lng += encoded[i + 1]
      points.push({ latitude: lat / 1e6, longitude: lng / 1e6 })
    }
    return points
  },

  calcDistance(lat1, lng1, lat2, lng2) {
    const R = 6371000
    const dLat = (lat2 - lat1) * Math.PI / 180
    const dLng = (lng2 - lng1) * Math.PI / 180
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLng / 2) * Math.sin(dLng / 2)
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
    return R * c
  }
})
