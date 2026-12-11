const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

/** 充值套餐：1 元 = 10 积分，可在 `plans` 集合中维护 */
exports.main = async () => {
  const res = await db.collection('plans').where({ enabled: true }).orderBy('sort', 'asc').limit(50).get()
  const data = res.data.map((it) => ({
    id: it._id,
    priceYuan: it.priceYuan,
    credits: it.credits,
    bonus: it.bonus || 0,
    tag: it.tag || '',
    hot: !!it.hot,
  }))
  return { code: 0, message: 'ok', data }
}
