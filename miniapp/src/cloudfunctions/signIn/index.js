const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

function dayKey(t = Date.now()) {
  const d = new Date(t + 8 * 3600 * 1000)
  return `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}`
}

exports.main = async () => {
  const { OPENID } = cloud.getWXContext()
  const today = dayKey()
  const yesterday = dayKey(Date.now() - 86400000)
  const users = db.collection('users')

  const res = await users.where({ _openid: OPENID }).limit(1).get()
  if (!res.data.length) return { code: 404, message: '用户不存在，请先登录', data: null }

  const user = res.data[0]
  if (user.lastSignDate === today) {
    return { code: 1, message: '今天已经签到啦，明天再来～', data: null }
  }

  const streak = user.lastSignDate === yesterday ? (user.signStreak || 0) + 1 : 1
  // 连续签到第 7 天额外奖励 2 积分
  const gained = streak % 7 === 0 ? 3 : 1

  await users.doc(user._id).update({
    data: { credits: _.inc(gained), lastSignDate: today, signStreak: streak },
  })

  const after = await users.doc(user._id).get()
  const balance = after.data.credits

  await db.collection('ledger').add({
    data: {
      _openid: OPENID,
      type: 'sign',
      delta: gained,
      balance,
      title: `每日签到（连续 ${streak} 天）`,
      createdAt: Date.now(),
    },
  })

  return { code: 0, message: 'ok', data: { credits: balance, streak, gained } }
}
