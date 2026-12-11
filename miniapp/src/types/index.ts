/** 全局类型定义 */

/** 云函数统一返回结构 */
export interface ApiResp<T = unknown> {
  code: number
  message: string
  data: T
}

/** 物种 */
export type Species = 'cat' | 'dog'

/** 用户信息 */
export interface UserInfo {
  openid: string
  nickname: string
  avatar: string
  credits: number // 可用积分
  heldCredits: number // 冻结中的积分
  signedToday: boolean // 今日是否已签到
  signStreak: number // 连续签到天数
  adRewardToday: number // 今日已看广告次数
  adRewardLimit: number // 每日广告奖励上限
  createdAt: number
}

/** 动作目录条目（后台在云数据库中维护） */
export interface ActionItem {
  id: string
  species: Species
  name: string // 中文名
  desc: string // 一句话描述
  cover: string // 示例封面图
  preview: string // 示例动图/视频预览（可选）
  refCostCredits: number // 生成参考图消耗积分
  costCredits: number // 生成动作消耗积分
  duration: number // 动作视频时长（秒）
  tags: string[]
  enabled: boolean
  sort: number
  // 以下为后台提示词，前端不展示
  prompt?: string
  referencePrompt?: string
}

/** 充值套餐 */
export interface CreditPlan {
  id: string
  priceYuan: number // 售价（元）
  credits: number // 基础积分
  bonus: number // 赠送积分
  tag?: string
  hot?: boolean
}

/** 积分流水类型 */
export type LedgerType = 'sign' | 'ad' | 'recharge' | 'consume' | 'refund' | 'bonus'

/** 积分流水 */
export interface LedgerItem {
  id: string
  type: LedgerType
  delta: number // 变动值（正为增，负为减）
  balance: number // 变动后余额
  title: string
  createdAt: number
}

/** 任务状态机 */
export type JobStatus =
  | 'queued' // 排队中
  | 'generating_ref' // 生成参考图
  | 'awaiting_confirm' // 参考图待确认
  | 'generating_video' // 生成动作视频
  | 'packaging' // 打包中
  | 'success' // 完成
  | 'failed' // 失败
  | 'canceled' // 已取消

/** 生成任务 / 作品 */
export interface Job {
  id: string
  actionId: string
  actionName: string
  species: Species
  status: JobStatus
  progress: number // 0 ~ 100
  sourceImage: string // 用户上传的照片
  refImage: string // 参考图（已去背，直接给用户看）
  outputVideo: string // 生成的动作预览
  downloadUrl: string // 下载链接（可在 PC 端复制下载）
  downloadName: string // 下载文件名
  costCredits: number // 消耗积分
  error?: string
  createdAt: number
  updatedAt: number
}

/** 签到结果 */
export interface SignInResult {
  credits: number
  streak: number
  gained: number
}

/** 广告奖励结果 */
export interface AdRewardResult {
  credits: number
  gained: number
  remainToday: number
}

/** 虚拟支付下单结果 */
export interface PayOrderResult {
  orderId: string
  mockPaid?: boolean // H5/预览环境模拟支付成功
}

/** 创建任务入参 */
export interface CreateJobParams {
  actionId: string
  sourceImage: string // 云存储 fileID 或本地临时路径
}
