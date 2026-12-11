const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

/**
 * 动作目录
 * 数据来源：云数据库 `actions` 集合（在控制台新增/修改动作，前端无需改动）
 * 新增动作后，在该集合里写入提示词（prompt / referencePrompt）即可上线
 */
exports.main = async (event) => {
  const { species } = event || {}
  const where = { enabled: true }
  if (species) where.species = species

  const res = await db.collection('actions').where(where).orderBy('sort', 'asc').limit(100).get()

  // 隐藏后台提示词字段，不下发给前端
  const data = res.data.map((it) => {
    const { prompt, referencePrompt, ...rest } = it
    return rest
  })

  return { code: 0, message: 'ok', data }
}
