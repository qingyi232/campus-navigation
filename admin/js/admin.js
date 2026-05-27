let currentSpots = []
let editingSpotId = null
let currentPage = 'spots'
let authToken = localStorage.getItem('admin_token') || ''

function authFetch(url, options = {}) {
  if (!options.headers) options.headers = {}
  if (authToken) options.headers['Authorization'] = 'Bearer ' + authToken
  return fetch(url, options)
}

document.addEventListener('DOMContentLoaded', () => {
  initAuthListeners()
  checkAuth()
})

async function checkAuth() {
  if (!authToken) { showAuthPage(); return }
  try {
    const res = await authFetch('/api/auth/check')
    const result = await res.json()
    if (result.success) {
      showAdminPanel(result.username)
    } else {
      authToken = ''
      localStorage.removeItem('admin_token')
      showAuthPage()
    }
  } catch (err) {
    showAuthPage()
  }
}

function showAuthPage() {
  document.getElementById('auth-page').style.display = 'flex'
  document.getElementById('admin-container').style.display = 'none'
}

function showAdminPanel(username) {
  document.getElementById('auth-page').style.display = 'none'
  document.getElementById('admin-container').style.display = 'flex'
  document.getElementById('current-user').textContent = username || '管理员'
  initEventListeners()
  loadSpots()
}

function initAuthListeners() {
  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault()
    const btn = document.getElementById('login-btn')
    const errEl = document.getElementById('login-error')
    btn.disabled = true; btn.textContent = '登录中...'; errEl.textContent = ''
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: document.getElementById('login-username').value.trim(),
          password: document.getElementById('login-password').value
        })
      })
      const result = await res.json()
      if (result.success) {
        authToken = result.token
        localStorage.setItem('admin_token', authToken)
        showAdminPanel(result.username)
      } else {
        errEl.textContent = result.error || '登录失败'
      }
    } catch (err) {
      errEl.textContent = '网络错误，请检查服务是否启动'
    } finally {
      btn.disabled = false; btn.textContent = '登 录'
    }
  })
}

let _listenersInited = false
function initEventListeners() {
  if (_listenersInited) return
  _listenersInited = true

  document.getElementById('add-spot-btn').addEventListener('click', () => {
    if (currentPage === 'spots') openModal()
    else if (currentPage === 'categories') openCategoryModal()
  })
  document.querySelector('.close').addEventListener('click', closeModal)
  document.getElementById('cancel-btn').addEventListener('click', closeModal)
  document.getElementById('spot-form').addEventListener('submit', handleFormSubmit)
  document.getElementById('search-input').addEventListener('input', filterSpots)
  document.getElementById('category-filter').addEventListener('change', filterSpots)
  document.getElementById('spot-image').addEventListener('change', handleImagePreview)
  document.getElementById('spot-audio').addEventListener('change', handleAudioPreview)

  document.querySelector('.category-close').addEventListener('click', closeCategoryModal)
  document.getElementById('category-cancel-btn').addEventListener('click', closeCategoryModal)
  document.getElementById('category-form').addEventListener('submit', handleCategorySubmit)
  document.getElementById('settings-form').addEventListener('submit', handleSettingsSubmit)

  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', (e) => {
      e.preventDefault()
      document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'))
      item.classList.add('active')
      switchPage(item.dataset.page)
    })
  })

  document.getElementById('logout-btn').addEventListener('click', async () => {
    try { await authFetch('/api/auth/logout', { method: 'POST' }) } catch (e) {}
    authToken = ''
    localStorage.removeItem('admin_token')
    _listenersInited = false
    showAuthPage()
  })

  // 批量操作
  document.getElementById('select-all-checkbox').addEventListener('change', (e) => {
    document.querySelectorAll('.spot-checkbox').forEach(cb => { cb.checked = e.target.checked })
    updateBatchUI()
  })
  document.addEventListener('change', (e) => {
    if (e.target.classList.contains('spot-checkbox')) updateBatchUI()
  })
  document.getElementById('batch-delete-btn').addEventListener('click', batchDelete)
  document.getElementById('batch-hot-btn').addEventListener('click', () => batchSetHot(true))
  document.getElementById('batch-unhot-btn').addEventListener('click', () => batchSetHot(false))
  document.getElementById('batch-category-btn').addEventListener('click', batchChangeCategory)
}

