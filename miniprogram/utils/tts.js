class TTSManager {
  constructor() {
    this.isSpeaking = false
    this.pendingTexts = []
    this._audio = null
    this.onPlay = null
    this.onStop = null
    this.onError = null
  }

  play(text) {
    this.stop()
    if (!text) return

    const MAX_LENGTH = 100
    const sentences = text.split(/([。！？!?\n]+)/).filter(s => s.trim().length > 0)

    let chunk = ''
    this.pendingTexts = []

    for (let i = 0; i < sentences.length; i++) {
      if (chunk.length + sentences[i].length > MAX_LENGTH) {
        if (chunk) this.pendingTexts.push(chunk)
        chunk = sentences[i]
      } else {
        chunk += sentences[i]
      }
    }
    if (chunk) {
      this.pendingTexts.push(chunk)
    }

    this._playNext()
  }

  _playNext() {
    if (this.pendingTexts.length === 0) {
      this.isSpeaking = false
      if (this.onStop) this.onStop()
      return
    }

    const text = this.pendingTexts.shift()

    wx.cloud.callFunction({
      name: 'textToSpeech',
      data: { text }
    }).then(res => {
      if (!res.result || !res.result.success) {
        console.error('TTS云函数返回失败', res)
        this.isSpeaking = false
        if (this.onError) this.onError(res)
        return
      }

      const base64 = res.result.audio
      const filePath = `${wx.env.USER_DATA_PATH}/tts_${Date.now()}.mp3`
      const fsm = wx.getFileSystemManager()

      fsm.writeFile({
        filePath,
        data: base64,
        encoding: 'base64',
        success: () => {
          this._playFile(filePath)
        },
        fail: (err) => {
          console.error('写入TTS音频失败', err)
          this.isSpeaking = false
          if (this.onError) this.onError(err)
        }
      })
    }).catch(err => {
      console.error('TTS云函数调用失败', err)
      this.isSpeaking = false
      if (this.onError) this.onError(err)
    })
  }

  _cleanOldFile() {
    if (this._lastFilePath) {
      try {
        wx.getFileSystemManager().unlinkSync(this._lastFilePath)
      } catch (e) {}
    }
  }

  _playFile(filePath) {
    this._cleanOldFile()
    this._lastFilePath = filePath
    if (this._audio) {
      this._audio.destroy()
    }

    const audio = wx.createInnerAudioContext()
    audio.src = filePath

    audio.onPlay(() => {
      this.isSpeaking = true
      if (this.onPlay) this.onPlay()
    })

    audio.onEnded(() => {
      this._playNext()
    })

    audio.onError((err) => {
      console.error('TTS音频播放失败', err)
      this.isSpeaking = false
      if (this.onError) this.onError(err)
    })

    this._audio = audio
    audio.play()
  }

  stop() {
    this.pendingTexts = []
    this.isSpeaking = false
    if (this._audio) {
      this._audio.stop()
      this._audio.destroy()
      this._audio = null
    }
  }
}

module.exports = new TTSManager()
