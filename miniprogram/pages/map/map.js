const app = getApp()
const tts = require('../../utils/tts')
const { ensurePolylineForMap } = require('../../utils/mapPolyline')

const GUET_CAMPUSES = {
  huajiang: {
    name: '花江校区',
    latitude: 25.3115,
    longitude: 110.4159,
    scale: 15,
    address: '广西壮族自治区桂林市灵川县灵田镇'
  },
  jinjiling: {
    name: '金鸡岭校区',
    latitude: 25.2847,
    longitude: 110.3286,
    scale: 15,
    address: '广西壮族自治区桂林市七星区金鸡路1号'
  },
  liuhe: {
    name: '六合路校区',
    latitude: 25.2739,
    longitude: 110.2905,
    scale: 15,
    address: '广西壮族自治区桂林市象山区六合路123号'
  },
  beihai: {
    name: '北海校区',
    latitude: 21.4833,
    longitude: 109.1000,
    scale: 15,
    address: '广西壮族自治区北海市银海区南珠大道'
  }
}

const DEFAULT_CAMPUS = GUET_CAMPUSES.huajiang

const CATEGORY_COLORS = {
  '教学区': '#2563eb',
  '生活区': '#16a34a',
  '景点': '#ea580c',
  '行政区': '#7c3aed'
}