async function loadSpots() {
  try {
    const res = await authFetch('/api/spots')
    const result = await res.json()
    if (result.success) {
      currentSpots = result.data || []
      await resolveFileUrls(currentSpots)
      renderSpots(currentSpots)
    } else {
      console.error('加载失败:', result.error)
      alert('加载失败: ' + result.error)
      renderSpots([])
    }
  } catch (err) {
    console.error('请求失败:', err)
    renderSpots([])
  }
}

async function resolveFileUrls(spots) {
  const fileIds = []
  spots.forEach(spot => {
    if (spot.imageUrl && spot.imageUrl.startsWith('cloud://')) fileIds.push(spot.imageUrl)
    if (spot.audioUrl && spot.audioUrl.startsWith('cloud://')) fileIds.push(spot.audioUrl)
  })
  if (fileIds.length === 0) return

  try {
    const res = await authFetch('/api/file-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileList: fileIds })
    })
    const result = await res.json()
    if (result.success && result.data) {
      const urlMap = {}
      result.data.forEach(item => {
        if (item.status === 0) urlMap[item.fileid] = item.download_url
      })
      spots.forEach(spot => {
        if (spot.imageUrl && urlMap[spot.imageUrl]) spot._imageDisplayUrl = urlMap[spot.imageUrl]
        if (spot.audioUrl && urlMap[spot.audioUrl]) spot._audioDisplayUrl = urlMap[spot.audioUrl]
      })
    }
  } catch (err) {
    console.warn('获取文件URL失败:', err)
  }
}

function renderSpots(spots) {
  const tbody = document.getElementById('spots-table-body')
  if (spots.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 40px; color: #999;">暂无数据</td></tr>'
    updateBatchUI()
    return
  }
  tbody.innerHTML = spots.map(spot => `
    <tr>
      <td><input type="checkbox" class="spot-checkbox" data-id="${spot._id}"></td>
      <td>${spot.name || ''}</td>
      <td>${spot.category || ''}</td>
      <td>${spot.address || '-'}</td>
      <td>
        <span class="badge ${spot.isHot ? 'badge-success' : 'badge-secondary'}">
          ${spot.isHot ? '是' : '否'}
        </span>
      </td>
      <td>
        <div class="action-btns">
          <button class="btn btn-sm btn-primary" onclick="editSpot('${spot._id}')">编辑</button>
          <button class="btn btn-sm btn-danger" onclick="deleteSpot('${spot._id}')">删除</button>
        </div>
      </td>
    </tr>
  `).join('')
  updateBatchUI()
}

function filterSpots() {
  const keyword = document.getElementById('search-input').value.toLowerCase()
  const category = document.getElementById('category-filter').value
  let filtered = currentSpots
  if (keyword) filtered = filtered.filter(s => (s.name || '').toLowerCase().includes(keyword))
  if (category) filtered = filtered.filter(s => s.category === category)
  renderSpots(filtered)
}

function openModal(spot = null) {
  const modal = document.getElementById('spot-modal')
  const title = document.getElementById('modal-title')
  if (spot) {
    title.textContent = '编辑景点'
    fillForm(spot)
    editingSpotId = spot._id
  } else {
    title.textContent = '添加景点'
    document.getElementById('spot-form').reset()
    document.getElementById('image-preview').innerHTML = ''
    document.getElementById('audio-preview').innerHTML = ''
    editingSpotId = null
  }
  modal.classList.add('show')
}

function closeModal() {
  document.getElementById('spot-modal').classList.remove('show')
  document.getElementById('spot-form').reset()
  document.getElementById('image-preview').innerHTML = ''
  document.getElementById('audio-preview').innerHTML = ''
  editingSpotId = null
}

