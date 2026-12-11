const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async () => {
  const { OPENID } = cloud.getWXContext()
  const res = await db
    .collection('ledger')
    .where({ _openid: OPENID })
    .orderBy('createdAt', 'desc')
    .limit(100)
    .get()

  const data = res.data.map((it) => ({
    id: it._id,
    type: it.type,
    delta: it.delta,
    balance: it.balance,
    title: it.title,
    createdAt: it.createdAt,
  }))

  return { code: 0, message: 'ok', data }
}
