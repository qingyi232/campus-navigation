const cloud = require('wx-server-sdk')
const https = require('https')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

function fetchTTS(text) {
  const encodedText = encodeURIComponent(text)

  const options = {
    hostname: 'tts.baidu.com',
    path: `/text2audio?tex=${encodedText}&cuid=baike&lan=ZH&ctp=1&pdt=301&vol=9&rate=32&per=0`,
    method: 'GET',
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Referer': 'https://baike.baidu.com',
      'Accept': '*/*'
    }
  }

  return new Promise((resolve, reject) => {
    const req = https.request(options, (res) => {
      const contentType = res.headers['content-type'] || ''
      const chunks = []
      res.on('data', chunk => chunks.push(chunk))
      res.on('end', () => {
        const buffer = Buffer.concat(chunks)
        if (res.statusCode !== 200) {
          reject(new Error(`HTTP ${res.statusCode}`))
          return
        }
        if (!contentType.includes('audio') && !contentType.includes('octet-stream') && !contentType.includes('mpeg')) {
          reject(new Error(`Not audio: ${contentType}, body: ${buffer.toString('utf8').substring(0, 100)}`))
          return
        }
        resolve(buffer)
      })
    })
    req.on('error', reject)
    req.end()
  })
}

function fetchTTSFallback(text) {
  const encodedText = encodeURIComponent(text)

  const options = {
    hostname: 'fanyi.baidu.com',
    path: `/gettts?lan=zh&text=${encodedText}&spd=5&source=web`,
    method: 'GET',
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Referer': 'https://fanyi.baidu.com',
      'Accept': '*/*'
    }
  }

  return new Promise((resolve, reject) => {
    const req = https.request(options, (res) => {
      const contentType = res.headers['content-type'] || ''
      const chunks = []
      res.on('data', chunk => chunks.push(chunk))
      res.on('end', () => {
        const buffer = Buffer.concat(chunks)
        if (res.statusCode !== 200) {
          reject(new Error(`Fallback HTTP ${res.statusCode}`))
          return
        }
        if (!contentType.includes('audio') && !contentType.includes('octet-stream') && !contentType.includes('mpeg')) {
          reject(new Error(`Fallback not audio: ${contentType}`))
          return
        }
        resolve(buffer)
      })
    })
    req.on('error', reject)
    req.end()
  })
}

exports.main = async (event) => {
  const { text } = event
  if (!text) return { success: false, error: 'no text' }

  try {
    const buffer = await fetchTTS(text)
    return { success: true, audio: buffer.toString('base64') }
  } catch (err1) {
    try {
      const buffer = await fetchTTSFallback(text)
      return { success: true, audio: buffer.toString('base64') }
    } catch (err2) {
      return { success: false, error: `Primary: ${err1.message}; Fallback: ${err2.message}` }
    }
  }
}
