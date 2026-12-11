const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

/** 每日广告奖励上限（次） */
const AD_DAILY_LIMIT = 5
/** 每次奖励积分 */
const AD_REWARD = 2

function dayKey(t = Date.now()) {
  const d = new Date(t + 8 * 3600 * 1000)
  return `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}`
}

exports.main = async () => {
  const { OPENID } = cloud.getWXContext()
  const today = dayKey()
  const users = db.collection('users')

  const res = await users.where({ _openid: OPENID }).limit(1).get()
  if (!res.data.length) return { code: 404, message: '用户不存在，请先登录', data: null }

  const user = res.data[0]
  const count = user.adRewardDate === today ? user.adRewardCount || 0 : 0
  if (count >= AD_DAILY_LIMIT) {
    return { code: 1, message: '今日广告奖励次数已用完，明天再来～', data: null }
  }

  await users.doc(user._id).update({
    data: { credits: _.inc(AD_REWARD), adRewardDate: today, adRewardCount: count + 1 },
  })

  const after = await users.doc(user._id).get()
  const balance = after.data.credits

  await db.collection('ledger').add({
    data: {
      _openid: OPENID,
      type: 'ad',
      delta: AD_REWARD,
      balance,
      title: '观看广告奖励',
      createdAt: Date.now(),
    },
  })

  return {
    code: 0,
    message: 'ok',
    data: { credits: balance, gained: AD_REWARD, remainToday: AD_DAILY_LIMIT - (count + 1) },
  }
}
