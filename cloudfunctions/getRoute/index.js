const cloud = require('wx-server-sdk')
const https = require('https')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

// 请在腾讯位置服务(https://lbs.qq.com/)申请Key，并在下方替换
const TENCENT_MAP_KEY = 'F4MBZ-DAV64-PAMUQ-K7BOM-76KUQ-BJFYI'

exports.main = async (event, context) => {
  const { from, to, mode } = event

  // 支持 walking(步行) 和 bicycling(骑行) 两种模式
  const travelMode = mode === 'bicycling' ? 'bicycling' : 'walking'
  const url = `https://apis.map.qq.com/ws/direction/v1/${travelMode}/?from=${from}&to=${to}&key=${TENCENT_MAP_KEY}`

  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      let data = ''
      res.on('data', (chunk) => { data += chunk })
      res.on('end', () => {
        try {
          resolve(JSON.parse(data))
        } catch (e) {
          reject(e)
        }
      })
    }).on('error', (err) => {
      reject(err)
    })
  })
}
