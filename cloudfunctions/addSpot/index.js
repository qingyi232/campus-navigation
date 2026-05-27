const cloud = require('wx-server-sdk')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()

exports.main = async (event, context) => {
  const { name, category, description, latitude, longitude, address, imageUrl, audioUrl, geofenceRadius, openTime, contact, isHot } = event

  try {
    const result = await db.collection('spots').add({
      data: {
        name,
        category,
        description,
        latitude,
        longitude,
        address: address || '',
        imageUrl: imageUrl || '',
        audioUrl: audioUrl || '',
        geofenceRadius: geofenceRadius || 50,
        openTime: openTime || '',
        contact: contact || '',
        isHot: isHot || false,
        createTime: db.serverDate(),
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
