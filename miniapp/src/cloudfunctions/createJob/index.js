const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext()
  const { actionId, sourceImage } = event || {}
  if (!actionId || !sourceImage) {
    return { code: 1, message: '缺少动作或照片参数', data: null }
  }

  const actionRes = await db.collection('actions').doc(actionId).get().catch(() => null)
  const action = actionRes && actionRes.data
  if (!action || action.enabled === false) {
    return { code: 1, message: '动作不存在或已下架', data: null }
  }

  const now = Date.now()
  const job = {
    _openid: OPENID,
    actionId,
    actionName: action.name,
    species: action.species,
    status: 'queued',
    progress: 0,
    sourceImage,
    refImage: '',
    refPrompt: action.referencePrompt || '',
    videoPrompt: action.prompt || '',
    duration: action.duration || 8,
    outputVideo: '',
    downloadUrl: '',
    downloadName: '',
    costCredits: action.costCredits || 0,
    error: '',
    taskId: '',
    createdAt: now,
    updatedAt: now,
  }

  const added = await db.collection('jobs').add({ data: job })
  return { code: 0, message: 'ok', data: { ...job, id: added._id, _id: added._id } }
}
