const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

const AD_DAILY_LIMIT = 5

/** 云函数运行在 UTC，这里统一换算成东八区日期 */
function dayKey(t = Date.now()) {
  const d = new Date(t + 8 * 3600 * 1000)
  return `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}`
}

exports.main = async () => {
  const { OPENID } = cloud.getWXContext()
  const users = db.collection('users')

  const res = await users.where({ _openid: OPENID }).limit(1).get()
  if (!res.data.length) {
    return { code: 404, message: '用户不存在，请先登录', data: null }
  }

  const user = res.data[0]
  const today = dayKey()

  // 跨天重置广告计数
  const patch = {}
  if (user.adRewardDate !== today && user.adRewardCount) {
    patch.adRewardDate = today
    patch.adRewardCount = 0
  }
  if (Object.keys(patch).length) {
    await users.doc(user._id).update({ data: patch })
  }

  return {
    code: 0,
    message: 'ok',
    data: {
      openid: user._openid,
      nickname: user.nickname || '微信用户',
      avatar: user.avatar || '',
      credits: user.credits || 0,
      heldCredits: user.heldCredits || 0,
      signedToday: user.lastSignDate === today,
      signStreak: user.signStreak || 0,
      adRewardToday: patch.adRewardCount != null ? 0 : user.adRewardCount || 0,
      adRewardLimit: AD_DAILY_LIMIT,
      createdAt: user.createdAt || 0,
    },
  }
}