Page({
  data: {
    latitude: DEFAULT_CAMPUS.latitude,
    longitude: DEFAULT_CAMPUS.longitude,
    scale: 15,
    markers: [],
    circles: [],
    allSpots: [],
    currentCampus: 'huajiang',
    showSearch: false,
    searchKeyword: '',
    searchResults: [],
    showCategoryFilter: false,
    categories: ['全部', '教学区', '生活区', '景点', '行政区'],
    currentCategory: '全部',
    enable3D: true,
    showCompass: true,
    enableOverlooking: true,
    enableZoom: true,
    enableScroll: true,
    enableRotate: true,
    enableSatellite: false,
    showPoi: true,
    showGeofenceCard: false,
    geofenceSpot: null,
    isPlayingGeofence: false,
    geofenceUseTTS: false,
    polyline: [],
    showNavCard: false,
    navTarget: null,
    navDistance: '',
    navDuration: '',
    isNavigating: false
  },

  onLoad(options) {
    this.initMap()
    this.loadSpotsFromDB()
    if (options.navMode === '1') {
      this._pendingNavMode = true
    }
    if (options.spotId) {
      this._pendingNavSpotId = options.spotId
    }
  },

  onShow() {
    this.startGeofenceWatch()
  },

  onHide() {
    this.stopGeofenceWatch()
  },

  onUnload() {
    this.stopGeofenceWatch()
    if (this._geofenceAudio) {
      this._geofenceAudio.destroy()
    }
    tts.stop()
  },

  initMap() {
    this.setData({
      latitude: DEFAULT_CAMPUS.latitude,
      longitude: DEFAULT_CAMPUS.longitude,
      scale: 15
    })
  },

  loadSpotsFromDB() {
    const db = wx.cloud.database()
    db.collection('spots').limit(100).get()
      .then(res => {
        this.setData({ allSpots: res.data })
        this.renderMarkers(res.data)

        if (this._pendingNavSpotId) {
          const spot = res.data.find(s => s._id === this._pendingNavSpotId)
          if (spot) {
            this._pendingNavSpotId = null
            this.startRouteNavigation(spot)
          }
        } else if (this._pendingNavMode) {
          this._pendingNavMode = false
          this.setData({ showSearch: true })
          wx.showToast({ title: '请搜索或选择目的地', icon: 'none' })
        }
      })
      .catch(err => {
        console.error('加载景点数据失败', err)
      })
  },

  showSpotPicker() {
    const spots = this.data.allSpots
    if (spots.length === 0) return
    const names = spots.map(s => s.name)
    wx.showActionSheet({
      itemList: names.slice(0, 6),
      success: (res) => {
        this.startRouteNavigation(spots[res.tapIndex])
      }
    })
  },

  renderMarkers(spots) {
    const MARKER_ICONS = {
      '教学区': '/images/marker-blue.png',
      '生活区': '/images/marker-green.png',
      '景点':   '/images/marker-orange.png',
      '行政区': '/images/marker-purple.png'
    }
    const DEFAULT_ICON = '/images/marker-red.png'

    const markers = spots.map((spot, index) => {
      return {
        id: index,
        latitude: spot.latitude,
        longitude: spot.longitude,
        title: spot.name,
        iconPath: MARKER_ICONS[spot.category] || DEFAULT_ICON,
        width: 28,
        height: 40,
        label: {
          content: spot.name,
          color: '#ffffff',
          fontSize: 11,
          borderRadius: 8,
          bgColor: '#1a1a1a',
          padding: 6,
          textAlign: 'center',
          anchorX: 0,
          anchorY: -8,
          display: 'ALWAYS'
        },
        callout: {
          content: spot.name + '\n' + (spot.shortDescription || spot.category),
          color: '#333',
          fontSize: 13,
          borderRadius: 8,
          bgColor: '#fff',
          padding: 8,
          display: 'BYCLICK',
          textAlign: 'center'
        },
        _spotId: spot._id
      }
    })

    this.setData({ markers })
    this.renderGeofenceCircles(spots)
  },

  renderGeofenceCircles(spots) {
    const circles = spots.map(spot => ({
      latitude: spot.latitude,
      longitude: spot.longitude,
      radius: spot.geofenceRadius || 50,
      fillColor: '#c0a46b33', // 金色半透明
      color: '#c0a46b',
      strokeWidth: 1
    }))
    this.setData({ circles })
  },

  toggleCategoryFilter() {
    this.setData({
      showCategoryFilter: !this.data.showCategoryFilter
    })
  },

  selectCategory(e) {
    const category = e.currentTarget.dataset.category
    this.setData({
      currentCategory: category,
      showCategoryFilter: false
    })

    if (category === '全部') {
      this.renderMarkers(this.data.allSpots)
    } else {
      const filtered = this.data.allSpots.filter(s => s.category === category)
      this.renderMarkers(filtered)
    }
  },

  getUserLocation() {
    wx.getLocation({
      type: 'gcj02',
      success: (res) => {
        this.setData({
          latitude: res.latitude,
          longitude: res.longitude,
          scale: 16
        })
        app.globalData.userLocation = {
          latitude: res.latitude,
          longitude: res.longitude
        }
        wx.showToast({ title: '定位成功', icon: 'success' })
      },
      fail: () => {
        wx.showModal({
          title: '定位失败',
          content: '请授权位置信息以使用导航功能',
          success: (res) => {
            if (res.confirm) wx.openSetting()
          }
        })
      }
    })
  },

  switchCampus(campus) {
    const campusInfo = GUET_CAMPUSES[campus]
    this.setData({
      latitude: campusInfo.latitude,
      longitude: campusInfo.longitude,
      scale: 15,
      currentCampus: campus
    })
    this.loadSpotsFromDB()
    wx.showToast({ title: `已切换到${campusInfo.name}`, icon: 'success' })
  },

  backToSchool() {
    const campusInfo = GUET_CAMPUSES[this.data.currentCampus]
    this.setData({
      latitude: campusInfo.latitude,
      longitude: campusInfo.longitude,
      scale: 15
    })
    wx.showToast({ title: `${campusInfo.name}`, icon: 'success' })
  },

  toggle3D() {
    this.setData({ enable3D: !this.data.enable3D })
    wx.showToast({
      title: this.data.enable3D ? '已开启3D' : '已关闭3D',
      icon: 'none'
    })
  },

  toggleSatellite() {
    this.setData({ enableSatellite: !this.data.enableSatellite })
    wx.showToast({
      title: this.data.enableSatellite ? '卫星图' : '标准图',
      icon: 'none'
    })
  },

  showSearchBar() {
    this.setData({ showSearch: !this.data.showSearch })
  },

  onSearchInput(e) {
    const keyword = e.detail.value
    this.setData({ searchKeyword: keyword })
    // 实时模糊搜索：输入时即过滤
    if (keyword.trim().length > 0) {
      const results = this.fuzzySearch(keyword.trim())
      this.setData({ searchResults: results.slice(0, 10) })
    } else {
      this.setData({ searchResults: [] })
    }
  },

  // 模糊搜索：支持部分匹配、多字段、容错
  fuzzySearch(keyword) {
    const kw = keyword.toLowerCase()
    const spots = this.data.allSpots
    const scored = []

    for (const s of spots) {
      let score = 0
      const name = (s.name || '').toLowerCase()
      const desc = (s.description || '').toLowerCase()
      const addr = (s.address || '').toLowerCase()
      const cat = (s.category || '').toLowerCase()

      // 名称完全包含 → 高分
      if (name.includes(kw)) score += 100
      // 名称中每个搜索字符都出现 → 中分（乱序模糊）
      else if ([...kw].every(c => name.includes(c))) score += 60
      // 分类匹配
      if (cat.includes(kw)) score += 50
      // 地址匹配
      if (addr.includes(kw)) score += 30
      // 描述匹配
      if (desc.includes(kw)) score += 20
      // 单字匹配（每个字+5）
      for (const c of kw) {
        if (name.includes(c)) score += 5
      }

      if (score > 0) scored.push({ spot: s, score })
    }

    scored.sort((a, b) => b.score - a.score)
    return scored.map(x => x.spot)
  },

  onSearch() {
    const keyword = this.data.searchKeyword.trim()
    if (!keyword) {
      wx.showToast({ title: '请输入搜索内容', icon: 'none' })
      return
    }

    const matched = this.fuzzySearch(keyword)

    if (matched.length > 0) {
      this.setData({
        latitude: matched[0].latitude,
        longitude: matched[0].longitude,
        scale: 17,
        showSearch: false
      })
      this.renderMarkers(matched)
      wx.showToast({ title: `找到${matched.length}个结果`, icon: 'success' })
    } else {
      wx.showToast({ title: '未找到相关地点', icon: 'none' })
    }
  },

  quickSwitchCampus(e) {
    const campus = e.currentTarget.dataset.campus
    this.switchCampus(campus)
    this.setData({ showSearch: false, searchResults: [] })
  },

  onSearchResultTap(e) {
    const id = e.currentTarget.dataset.id
    const spot = this.data.allSpots.find(s => s._id === id)
    if (!spot) return
    this.setData({
      latitude: spot.latitude,
      longitude: spot.longitude,
      scale: 17,
      showSearch: false,
      searchResults: [],
      searchKeyword: spot.name
    })
    this.renderMarkers([spot])
    wx.showActionSheet({
      itemList: ['查看详情', '导航到这里', '路径规划'],
      success: (res) => {
        if (res.tapIndex === 0) {
          wx.navigateTo({ url: `/pages/spot-detail/spot-detail?id=${spot._id}` })
        } else if (res.tapIndex === 1) {
          this.startRouteNavigation(spot)
        } else if (res.tapIndex === 2) {
          wx.navigateTo({ url: `/pages/route-plan/route-plan?endId=${spot._id}` })
        }
      }
    })
  },

  onMarkerTap(e) {
    const markerId = e.markerId
    const marker = this.data.markers[markerId]
    if (!marker || !marker._spotId) return

    const spot = this.data.allSpots.find(s => s._id === marker._spotId)
    if (!spot) return

    wx.showActionSheet({
      itemList: ['查看详情', '导航到这里', '路径规划'],
      success: (res) => {
        if (res.tapIndex === 0) {
          wx.navigateTo({
            url: `/pages/spot-detail/spot-detail?id=${spot._id}`
          })
        } else if (res.tapIndex === 1) {
          this.startRouteNavigation(spot)
        } else if (res.tapIndex === 2) {
          wx.navigateTo({
            url: `/pages/route-plan/route-plan?endId=${spot._id}`
          })
        }
      }
    })
  },

  startRouteNavigation(spot) {
    wx.showLoading({ title: '路径规划中...' })
    wx.getLocation({
      type: 'gcj02',
      success: (loc) => {
        app.globalData.userLocation = {
          latitude: loc.latitude,
          longitude: loc.longitude
        }

        wx.cloud.callFunction({
          name: 'campusRoute',
          data: {
            fromLat: loc.latitude,
            fromLng: loc.longitude,
            toLat: spot.latitude,
            toLng: spot.longitude,
            mode: 'walking'
          },
          success: (res) => {
            wx.hideLoading()
            const result = res.result
            if (result && result.status === 0 && result.result && result.result.routes && result.result.routes.length > 0) {
              const route = result.result.routes[0]
              this.drawCampusRoute(route, loc, spot)
            } else {
              this.fallbackNavigation(spot, loc)
            }
          },
          fail: (err) => {
            wx.hideLoading()
            console.error('campusRoute 调用失败', err)
            this.fallbackNavigation(spot, loc)
          }
        })
      },
      fail: () => {
        wx.hideLoading()
        wx.showModal({
          title: '定位失败',
          content: '无法获取当前位置，请授权位置信息',
          success: (res) => {
            if (res.confirm) wx.openSetting()
          }
        })
      }
    })
  },

  drawRoute(route, userLoc, spot) {
    const points = this.decodePolyline(route.polyline)
    const distanceM = route.distance
    const durationS = route.duration

    let navDistance = ''
    if (distanceM >= 1000) {
      navDistance = (distanceM / 1000).toFixed(1) + '公里'
    } else {
      navDistance = distanceM + '米'
    }

    let navDuration = ''
    if (durationS >= 60) {
      navDuration = Math.ceil(durationS / 60) + '分钟'
    } else {
      navDuration = durationS + '秒'
    }

    const polyline = [{
      points: points,
      color: '#1a1a1a',
      width: 6,
      arrowLine: true,
      borderColor: '#ffffff',
      borderWidth: 2
    }]

    const midLat = (userLoc.latitude + spot.latitude) / 2
    const midLng = (userLoc.longitude + spot.longitude) / 2

    this.setData({
      polyline,
      latitude: midLat,
      longitude: midLng,
      scale: 15,
      showNavCard: true,
      navTarget: spot,
      navDistance,
      navDuration,
      isNavigating: true
    })
  },

  // 绘制百度地图 API / Dijkstra 返回的路线
  drawCampusRoute(route, userLoc, spot) {
    const points = ensurePolylineForMap(route && route.polyline, userLoc, spot)
    if (points.length < 2) {
      wx.showToast({ title: '路线数据无效', icon: 'none' })
      this.fallbackNavigation(spot, userLoc)
      return
    }
    const distanceM = Number(route.distance) || 0
    const durationS = Number(route.duration) || 0

    let navDistance = ''
    if (distanceM >= 1000) {
      navDistance = (distanceM / 1000).toFixed(1) + '公里'
    } else {
      navDistance = distanceM + '米'
    }

    let navDuration = ''
    if (durationS >= 60) {
      navDuration = Math.ceil(durationS / 60) + '分钟'
    } else {
      navDuration = durationS + '秒'
    }

    const polyline = [{
      points: points,
      color: '#e74c3c',
      width: 6,
      arrowLine: true,
      borderColor: '#ffffff',
      borderWidth: 2
    }]

    const midLat = (userLoc.latitude + spot.latitude) / 2
    const midLng = (userLoc.longitude + spot.longitude) / 2

    this.setData({
      polyline,
      latitude: midLat,
      longitude: midLng,
      scale: 16,
      showNavCard: true,
      navTarget: spot,
      navDistance,
      navDuration,
      isNavigating: true
    })
  },

  decodePolyline(encoded) {
    if (!encoded || encoded.length === 0) return []
    const points = []
    let lat = 0
    let lng = 0
    for (let i = 0; i < encoded.length; i += 2) {
      lat += encoded[i]
      lng += encoded[i + 1]
      points.push({
        latitude: lat / 1e6,
        longitude: lng / 1e6
      })
    }
    return points
  },

  fallbackNavigation(spot, loc) {
    const distanceM = this.calcDistance(loc.latitude, loc.longitude, spot.latitude, spot.longitude)
    let navDistance = ''
    if (distanceM >= 1000) {
      navDistance = (distanceM / 1000).toFixed(1) + '公里'
    } else {
      navDistance = Math.round(distanceM) + '米'
    }
    const durationMin = Math.ceil(distanceM / 80)
    const navDuration = durationMin + '分钟'

    const polyline = [{
      points: [
        { latitude: loc.latitude, longitude: loc.longitude },
        { latitude: spot.latitude, longitude: spot.longitude }
      ],
      color: '#1a1a1a',
      width: 4,
      dottedLine: true
    }]

    const midLat = (loc.latitude + spot.latitude) / 2
    const midLng = (loc.longitude + spot.longitude) / 2

    this.setData({
      polyline,
      latitude: midLat,
      longitude: midLng,
      scale: 15,
      showNavCard: true,
      navTarget: spot,
      navDistance,
      navDuration,
      isNavigating: true
    })
  },

  openSystemNav() {
    const spot = this.data.navTarget
    if (!spot) return
    wx.openLocation({
      latitude: spot.latitude,
      longitude: spot.longitude,
      name: spot.name,
      address: spot.address || '',
      scale: 18
    })
  },

  cancelNavigation() {
    this.setData({
      polyline: [],
      showNavCard: false,
      navTarget: null,
      navDistance: '',
      navDuration: '',
      isNavigating: false
    })
    this.renderMarkers(this.data.allSpots)
  },

  // ========== 地理围栏（Geofencing）功能 ==========
  startGeofenceWatch() {
    if (this._locationWatcher) return

    this._locationWatcher = wx.startLocationUpdate &&
      wx.onLocationChange && true

    if (!this._locationWatcher) {
      this._geofenceTimer = setInterval(() => {
        this.checkGeofenceByGetLocation()
      }, 5000)
      return
    }

    wx.startLocationUpdate({
      success: () => {
        wx.onLocationChange((res) => {
          this.checkGeofence(res.latitude, res.longitude)
        })
      },
      fail: (err) => {
        console.log('实时定位启动失败，使用轮询模式', err)
        this._geofenceTimer = setInterval(() => {
          this.checkGeofenceByGetLocation()
        }, 5000)
      }
    })
  },

  stopGeofenceWatch() {
    if (this._geofenceTimer) {
      clearInterval(this._geofenceTimer)
      this._geofenceTimer = null
    }
    try {
      wx.stopLocationUpdate && wx.stopLocationUpdate()
      wx.offLocationChange && wx.offLocationChange()
    } catch (e) {}
  },

  checkGeofenceByGetLocation() {
    wx.getLocation({
      type: 'gcj02',
      success: (res) => {
        this.checkGeofence(res.latitude, res.longitude)
      }
    })
  },

  checkGeofence(lat, lng) {
    const spots = this.data.allSpots
    const triggered = app.globalData.geofenceTriggered || {}

    for (let i = 0; i < spots.length; i++) {
      const spot = spots[i]
      const radius = spot.geofenceRadius || 50
      const distance = this.calcDistance(lat, lng, spot.latitude, spot.longitude)

      if (distance <= radius) {
        if (!triggered[spot._id]) {
          triggered[spot._id] = true
          app.globalData.geofenceTriggered = triggered
          this.triggerGeofenceAlert(spot)
          return
        }
      } else {
        if (triggered[spot._id]) {
          triggered[spot._id] = false
          app.globalData.geofenceTriggered = triggered
        }
      }
    }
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
  },

  triggerGeofenceAlert(spot) {
    wx.vibrateLong()
    this.setData({
      showGeofenceCard: true,
      geofenceSpot: spot
    })

    if (spot.audioUrl) {
      this.setData({ geofenceUseTTS: false })
      this.playGeofenceAudio(spot.audioUrl)
    } else if (spot.description) {
      this.setData({ geofenceUseTTS: true })
      this._playGeofenceTTS(spot.description)
    }
  },

  _playGeofenceTTS(text) {
    tts.onPlay = () => {
      this.setData({ isPlayingGeofence: true })
    }
    tts.onStop = () => {
      this.setData({ isPlayingGeofence: false })
    }
    tts.onError = () => {
      this.setData({ isPlayingGeofence: false })
    }
    tts.play(text)
  },

  playGeofenceAudio(url) {
    if (this._geofenceAudio) {
      this._geofenceAudio.destroy()
    }
    const audio = wx.createInnerAudioContext()
    audio.src = url
    audio.onPlay(() => {
      this.setData({ isPlayingGeofence: true })
    })
    audio.onEnded(() => {
      this.setData({ isPlayingGeofence: false })
    })
    audio.onError(() => {
      this.setData({ isPlayingGeofence: false })
    })
    this._geofenceAudio = audio
    audio.play()
  },

  toggleGeofenceAudio() {
    const spot = this.data.geofenceSpot
    if (!spot) return

    if (this.data.isPlayingGeofence) {
      if (this.data.geofenceUseTTS) {
        tts.stop()
      } else if (this._geofenceAudio) {
        this._geofenceAudio.pause()
      }
      this.setData({ isPlayingGeofence: false })
    } else {
      if (spot.audioUrl) {
        this.setData({ geofenceUseTTS: false })
        if (this._geofenceAudio) {
          this._geofenceAudio.play()
        } else {
          this.playGeofenceAudio(spot.audioUrl)
        }
      } else if (spot.description) {
        this.setData({ geofenceUseTTS: true })
        this._playGeofenceTTS(spot.description)
      }
    }
  },

  closeGeofenceCard() {
    this.setData({
      showGeofenceCard: false,
      geofenceSpot: null,
      isPlayingGeofence: false,
      geofenceUseTTS: false
    })
    if (this._geofenceAudio) {
      this._geofenceAudio.stop()
    }
    tts.stop()
  },

  goToGeofenceSpotDetail() {
    const spot = this.data.geofenceSpot
    if (spot) {
      wx.navigateTo({
        url: `/pages/spot-detail/spot-detail?id=${spot._id}`
      })
    }
  },

  navigateToGeofenceSpot() {
    const spot = this.data.geofenceSpot
    if (!spot) return
    
    this.setData({ showGeofenceCard: false })
    this.startRouteNavigation(spot)
  }
})