function fillForm(spot) {
  document.getElementById('spot-id').value = spot._id
  document.getElementById('spot-name').value = spot.name || ''
  document.getElementById('spot-category').value = spot.category || ''
  document.getElementById('spot-coord-system').value = 'gcj02'
  document.getElementById('spot-latitude').value = spot.latitude || ''
  document.getElementById('spot-longitude').value = spot.longitude || ''
  document.getElementById('spot-address').value = spot.address || ''
  document.getElementById('spot-description').value = spot.description || ''
  document.getElementById('spot-geofence').value = spot.geofenceRadius || 50
  document.getElementById('spot-opentime').value = spot.openTime || ''
  document.getElementById('spot-contact').value = spot.contact || ''
  document.getElementById('spot-hot').checked = spot.isHot || false

  const imgUrl = spot._imageDisplayUrl || spot.imageUrl
  if (imgUrl && !imgUrl.startsWith('cloud://')) {
    document.getElementById('image-preview').innerHTML = `<img src="${imgUrl}" alt="预览">`
  } else if (imgUrl) {
    document.getElementById('image-preview').innerHTML = '<p style="color:#999;font-size:12px">图片已上传(云存储)</p>'
  }

  const audUrl = spot._audioDisplayUrl || spot.audioUrl
  if (audUrl && !audUrl.startsWith('cloud://')) {
    document.getElementById('audio-preview').innerHTML = `<audio controls src="${audUrl}"></audio>`
  } else if (audUrl) {
    document.getElementById('audio-preview').innerHTML = '<p style="color:#999;font-size:12px">音频已上传(云存储)</p>'
  }
}

