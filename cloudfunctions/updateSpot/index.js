const cloud = require('wx-server-sdk')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()

exports.main = async (event, context) => {
  const { id, ...updateData } = event

  try {
    const result = await db.collection('spots').doc(id).update({
      data: {
        ...updateData,
        updateTime: db.serverDate()
      }
    })

    return {
      success: true,
      data: result
    }
  } catch (err) {
    return {
      success: false,
      error: err
    }
  }
}
