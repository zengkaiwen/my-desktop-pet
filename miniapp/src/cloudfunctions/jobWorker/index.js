const cloud = require('wx-server-sdk')
const axios = require('axios')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

const DASHSCOPE_API_KEY = process.env.DASHSCOPE_API_KEY || ''
/**
 * 抠像 + 循环裁切 + 打包服务地址（可选）
 * 云函数无法执行 ffmpeg，因此把「绿幕抠像 / 循环裁切 / 生成 .pack.zip」交给外部服务：
 *   POST {PACK_SERVICE_URL}
 *   body: { jobId, videoUrl, actionId, actionName, fps, size, duration }
 *   resp: { ok: true, downloadUrl: 'https://.../xxx.pack.zip', fileName: 'xxx.pack.zip' }
 * 该服务可复用本仓库的 scripts/keyout.sh + scripts/loopcut.py 实现。
 */
const PACK_SERVICE_URL = process.env.PACK_SERVICE_URL || ''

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

exports.main = async () => {
  if (!DASHSCOPE_API_KEY) return { code: 2, message: '未配置 AI 密钥' }

  const jobs = db.collection('jobs')
  const res = await jobs.where({ status: 'generating_video', taskId: _.neq('') }).limit(20).get()

  let handled = 0
  for (const job of res.data) {
    try {
      const taskRes = await axios.get(`https://dashscope.aliyuncs.com/api/v1/tasks/${job.taskId}`, {
        headers: { Authorization: `Bearer ${DASHSCOPE_API_KEY}` },
        timeout: 30000,
      })
      const output = (taskRes.data && taskRes.data.output) || {}
      const status = output.task_status

      if (status === 'RUNNING' || status === 'PENDING') {
        await jobs.doc(job._id).update({ data: { progress: Math.min(85, (job.progress || 10) + 8), updatedAt: Date.now() } })
        continue
      }

      if (status !== 'SUCCEEDED') {
        throw new Error((output && output.message) || '视频生成失败')
      }

      const videoUrl = output.video_url
      if (!videoUrl) throw new Error('未获取到视频地址')

      await jobs.doc(job._id).update({ data: { status: 'packaging', progress: 90, updatedAt: Date.now() } })

      let downloadUrl = ''
      let fileName = `${job.actionId}-${job._id}.pack.zip`

      if (PACK_SERVICE_URL) {
        const packRes = await axios.post(
          PACK_SERVICE_URL,
          {
            jobId: job._id,
            videoUrl,
            actionId: job.actionId,
            actionName: job.actionName,
            fps: 30,
            size: '720x720',
            duration: job.duration || 8,
          },
          { timeout: 300000 },
        )
        if (packRes.data && packRes.data.ok) {
          downloadUrl = packRes.data.downloadUrl || ''
          fileName = packRes.data.fileName || fileName
        }
      }

      if (!downloadUrl) {
        // 未配置打包服务：先把原始视频转存到云存储，保证流程可闭环
        const vid = await axios.get(videoUrl, { responseType: 'arraybuffer', timeout: 120000 })
        const up = await cloud.uploadFile({
          cloudPath: `outputs/${job._id}.mp4`,
          fileContent: Buffer.from(vid.data),
        })
        const tmp = await cloud.getTempFileURL({ fileList: [{ fileID: up.fileID, maxAge: 7 * 24 * 3600 }] })
        downloadUrl = (tmp.fileList[0] && tmp.fileList[0].tempFileURL) || ''
        fileName = `${job.actionId}-${job._id}.mp4`
      }

      await jobs.doc(job._id).update({
        data: {
          status: 'success',
          progress: 100,
          outputVideo: videoUrl,
          downloadUrl,
          downloadName: fileName,
          updatedAt: Date.now(),
        },
      })
      handled++
    } catch (e) {
      await refundCredits(job._openid, job.costCredits || 0, `生成动作失败退回 · ${job.actionName}`)
      await jobs.doc(job._id).update({
        data: { status: 'failed', error: (e && e.message) || '生成失败', updatedAt: Date.now() },
      })
    }
  }

  return { code: 0, message: 'ok', data: { handled, total: res.data.length } }
}
