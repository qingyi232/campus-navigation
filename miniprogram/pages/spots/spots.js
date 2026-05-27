const app = getApp()

Page({
  data: {
    spots: [],
    allSpots: [],
    categories: ['全部', '教学区', '生活区', '景点', '行政区'],
    currentCategory: '全部',
    searchKeyword: ''
  },

  onLoad() {
    this.loadSpots()
  },

  onShow() {
    this.loadSpots()
  },

  loadSpots() {
    wx.showLoading({ title: '加载中...' })
    const db = wx.cloud.database()
    const _ = db.command
    let query = db.collection('spots')

    if (this.data.currentCategory !== '全部') {
      query = query.where({ category: this.data.currentCategory })
    }

    query.limit(100).orderBy('createTime', 'desc').get()
      .then(res => {
        this.setData({
          spots: res.data,
          allSpots: res.data
        })
        wx.hideLoading()
      })
      .catch(err => {
        console.error('加载景点失败', err)
        wx.hideLoading()
        wx.showToast({ title: '加载失败', icon: 'none' })
      })
  },

  onSearchInput(e) {
    this.setData({
      searchKeyword: e.detail.value
    })
  },

  onSearch() {
    const keyword = this.data.searchKeyword.trim()

    if (!keyword) {
      this.loadSpots()
      return
    }

    wx.showLoading({ title: '搜索中...' })
    const db = wx.cloud.database()
    db.collection('spots')
      .where({
        name: db.RegExp({ regexp: keyword, options: 'i' })
      })
      .limit(50)
      .get()
      .then(res => {
        this.setData({ spots: res.data })
        wx.hideLoading()
        if (res.data.length === 0) {
          wx.showToast({ title: '未找到相关景点', icon: 'none' })
        }
      })
      .catch(err => {
        console.error('搜索失败', err)
        wx.hideLoading()
      })
  },

  selectCategory(e) {
    const category = e.currentTarget.dataset.category
    this.setData({ currentCategory: category })
    this.loadSpots()
  },

  goToDetail(e) {
    const id = e.currentTarget.dataset.id
    wx.navigateTo({
      url: `/pages/spot-detail/spot-detail?id=${id}`
    })
  },

  navigateToSpot(e) {
    const spot = e.currentTarget.dataset.spot
    wx.navigateTo({
      url: `/pages/map/map?spotId=${spot._id}`
    })
  }
})
