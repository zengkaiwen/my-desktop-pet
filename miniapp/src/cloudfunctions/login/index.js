const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

/** 新用户注册赠送的体验积分 */
const SIGN_UP_BONUS = 3

exports.main = async () => {
  const { OPENID } = cloud.getWXContext()
  const users = db.collection('users')

  const existed = await users.where({ _openid: OPENID }).limit(1).get()
  if (!existed.data.length) {
    const now = Date.now()
    await users.add({
      data: {
        _openid: OPENID,
        nickname: '微信用户',
        avatar: '',
        credits: SIGN_UP_BONUS,
        heldCredits: 0,
        lastSignDate: '',
        signStreak: 0,
        adRewardDate: '',
        adRewardCount: 0,
        createdAt: now,
      },
    })
    await db.collection('ledger').add({
      data: {
        _openid: OPENID,
        type: 'bonus',
        delta: SIGN_UP_BONUS,
        balance: SIGN_UP_BONUS,
        title: '新用户体验奖励',
        createdAt: now,
      },
    })
  }

  return { code: 0, message: 'ok', data: { openid: OPENID } }
}