async function handleFormSubmit(e) {
  e.preventDefault()
  const submitBtn = e.target.querySelector('button[type="submit"]')
  submitBtn.disabled = true
  submitBtn.textContent = '保存中...'

  try {
    const coordSystem = document.getElementById('spot-coord-system').value
    const formData = {
      name: document.getElementById('spot-name').value,
      category: document.getElementById('spot-category').value,
      latitude: parseFloat(document.getElementById('spot-latitude').value),
      longitude: parseFloat(document.getElementById('spot-longitude').value),
      address: document.getElementById('spot-address').value,
      description: document.getElementById('spot-description').value,
      geofenceRadius: parseInt(document.getElementById('spot-geofence').value) || 50,
      openTime: document.getElementById('spot-opentime').value,
      contact: document.getElementById('spot-contact').value,
      isHot: document.getElementById('spot-hot').checked,
      _coordSystem: coordSystem
    }

    const imageFile = document.getElementById('spot-image').files[0]
    if (imageFile) {
      const fileID = await uploadFile(imageFile, 'images')
      if (fileID) formData.imageUrl = fileID
    }

    const audioFile = document.getElementById('spot-audio').files[0]
    if (audioFile) {
      const fileID = await uploadFile(audioFile, 'audios')
      if (fileID) formData.audioUrl = fileID
    }

    let res
    if (editingSpotId) {
      res = await authFetch(`/api/spots/${editingSpotId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      })
    } else {
      res = await authFetch('/api/spots', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      })
    }

    const result = await res.json()
    if (result.success) {
      alert(editingSpotId ? '更新成功' : '添加成功')
      closeModal()
      loadSpots()
    } else {
      alert('保存失败: ' + result.error)
    }
  } catch (err) {
    alert('保存失败: ' + err.message)
  } finally {
    submitBtn.disabled = false
    submitBtn.textContent = '保存'
  }
}

async function uploadFile(file, folder) {
  const fd = new FormData()
  fd.append('file', file)
  fd.append('folder', folder)
  try {
    const res = await authFetch('/api/upload', { method: 'POST', body: fd })
    const result = await res.json()
    if (result.success) return result.fileID
    alert('文件上传失败: ' + result.error)
    return null
  } catch (err) {
    alert('文件上传失败: ' + err.message)
    return null
  }
}

function handleImagePreview(e) {
  const file = e.target.files[0]
  if (file) {
    const reader = new FileReader()
    reader.onload = (e) => {
      document.getElementById('image-preview').innerHTML = `<img src="${e.target.result}" alt="预览">`
    }
    reader.readAsDataURL(file)
  }
}

function handleAudioPreview(e) {
  const file = e.target.files[0]
  if (file) {
    const url = URL.createObjectURL(file)
    document.getElementById('audio-preview').innerHTML = `<audio controls src="${url}"></audio>`
  }
}

async function editSpot(id) {
  const spot = currentSpots.find(s => s._id === id)
  if (spot) openModal(spot)
}

async function deleteSpot(id) {
  if (!confirm('确定要删除这个景点吗？')) return
  try {
    const res = await authFetch(`/api/spots/${id}`, { method: 'DELETE' })
    const result = await res.json()
    if (result.success) {
      alert('删除成功')
      loadSpots()
    } else {
      alert('删除失败: ' + result.error)
    }
  } catch (err) {
    alert('删除失败: ' + err.message)
  }
}

function switchPage(page) {
  currentPage = page
  document.querySelectorAll('.page-content').forEach(p => p.classList.remove('active'))
  const pageEl = document.getElementById(`${page}-page`)
  if (pageEl) pageEl.classList.add('active')

  const titles = { spots: '景点管理', categories: '分类管理', settings: '系统设置' }
  document.getElementById('page-title').textContent = titles[page] || ''

  const addBtn = document.getElementById('add-spot-btn')
  if (page === 'spots') {
    addBtn.style.display = ''
    addBtn.textContent = '+ 添加景点'
    loadSpots()
  } else if (page === 'categories') {
    addBtn.style.display = ''
    addBtn.textContent = '+ 添加分类'
    loadCategories()
  } else {
    addBtn.style.display = 'none'
    loadSettings()
  }
}

async function loadCategories() {
  if (currentSpots.length === 0) {
    try {
      const res = await authFetch('/api/spots')
      const result = await res.json()
      if (result.success) currentSpots = result.data || []
    } catch (err) { console.error(err) }
  }
  const counts = {}
  ;['教学区', '生活区', '景点', '行政区'].forEach(c => counts[c] = 0)
  currentSpots.forEach(s => {
    const cat = s.category || '未分类'
    counts[cat] = (counts[cat] || 0) + 1
  })
  renderCategories(counts)
}

function renderCategories(counts) {
  const tbody = document.getElementById('categories-table-body')
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1])
  if (entries.length === 0) {
    tbody.innerHTML = '<tr><td colspan="3" style="text-align:center;padding:40px;color:#999;">暂无分类</td></tr>'
    return
  }
  tbody.innerHTML = entries.map(([name, count]) => `
    <tr>
      <td>${name}</td>
      <td>${count}</td>
      <td>
        <div class="action-btns">
          <button class="btn btn-sm btn-primary" onclick="editCategory('${name}')">编辑</button>
          <button class="btn btn-sm btn-danger" onclick="deleteCategory('${name}', ${count})">删除</button>
        </div>
      </td>
    </tr>
  `).join('')
}

function openCategoryModal(name) {
  document.getElementById('category-modal').classList.add('show')
  document.getElementById('category-modal-title').textContent = name ? '编辑分类' : '添加分类'
  document.getElementById('category-old-name').value = name || ''
  document.getElementById('category-name').value = name || ''
}

function closeCategoryModal() {
  document.getElementById('category-modal').classList.remove('show')
  document.getElementById('category-form').reset()
}

async function handleCategorySubmit(e) {
  e.preventDefault()
  const oldName = document.getElementById('category-old-name').value
  const newName = document.getElementById('category-name').value.trim()
  if (!newName) return

  if (oldName && oldName !== newName) {
    try {
      const res = await authFetch('/api/categories/rename', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ oldName, newName })
      })
      const result = await res.json()
      if (result.success) {
        alert('分类 "' + oldName + '" 已更名为 "' + newName + '"，更新了 ' + (result.modified || 0) + ' 个景点')
        closeCategoryModal()
        currentSpots = []
        loadCategories()
      } else {
        alert('更新失败: ' + result.error)
      }
    } catch (err) {
      alert('更新失败: ' + err.message)
    }
  } else if (!oldName) {
    alert('分类 "' + newName + '" 已添加')
    closeCategoryModal()
  } else {
    closeCategoryModal()
  }
}

function editCategory(name) {
  openCategoryModal(name)
}

async function deleteCategory(name, count) {
  if (count > 0) {
    alert('无法删除分类 "' + name + '"，该分类下还有 ' + count + ' 个景点')
    return
  }
  if (!confirm('确定要删除分类 "' + name + '" 吗？')) return
  alert('分类 "' + name + '" 已删除')
  loadCategories()
}

async function loadSettings() {
  if (currentSpots.length === 0) {
    try {
      const res = await authFetch('/api/spots')
      const result = await res.json()
      if (result.success) currentSpots = result.data || []
    } catch (err) { console.error(err) }
  }
  document.getElementById('stat-total').textContent = currentSpots.length
  document.getElementById('stat-hot').textContent = currentSpots.filter(s => s.isHot).length
  const cats = new Set(currentSpots.map(s => s.category).filter(Boolean))
  document.getElementById('stat-categories').textContent = cats.size

  try {
    const res = await authFetch('/api/settings')
    const result = await res.json()
    if (result.success && result.data) {
      const s = result.data
      if (s.mapCenterLat) document.getElementById('setting-lat').value = s.mapCenterLat
      if (s.mapCenterLng) document.getElementById('setting-lng').value = s.mapCenterLng
      if (s.defaultZoom) document.getElementById('setting-zoom').value = s.defaultZoom
      if (s.defaultGeofence) document.getElementById('setting-geofence').value = s.defaultGeofence
      if (s.schoolName) document.getElementById('setting-school').value = s.schoolName
    }
  } catch (err) {
    console.warn('加载设置失败:', err)
  }
}

async function handleSettingsSubmit(e) {
  e.preventDefault()
  const settings = {
    mapCenterLat: parseFloat(document.getElementById('setting-lat').value),
    mapCenterLng: parseFloat(document.getElementById('setting-lng').value),
    defaultZoom: parseInt(document.getElementById('setting-zoom').value),
    defaultGeofence: parseInt(document.getElementById('setting-geofence').value),
    schoolName: document.getElementById('setting-school').value
  }
  try {
    const res = await authFetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings)
    })
    const result = await res.json()
    if (result.success) {
      alert('设置已保存')
    } else {
      alert('保存失败: ' + result.error)
    }
  } catch (err) {
    alert('保存失败: ' + err.message)
  }
}

// ===== 批量操作 =====
function getSelectedIds() {
  return [...document.querySelectorAll('.spot-checkbox:checked')].map(cb => cb.dataset.id)
}

function updateBatchUI() {
  const ids = getSelectedIds()
  const bar = document.getElementById('batch-actions')
  const countEl = document.getElementById('batch-count')
  if (ids.length > 0) {
    bar.style.display = 'flex'
    countEl.textContent = `已选 ${ids.length} 项`
  } else {
    bar.style.display = 'none'
  }
}

async function batchDelete() {
  const ids = getSelectedIds()
  if (ids.length === 0) return
  if (!confirm(`确定要删除选中的 ${ids.length} 个景点吗？此操作不可撤销！`)) return

  let success = 0
  let fail = 0
  for (const id of ids) {
    try {
      const res = await authFetch(`/api/spots/${id}`, { method: 'DELETE' })
      const result = await res.json()
      if (result.success) success++
      else fail++
    } catch (e) { fail++ }
  }
  alert(`批量删除完成：成功 ${success} 个，失败 ${fail} 个`)
  loadSpots()
}

async function batchSetHot(isHot) {
  const ids = getSelectedIds()
  if (ids.length === 0) return
  const action = isHot ? '设为热门' : '取消热门'
  if (!confirm(`确定要将选中的 ${ids.length} 个景点${action}吗？`)) return

  let success = 0
  let fail = 0
  for (const id of ids) {
    try {
      const res = await authFetch(`/api/spots/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isHot })
      })
      const result = await res.json()
      if (result.success) success++
      else fail++
    } catch (e) { fail++ }
  }
  alert(`${action}完成：成功 ${success} 个，失败 ${fail} 个`)
  loadSpots()
}

async function batchChangeCategory() {
  const ids = getSelectedIds()
  if (ids.length === 0) return
  const newCat = prompt('请输入新分类名称（教学区/生活区/景点/行政区）：')
  if (!newCat || !newCat.trim()) return

  let success = 0
  let fail = 0
  for (const id of ids) {
    try {
      const res = await authFetch(`/api/spots/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category: newCat.trim() })
      })
      const result = await res.json()
      if (result.success) success++
      else fail++
    } catch (e) { fail++ }
  }
  alert(`批量修改分类完成：成功 ${success} 个，失败 ${fail} 个`)
  loadSpots()
}
