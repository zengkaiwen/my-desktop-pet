const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

function shape(it, openid) {
  // 前端不展示绿幕图以外的后台字段
  return {
    id: it._id,
    actionId: it.actionId,
    actionName: it.actionName,
    species: it.species,
    status: it.status,
    progress: it.progress || 0,
    sourceImage: it.sourceImage,
    refImage: it.refImage,
    outputVideo: it.outputVideo,
    downloadUrl: it.downloadUrl,
    downloadName: it.downloadName,
    costCredits: it.costCredits || 0,
    error: it.error || '',
    createdAt: it.createdAt,
    updatedAt: it.updatedAt,
  }
}

exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext()
  const { jobId } = event || {}
  const jobs = db.collection('jobs')

  if (jobId) {
    const res = await jobs.doc(jobId).get().catch(() => null)
    const job = res && res.data
    if (!job || job._openid !== OPENID) return { code: 0, message: 'ok', data: [] }
    return { code: 0, message: 'ok', data: [shape(job, OPENID)] }
  }

  const res = await jobs
    .where({ _openid: OPENID })
    .orderBy('createdAt', 'desc')
    .limit(50)
    .get()

  return { code: 0, message: 'ok', data: res.data.map((it) => shape(it, OPENID)) }
}
