const cloud = require('wx-server-sdk')
const axios = require('axios')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

const DASHSCOPE_API_KEY = process.env.DASHSCOPE_API_KEY || ''
const IMAGE_MODEL = 'wan2.6-image'
const IMAGE_SIZE = '1280*1280'

/** 从任意层级结构中找出第一个图片地址 */
function findUrl(obj) {
  if (!obj) return ''
  if (typeof obj === 'string') return /^https?:\/\//.test(obj) ? obj : ''
  if (Array.isArray(obj)) {
    for (const it of obj) {
      const u = findUrl(it)
      if (u) return u
    }
  } else if (typeof obj === 'object') {
    for (const k of Object.keys(obj)) {
      const u = findUrl(obj[k])
      if (u) return u
    }
  }
  return ''
}

/** 原子扣费，余额不足返回 null */
async function deductCredits(openid, cost, title) {
  const users = db.collection('users')
  const r = await users.where({ _openid: openid, credits: _.gte(cost) }).update({ data: { credits: _.inc(-cost) } })
  if (!r.stats || !r.stats.updated) return null
  const us = await users.where({ _openid: openid }).limit(1).get()
  const balance = us.data[0].credits
  await db.collection('ledger').add({
    data: { _openid: openid, type: 'consume', delta: -cost, balance, title, createdAt: Date.now() },
  })
  return balance
}

async function refundCredits(openid, cost, title) {
  const users = db.collection('users')
  await users.where({ _openid: openid }).update({ data: { credits: _.inc(cost) } })
  const us = await users.where({ _openid: openid }).limit(1).get()
  await db.collection('ledger').add({
    data: {
      _openid: openid,
      type: 'refund',
      delta: cost,
      balance: us.data[0].credits,
      title,
      createdAt: Date.now(),
    },
  })
}

exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext()
  const { jobId } = event || {}
  if (!jobId) return { code: 1, message: '缺少任务参数', data: null }

  const jobs = db.collection('jobs')
  const jobRes = await jobs.doc(jobId).get().catch(() => null)
  const job = jobRes && jobRes.data
  if (!job || job._openid !== OPENID) return { code: 1, message: '任务不存在', data: null }
  if (!DASHSCOPE_API_KEY) return { code: 2, message: '服务未配置 AI 密钥', data: null }

  const actionRes = await db.collection('actions').doc(job.actionId).get().catch(() => null)
  const action = actionRes && actionRes.data
  const cost = (action && action.referencePrompt ? action.refCostCredits : 1) || 1

  const balance = await deductCredits(OPENID, cost, `生成参考图 · ${job.actionName}`)
  if (balance == null) return { code: 3, message: '积分不足，请先充值或签到获取积分', data: null }

  await jobs.doc(jobId).update({ data: { status: 'generating_ref', progress: 10, error: '', updatedAt: Date.now() } })

  try {
    // 源图临时地址
    const tmp = await cloud.getTempFileURL({ fileList: [job.sourceImage] })
    const sourceUrl = tmp.fileList[0] && tmp.fileList[0].tempFileURL

    const refPrompt =
      job.refPrompt ||
      '将图中的宠物保持形象完全一致，放置到纯绿色（chroma key green #00FF00）背景前，主体完整居中，四周至少留出 15% 的绿色边距，不得裁切肢体'

    const resp = await axios.post(
      'https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation',
      {
        model: IMAGE_MODEL,
        input: {
          messages: [
            { role: 'user', content: [{ image: sourceUrl }, { text: refPrompt }] },
          ],
        },
        parameters: { size: IMAGE_SIZE, n: 1, watermark: false },
      },
      {
        headers: { Authorization: `Bearer ${DASHSCOPE_API_KEY}`, 'Content-Type': 'application/json' },
        timeout: 120000,
      },
    )

    const outUrl = findUrl(resp.data && resp.data.output)
    if (!outUrl) throw new Error('AI 未返回图片结果')

    // 下载并转存到云存储
    const img = await axios.get(outUrl, { responseType: 'arraybuffer', timeout: 120000 })
    const upload = await cloud.uploadFile({
      cloudPath: `refs/${jobId}-${Date.now()}.png`,
      fileContent: Buffer.from(img.data),
    })

    await jobs.doc(jobId).update({
      data: { refImage: upload.fileID, status: 'awaiting_confirm', progress: 100, updatedAt: Date.now() },
    })

    const latest = await jobs.doc(jobId).get()
    const j = latest.data
    return { code: 0, message: 'ok', data: { ...j, id: j._id } }
  } catch (e) {
    await refundCredits(OPENID, cost, `生成参考图失败退回 · ${job.actionName}`)
    await jobs.doc(jobId).update({
      data: { status: 'failed', error: (e && e.message) || '生成失败', updatedAt: Date.now() },
    })
    return { code: 4, message: (e && e.message) || '生成失败', data: null }
  }
}
