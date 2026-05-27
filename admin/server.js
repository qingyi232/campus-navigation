const express = require('express')
const https = require('https')
const path = require('path')
const fs = require('fs')
const multer = require('multer')
const crypto = require('crypto')

const app = express()
app.use(express.json())

// ===== 配置 =====
const APP_ID = 'wxd02dffadf6d891a1'
const APP_SECRET = '010ff56cf14ceab7d3eca3a283f63c06' // ← 请在此处填入小程序 AppSecret
const ENV_ID = 'cloud1-8gjqejkief5b5df4'
const PORT = 3000

// ===== Access Token 管理 =====
let accessToken = null
let tokenExpireTime = 0

function httpsGet(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      let data = ''
      res.on('data', chunk => data += chunk)
      res.on('end', () => {
        try { resolve(JSON.parse(data)) }
        catch (e) { reject(new Error('JSON解析失败')) }
      })
    }).on('error', reject)
  })
}

function httpsPost(url, body) {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url)
    const postData = JSON.stringify(body)
    const options = {
      hostname: urlObj.hostname,
      path: urlObj.pathname + urlObj.search,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData)
      }
    }
    const req = https.request(options, (res) => {
      let data = ''
      res.on('data', chunk => data += chunk)
      res.on('end', () => {
        try { resolve(JSON.parse(data)) }
        catch (e) { reject(new Error('JSON解析失败')) }
      })
    })
    req.on('error', reject)
    req.write(postData)
    req.end()
  })
}

async function getAccessToken() {
  if (accessToken && Date.now() < tokenExpireTime) return accessToken
  const url = `https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=${APP_ID}&secret=${APP_SECRET}`
  const result = await httpsGet(url)
  if (result.access_token) {
    accessToken = result.access_token
    tokenExpireTime = Date.now() + (result.expires_in - 300) * 1000
    return accessToken
  }
  throw new Error(result.errmsg || '获取access_token失败')
}

async function callWxApi(apiPath, data) {
  const token = await getAccessToken()
  return httpsPost(`https://api.weixin.qq.com${apiPath}?access_token=${token}`, data)
}

// ===== 用户认证 =====
const activeTokens = new Map()
const ADMINS_FILE = path.join(__dirname, 'admins.json')

function loadAdmins() {
  try {
    if (fs.existsSync(ADMINS_FILE)) return JSON.parse(fs.readFileSync(ADMINS_FILE, 'utf8'))
  } catch (e) {}
  return []
}

function saveAdmins(admins) {
  fs.writeFileSync(ADMINS_FILE, JSON.stringify(admins, null, 2), 'utf8')
}

function hashPassword(password, salt) {
  if (!salt) salt = crypto.randomBytes(16).toString('hex')
  const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex')
  return { salt, hash }
}

function generateToken() {
  return crypto.randomBytes(32).toString('hex')
}

// 初始化默认管理员
function initDefaultAdmin() {
  let admins = loadAdmins()
  const existing = admins.find(a => a.username === 'admin')
  if (!existing) {
    const { salt, hash } = hashPassword('admin123')
    admins.push({ username: 'admin', password: hash, salt })
    saveAdmins(admins)
    console.log('✅ 已创建默认管理员账号  用户名: admin  密码: admin123')
  } else {
    console.log('✅ 管理员账号已就绪')
  }
}

// 登录
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body
  if (!username || !password) return res.json({ success: false, error: '用户名和密码不能为空' })

  const admins = loadAdmins()
  const user = admins.find(a => a.username === username)
  if (!user) return res.json({ success: false, error: '用户名或密码错误' })

  const { hash } = hashPassword(password, user.salt)
  if (hash !== user.password) return res.json({ success: false, error: '用户名或密码错误' })

  const token = generateToken()
  activeTokens.set(token, { username: user.username, loginTime: Date.now() })
  res.json({ success: true, token, username: user.username })
})

// 登出
app.post('/api/auth/logout', (req, res) => {
  const token = (req.headers.authorization || '').replace('Bearer ', '')
  if (token) activeTokens.delete(token)
  res.json({ success: true })
})

// 验证token
app.get('/api/auth/check', (req, res) => {
  const token = (req.headers.authorization || '').replace('Bearer ', '')
  const session = activeTokens.get(token)
  if (session) {
    res.json({ success: true, username: session.username })
  } else {
    res.json({ success: false })
  }
})

// 鉴权中间件：保护所有 /api/ 路由（auth路由除外）
app.use('/api', (req, res, next) => {
  if (req.path.startsWith('/auth/')) return next()
  const token = (req.headers.authorization || '').replace('Bearer ', '')
  if (!token || !activeTokens.has(token)) {
    return res.status(401).json({ success: false, error: '未登录或登录已过期' })
  }
  next()
})

// ===== API 路由 =====

