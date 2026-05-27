const app = getApp()
const tts = require('../../utils/tts')

Page({
  data: {
    spot: null,
    isPlaying: false,
    audioContext: null,
    useTTS: false
  },

  onLoad(options) {
    const { id, autoPlay } = options

    if (id) {
      this.loadSpotDetail(id)

      if (autoPlay === 'true') {
        this._autoPlay = true
      }
    }
  },

  loadSpotDetail(id) {
    wx.showLoading({ title: '加载中...' })
    const db = wx.cloud.database()
    db.collection('spots').doc(id).get()
      .then(res => {
        const spot = res.data
        this.setData({ spot })
        wx.setNavigationBarTitle({ title: spot.name })
        wx.hideLoading()

        if (this._autoPlay) {
          setTimeout(() => {
            this.playAudio()
          }, 500)
        }
      })
      .catch(err => {
        console.error('加载景点详情失败', err)
        wx.hideLoading()
        wx.showToast({ title: '加载失败', icon: 'none' })
      })
  },

  playAudio() {
    const { spot, isPlaying, audioContext, useTTS } = this.data

    if (isPlaying) {
      if (useTTS) {
        tts.stop()
        this.setData({ isPlaying: false })
      } else if (audioContext) {
        audioContext.pause()
        this.setData({ isPlaying: false })
      }
      return
    }

    if (spot.audioUrl) {
      this._stopTTS()
      if (!audioContext) {
        const innerAudioContext = wx.createInnerAudioContext()
        innerAudioContext.src = spot.audioUrl

        innerAudioContext.onPlay(() => {
          this.setData({ isPlaying: true, useTTS: false })
        })

        innerAudioContext.onPause(() => {
          this.setData({ isPlaying: false })
        })

        innerAudioContext.onEnded(() => {
          this.setData({ isPlaying: false })
        })

        innerAudioContext.onError((err) => {
          console.error('音频播放失败', err)
          wx.showToast({ title: '播放失败', icon: 'none' })
          this.setData({ isPlaying: false })
        })

        this.setData({ audioContext: innerAudioContext })
        innerAudioContext.play()
      } else {
        audioContext.play()
      }
    } else if (spot.description) {
      this._stopAudio()
      this._playTTS(spot.description)
    } else {
      wx.showToast({ title: '暂无讲解内容', icon: 'none' })
    }
  },

  _playTTS(text) {
    tts.onPlay = () => {
      this.setData({ isPlaying: true, useTTS: true })
    }
    tts.onStop = () => {
      this.setData({ isPlaying: false })
    }
    tts.onError = () => {
      this.setData({ isPlaying: false })
      wx.showToast({ title: 'AI讲解失败', icon: 'none' })
    }
    tts.play(text)
  },

  _stopTTS() {
    tts.stop()
  },

  _stopAudio() {
    if (this.data.audioContext) {
      this.data.audioContext.stop()
    }
  },

  navigateToSpot() {
    const { spot } = this.data
    wx.navigateTo({
      url: `/pages/map/map?spotId=${spot._id}`
    })
  },

  goToRoutePlan() {
    const { spot } = this.data
    wx.navigateTo({
      url: `/pages/route-plan/route-plan?endId=${spot._id}`
    })
  },

  previewImage(e) {
    const url = e.currentTarget.dataset.url
    wx.previewImage({
      current: url,
      urls: [url]
    })
  },

  onUnload() {
    if (this.data.audioContext) {
      this.data.audioContext.destroy()
    }
    tts.stop()
  }
})
