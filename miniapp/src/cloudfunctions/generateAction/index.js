const cloud = require('wx-server-sdk')
const axios = require('axios')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

const DASHSCOPE_API_KEY = process.env.DASHSCOPE_API_KEY || ''
const VIDEO_MODEL = 'wan2.6-i2v-flash'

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
  if (job.status !== 'awaiting_confirm') return { code: 2, message: '请先生成并确认参考图', data: null }
  if (!DASHSCOPE_API_KEY) return { code: 3, message: '服务未配置 AI 密钥', data: null }

  const actionRes = await db.collection('actions').doc(job.actionId).get().catch(() => null)
  const action = actionRes && actionRes.data
  const cost = (action && action.costCredits) || job.costCredits || 20

  const balance = await deductCredits(OPENID, cost, `生成动作 · ${job.actionName}`)
  if (balance == null) return { code: 4, message: '积分不足，请先充值或获取积分', data: null }

  await jobs.doc(jobId).update({ data: { status: 'generating_video', progress: 5, error: '', updatedAt: Date.now() } })

  try {
    const tmp = await cloud.getTempFileURL({ fileList: [job.refImage] })
    const refUrl = tmp.fileList[0] && tmp.fileList[0].tempFileURL

    const prompt = job.videoPrompt || '循环的、节奏平稳的宠物动作，首尾帧匹配，主体完整不出画'

    const resp = await axios.post(
      'https://dashscope.aliyuncs.com/api/v1/services/aigc/video-generation/video-synthesis',
      {
        model: VIDEO_MODEL,
        input: { img_url: refUrl, prompt },
        parameters: {
          resolution: '720P',
          duration: job.duration || 8,
          audio: false,
          prompt_extend: false,
        },
      },
      {
        headers: {
          Authorization: `Bearer ${DASHSCOPE_API_KEY}`,
          'Content-Type': 'application/json',
          'X-DashScope-Async': 'enable',
        },
        timeout: 60000,
      },
    )

    const taskId = resp.data && resp.data.output && resp.data.output.task_id
    if (!taskId) throw new Error('AI 未返回任务 ID')

    await jobs.doc(jobId).update({
      data: { taskId, status: 'generating_video', progress: 10, costCredits: cost, updatedAt: Date.now() },
    })

    const latest = await jobs.doc(jobId).get()
    const j = latest.data
    return { code: 0, message: 'ok', data: { ...j, id: j._id } }
  } catch (e) {
    await refundCredits(OPENID, cost, `生成动作失败退回 · ${job.actionName}`)
    await jobs.doc(jobId).update({
      data: { status: 'failed', error: (e && e.message) || '生成失败', updatedAt: Date.now() },
    })
    return { code: 5, message: (e && e.message) || '生成失败', data: null }
  }
}
