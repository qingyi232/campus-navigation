const app = getApp()

Page({
  data: {
    hotSpots: []
  },

  onLoad() {
    this.loadHotSpots()
  },

  onShow() {
    this.loadHotSpots()
  },

  loadHotSpots() {
    const db = wx.cloud.database()
    const fetchHot = (withOrder) => {
      let q = db.collection('spots').where({ isHot: true }).limit(6)
      if (withOrder) q = q.orderBy('createTime', 'desc')
      return q.get()
    }
    fetchHot(true)
      .then(res => {
        this.setData({ hotSpots: res.data })
      })
      .catch(() => {
        // 无 createTime 索引或字段不齐时回退，避免首页报错空白
        return fetchHot(false).then(res => {
          this.setData({ hotSpots: res.data })
        })
      })
      .catch(err => {
        console.error('加载热门景点失败', err)
      })
  },

  goToMap() {
    wx.navigateTo({
      url: '/pages/map/map'
    })
  },

  startNavigation() {
    wx.navigateTo({
      url: '/pages/route-plan/route-plan'
    })
  },

  goToSpots() {
    wx.navigateTo({
      url: '/pages/spots/spots'
    })
  },

  goToSpotDetail(e) {
    const id = e.currentTarget.dataset.id
    wx.navigateTo({
      url: `/pages/spot-detail/spot-detail?id=${id}`
    })
  }
})
