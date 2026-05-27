App({
  onLaunch() {
    if (!wx.cloud) {
      console.error('请使用 2.2.3 或以上的基础库以使用云能力')
    } else {
      wx.cloud.init({
        env: 'cloud1-8gjqejkief5b5df4', // 请替换为你的云开发环境ID
        traceUser: true,
      })
    }

    this.globalData = {
      userLocation: null,
      currentSpot: null,
      geofenceTriggered: {}
    }
  },

  globalData: {
    userLocation: null,
    currentSpot: null,
    geofenceTriggered: {}
  }
})
