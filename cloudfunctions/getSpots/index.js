const cloud = require('wx-server-sdk')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const MAX_LIMIT = 100

exports.main = async (event, context) => {
  const { category, keyword, hotOnly, limit, skip } = event

  try {
    let query = db.collection('spots')
    const conditions = []

    if (category && category !== '全部') {
      conditions.push({ category: category })
    }

    if (keyword) {
      conditions.push(db.RegExp({
        regexp: keyword,
        options: 'i'
      }))
    }

    if (hotOnly) {
      conditions.push({ isHot: true })
    }

    if (conditions.length > 0) {
      if (conditions.length === 1) {
        if (keyword) {
          query = query.where({
            name: db.RegExp({ regexp: keyword, options: 'i' })
          })
        } else {
          query = query.where(conditions[0])
        }
      } else {
        const whereObj = {}
        if (category && category !== '全部') {
          whereObj.category = category
        }
        if (keyword) {
          whereObj.name = db.RegExp({ regexp: keyword, options: 'i' })
        }
        if (hotOnly) {
          whereObj.isHot = true
        }
        query = query.where(whereObj)
      }
    }

    const countResult = await query.count()
    const total = countResult.total

    const result = await query
      .skip(skip || 0)
      .limit(limit || MAX_LIMIT)
      .orderBy('createTime', 'desc')
      .get()

    return {
      success: true,
      data: result.data,
      total: total
    }
  } catch (err) {
    return {
      success: false,
      error: err
    }
  }
}
