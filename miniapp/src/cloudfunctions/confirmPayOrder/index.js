const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

/**
 * 支付成功确认（幂等到账）
 *
 * 前端在 wx.requestVirtualPayment 成功回调后调用本函数。
 * 生产环境请同时接入微信虚拟支付的「服务端发货回调 / 订单查询」做二次校验，
 * 避免仅依赖客户端上报。
 */
exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext()
  const { orderId } = event || {}
  if (!orderId) return { code: 1, message: '缺少订单号', data: null }

  const orders = db.collection('orders')
  const cur = await orders.doc(orderId).get().catch(() => null)
  const order = cur && cur.data
  if (!order || order._openid !== OPENID) return { code: 1, message: '订单不存在', data: null }

  if (order.status === 'paid') {
    return { code: 0, message: 'ok', data: { orderId, alreadyPaid: true } }
  }

  await orders.doc(orderId).update({ data: { status: 'paid', paidAt: Date.now() } })

  const users = db.collection('users')
  const us = await users.where({ _openid: OPENID }).limit(1).get()
  if (!us.data.length) return { code: 2, message: '用户不存在', data: null }

  await users.doc(us.data[0]._id).update({ data: { credits: _.inc(order.credits) } })
  const after = await users.doc(us.data[0]._id).get()

  await db.collection('ledger').add({
    data: {
      _openid: OPENID,
      type: 'recharge',
      delta: order.credits,
      balance: after.data.credits,
      title: `购买积分 ¥${order.priceYuan}`,
      createdAt: Date.now(),
    },
  })

  return { code: 0, message: 'ok', data: { orderId, credits: after.data.credits } }
}
