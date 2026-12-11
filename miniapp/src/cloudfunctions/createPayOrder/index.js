const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

/**
 * 创建虚拟支付订单
 *
 * 说明：
 * - 本函数负责「下单」与「订单落库」，返回 orderId 供前端发起 wx.requestVirtualPayment。
 * - 微信虚拟支付的签名（signData）需要商户在微信支付商户平台开通「虚拟支付」后，
 *   使用 AppKey + session_key 按官方文档生成；请将签名逻辑接入此处后再上线。
 * - 若配置了环境变量 ALLOW_MOCK_PAY=true（用于自测/预览），下单即视为支付成功并直接到账。
 */
exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext()
  const { planId } = event || {}
  if (!planId) return { code: 1, message: '缺少套餐参数', data: null }

  const planRes = await db.collection('plans').doc(planId).get().catch(() => null)
  const plan = planRes && planRes.data
  if (!plan || plan.enabled === false) return { code: 1, message: '套餐不存在', data: null }

  const now = Date.now()
  const order = {
    _openid: OPENID,
    planId,
    priceYuan: plan.priceYuan,
    credits: (plan.credits || 0) + (plan.bonus || 0),
    status: 'created',
    outTradeNo: `AP${now}${Math.floor(Math.random() * 1000)}`,
    createdAt: now,
    paidAt: 0,
  }
  const added = await db.collection('orders').add({ data: order })

  if (process.env.ALLOW_MOCK_PAY === 'true') {
    await settle(OPENID, added._id, order)
    return { code: 0, message: 'ok', data: { orderId: added._id, mockPaid: true } }
  }

  // 真实环境：前端拿到 orderId 后调用 wx.requestVirtualPayment
  // signData / paySig 需按官方文档生成并回填
  return {
    code: 0,
    message: 'ok',
    data: {
      orderId: added._id,
      mockPaid: false,
      priceYuan: plan.priceYuan,
      signData: null,
    },
  }
}

/** 幂等到账：同一订单只发放一次 */
async function settle(openid, orderId, order) {
  const orders = db.collection('orders')
  const cur = await orders.doc(orderId).get()
  if (!cur.data || cur.data.status === 'paid') return

  await orders.doc(orderId).update({ data: { status: 'paid', paidAt: Date.now() } })

  const users = db.collection('users')
  const us = await users.where({ _openid: openid }).limit(1).get()
  if (!us.data.length) return
  await users.doc(us.data[0]._id).update({ data: { credits: _.inc(order.credits) } })

  const after = await users.doc(us.data[0]._id).get()
  await db.collection('ledger').add({
    data: {
      _openid: openid,
      type: 'recharge',
      delta: order.credits,
      balance: after.data.credits,
      title: `购买积分 ¥${order.priceYuan}`,
      createdAt: Date.now(),
    },
  })
}

exports.settle = settle
