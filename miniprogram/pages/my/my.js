Page({
  data: {
    userInfo: null,
    menuList: [
      {
        icon: '/images/icon-history.png',
        title: '浏览历史',
        desc: '查看访问记录'
      },
      {
        icon: '/images/icon-heart.png',
        title: '我的收藏',
        desc: '收藏的景点'
      },
      {
        icon: '/images/icon-chat.png',
        title: '意见反馈',
        desc: '帮助我们改进'
      },
      {
        icon: '/images/icon-info.png',
        title: '关于我们',
        desc: '桂林电子科技大学校园导航'
      }
    ]
  },

  onLoad() {
    this.getUserInfo()
  },

  getUserInfo() {
    const userInfo = wx.getStorageSync('userInfo')
    if (userInfo) {
      this.setData({ userInfo })
    }
  },

  getUserProfile() {
    wx.getUserProfile({
      desc: '用于完善会员资料',
      success: (res) => {
        this.setData({
          userInfo: res.userInfo
        })
        this.saveUserInfo()
      },
      fail: (err) => {
        console.error('获取用户信息失败', err)
      }
    })
  },

  onChooseAvatar(e) {
    const { avatarUrl } = e.detail
    this.setData({
      'userInfo.avatarUrl': avatarUrl
    })
    this.saveUserInfo()
  },

  onNicknameInput(e) {
    const nickname = e.detail.value
    this.setData({
      'userInfo.nickName': nickname
    })
  },

  saveUserInfo() {
    wx.setStorageSync('userInfo', this.data.userInfo)
    wx.showToast({
      title: '保存成功',
      icon: 'success'
    })
  },

  handleMenuTap(e) {
    const index = e.currentTarget.dataset.index
    const item = this.data.menuList[index]

    if (item.title === '意见反馈') {
      wx.openSetting && wx.openSetting()
    } else if (item.title === '关于我们') {
      wx.showModal({
        title: '关于校园导航',
        content: '桂林电子科技大学校园导航系统 v1.0.0\n\n提供校园地图、景点导览、路径导航、智能语音讲解等功能，助力师生和访客便捷出行。',
        showCancel: false
      })
    } else {
      wx.showToast({
        title: '功能开发中',
        icon: 'none'
      })
    }
  }
})