function safeQueryData(obj) {
  // JSON.stringify 已经会正确转义 \n \r \t " \ 等字符
  // 但 \u2028 和 \u2029 在 JSON 中合法，却在 JS 中是行终止符
  // 云数据库 query 会被当作 JS 代码解析，所以必须处理这两个字符
  const str = JSON.stringify(obj, (key, val) => {
    if (typeof val === 'string') {
      return val.replace(/[\u2028\u2029]/g, ' ')
    }
    return val
  })
  // JSON.stringify 输出的字符串中，\u2028/\u2029 已被替换为空格
  // 但还需要确保 JSON 字符串在 JS 上下文中安全
  // 将 JSON 中的 \u2028 \u2029 替换为 Unicode 转义序列
  return str
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

function bd09ToGcj02(bdLat, bdLng) {
  const PI = Math.PI
  const x = bdLng - 0.0065
  const y = bdLat - 0.006
  const z = Math.sqrt(x * x + y * y) - 0.00002 * Math.sin(y * PI * 3000.0 / 180.0)
  const theta = Math.atan2(y, x) - 0.000003 * Math.cos(x * PI * 3000.0 / 180.0)
  return {
    latitude: z * Math.sin(theta),
    longitude: z * Math.cos(theta)
  }
}

// 获取景点列表
app.get('/api/spots', async (req, res) => {
  try {
    const result = await callWxApi('/tcb/databasequery', {
      env: ENV_ID,
      query: 'db.collection("spots").limit(100).orderBy("createTime","desc").get()'
    })
    if (result.errcode === 0) {
      const spots = (result.data || []).map(s => JSON.parse(s))
      res.json({ success: true, data: spots })
    } else {
      res.json({ success: false, error: result.errmsg })
    }
  } catch (err) {
    res.json({ success: false, error: err.message })
  }
})

// 坐标转换接口
app.post('/api/convert-coords', (req, res) => {
  const { latitude, longitude, from } = req.body
  if (from === 'bd09') {
    const result = bd09ToGcj02(latitude, longitude)
    res.json({ success: true, ...result })
  } else {
    res.json({ success: true, latitude, longitude })
  }
})

// 添加景点
app.post('/api/spots', async (req, res) => {
  try {
    const d = req.body
    if (d._coordSystem === 'bd09' && d.latitude && d.longitude) {
      const converted = bd09ToGcj02(d.latitude, d.longitude)
      d.latitude = Math.round(converted.latitude * 1e6) / 1e6
      d.longitude = Math.round(converted.longitude * 1e6) / 1e6
    }
    delete d._coordSystem
    const dataJson = safeQueryData(d)
    const dataStr = dataJson.slice(0, -1) + ',"createTime":db.serverDate(),"updateTime":db.serverDate()}'
    const query = `db.collection("spots").add({data:${dataStr}})`
    console.log('[ADD] query length:', query.length)
    const result = await callWxApi('/tcb/databaseadd', { env: ENV_ID, query })
    if (result.errcode === 0) {
      res.json({ success: true, id: result.id_list ? result.id_list[0] : null })
    } else {
      console.error('[ADD] error:', result.errmsg)
      res.json({ success: false, error: result.errmsg })
    }
  } catch (err) {
    res.json({ success: false, error: err.message })
  }
})

// 更新景点
app.put('/api/spots/:id', async (req, res) => {
  try {
    const d = req.body
    const id = req.params.id
    if (d._coordSystem === 'bd09' && d.latitude && d.longitude) {
      const converted = bd09ToGcj02(d.latitude, d.longitude)
      d.latitude = Math.round(converted.latitude * 1e6) / 1e6
      d.longitude = Math.round(converted.longitude * 1e6) / 1e6
    }
    delete d._coordSystem
    const dataJson = safeQueryData(d)
    const dataStr = dataJson.slice(0, -1) + ',"updateTime":db.serverDate()}'
    const query = `db.collection("spots").doc("${id}").update({data:${dataStr}})`
    console.log('[UPDATE] query length:', query.length)
    const result = await callWxApi('/tcb/databaseupdate', { env: ENV_ID, query })
    if (result.errcode === 0) {
      res.json({ success: true })
    } else {
      console.error('[UPDATE] error:', result.errmsg)
      res.json({ success: false, error: result.errmsg })
    }
  } catch (err) {
    res.json({ success: false, error: err.message })
  }
})

// 删除景点
app.delete('/api/spots/:id', async (req, res) => {
  try {
    const id = req.params.id
    const query = `db.collection("spots").doc("${id}").remove()`
    const result = await callWxApi('/tcb/databasedelete', { env: ENV_ID, query })
    if (result.errcode === 0) {
      res.json({ success: true })
    } else {
      res.json({ success: false, error: result.errmsg })
    }
  } catch (err) {
    res.json({ success: false, error: err.message })
  }
})

// 文件上传
const upload = multer({ dest: path.join(__dirname, '.uploads') })
app.post('/api/upload', upload.single('file'), async (req, res) => {
  if (!req.file) return res.json({ success: false, error: '无文件' })

  try {
    const folder = req.body.folder || 'uploads'
    const ext = path.extname(req.file.originalname) || ''
    const cloudPath = `${folder}/${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`

    const info = await callWxApi('/tcb/uploadfile', { env: ENV_ID, path: cloudPath })
    if (info.errcode !== 0) throw new Error(info.errmsg)

    const FormData = require('form-data')
    const form = new FormData()
    form.append('key', cloudPath)
    form.append('Signature', info.authorization)
    form.append('x-cos-security-token', info.token)
    form.append('x-cos-meta-fileid', info.cos_file_id)
    form.append('file', fs.createReadStream(req.file.path), { filename: `file${ext}` })

    await new Promise((resolve, reject) => {
      form.submit(info.url, (err, uploadRes) => {
        if (err) return reject(err)
        let body = ''
        uploadRes.on('data', c => body += c)
        uploadRes.on('end', () => {
          uploadRes.statusCode < 300 ? resolve(body) : reject(new Error(`COS上传失败: ${uploadRes.statusCode} ${body}`))
        })
        uploadRes.resume()
      })
    })

    fs.unlinkSync(req.file.path)
    res.json({ success: true, fileID: info.file_id })
  } catch (err) {
    try { fs.unlinkSync(req.file.path) } catch (e) {}
    res.json({ success: false, error: err.message })
  }
})

// 获取文件临时URL
app.post('/api/file-url', async (req, res) => {
  try {
    const { fileList } = req.body
    if (!fileList || !fileList.length) return res.json({ success: true, data: [] })
    const result = await callWxApi('/tcb/batchdownloadfile', {
      env: ENV_ID,
      file_list: fileList.map(id => ({ fileid: id, max_age: 7200 }))
    })
    if (result.errcode === 0) {
      res.json({ success: true, data: result.file_list })
    } else {
      res.json({ success: false, error: result.errmsg })
    }
  } catch (err) {
    res.json({ success: false, error: err.message })
  }
})

// 重命名分类（批量更新所有景点的分类名）
app.put('/api/categories/rename', async (req, res) => {
  try {
    const { oldName, newName } = req.body
    const query = `db.collection("spots").where({category:"${oldName}"}).update({data:{"category":"${newName}","updateTime":db.serverDate()}})`
    const result = await callWxApi('/tcb/databaseupdate', { env: ENV_ID, query })
    if (result.errcode === 0) {
      res.json({ success: true, modified: result.modified })
    } else {
      res.json({ success: false, error: result.errmsg })
    }
  } catch (err) {
    res.json({ success: false, error: err.message })
  }
})

// 获取系统设置
app.get('/api/settings', async (req, res) => {
  try {
    const result = await callWxApi('/tcb/databasequery', {
      env: ENV_ID,
      query: 'db.collection("settings").where({type:"system"}).limit(1).get()'
    })
    if (result.errcode === 0 && result.data && result.data.length > 0) {
      res.json({ success: true, data: JSON.parse(result.data[0]) })
    } else {
      res.json({ success: true, data: null })
    }
  } catch (err) {
    res.json({ success: false, error: err.message })
  }
})

// 保存系统设置
app.put('/api/settings', async (req, res) => {
  try {
    const d = req.body
    const fields = Object.entries(d).map(([k, v]) => `"${k}":${JSON.stringify(v)}`).join(',')

    const checkResult = await callWxApi('/tcb/databasequery', {
      env: ENV_ID,
      query: 'db.collection("settings").where({type:"system"}).limit(1).get()'
    })

    if (checkResult.errcode === 0 && checkResult.data && checkResult.data.length > 0) {
      const query = `db.collection("settings").where({type:"system"}).update({data:{${fields},"updateTime":db.serverDate()}})`
      const result = await callWxApi('/tcb/databaseupdate', { env: ENV_ID, query })
      res.json({ success: result.errcode === 0 })
    } else {
      const query = `db.collection("settings").add({data:{"type":"system",${fields},"createTime":db.serverDate(),"updateTime":db.serverDate()}})`
      const result = await callWxApi('/tcb/databaseadd', { env: ENV_ID, query })
      res.json({ success: result.errcode === 0 })
    }
  } catch (err) {
    res.json({ success: false, error: err.message })
  }
})

// 静态文件
app.use(express.static(__dirname))

// 启动
app.listen(PORT, async () => {
  console.log(`\n校园导航管理后台: http://localhost:${PORT}`)
  if (!APP_SECRET) {
    console.log('\n⚠️  请在 server.js 第12行填入 APP_SECRET')
    console.log('获取方式: 微信公众平台(mp.weixin.qq.com) → 开发管理 → 开发设置 → AppSecret\n')
    return
  }
  try {
    await getAccessToken()
    console.log('✅ 连接成功')
    initDefaultAdmin()
  } catch (err) {
    console.error('❌ 连接失败:', err.message, '\n')
  }
})
