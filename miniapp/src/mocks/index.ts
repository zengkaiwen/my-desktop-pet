import type {
  AdRewardResult,
  CreateJobParams,
  Job,
  LedgerItem,
  PayOrderResult,
  SignInResult,
  UserInfo,
} from '@/types'
import { MOCK_ACTIONS, MOCK_PLANS } from './catalog'

const STORAGE_KEY = 'animapet_mock_state'
const AD_DAILY_LIMIT = 5
const VIDEO_MS = 15000 // 模拟视频生成耗时

interface MockState {
  user: UserInfo
  ledger: LedgerItem[]
  jobs: Job[]
  meta: {
    lastSignDate: string // 最近签到日期 yyyy-m-d
    adDate: string // 广告计数所属日期
  }
}

const now = () => Date.now()
const dayKey = (t = now()) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}
const uid = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 10)}`

function seed(): MockState {
  const t = now()
  const ledger: LedgerItem[] = [
    { id: uid('lg'), type: 'bonus', delta: 3, balance: 3, title: '新用户体验奖励', createdAt: t - 86400000 },
  ]
  return {
    user: {
      openid: 'mock-openid',
      nickname: '微信用户',
      avatar: 'https://picsum.photos/id/64/200/200',
      credits: 3,
      heldCredits: 0,
      signedToday: false,
      signStreak: 0,
      adRewardToday: 0,
      adRewardLimit: AD_DAILY_LIMIT,
      createdAt: t,
    },
    ledger,
    jobs: [],
    meta: { lastSignDate: '', adDate: '' },
  }
}

let state: MockState | null = null

function load(): MockState {
  if (state) return state
  try {
    const raw = uni.getStorageSync(STORAGE_KEY)
    if (raw && typeof raw === 'object' && (raw as MockState).user) {
      state = raw as MockState
      return state
    }
  } catch (e) {
    console.warn('[mock] load state failed', e)
  }
  state = seed()
  return state
}

function save() {
  try {
    uni.setStorageSync(STORAGE_KEY, state as MockState)
  } catch (e) {
    console.warn('[mock] save state failed', e)
  }
}

/** 同步当日状态（签到 / 广告计数跨天重置） */
function syncDaily(s: MockState) {
  const today = dayKey()
  s.user.signedToday = s.meta.lastSignDate === today
  if (s.meta.adDate !== today) {
    s.user.adRewardToday = 0
  }
}

function pushLedger(s: MockState, type: LedgerItem['type'], delta: number, title: string) {
  s.user.credits = Math.max(0, s.user.credits + delta)
  s.ledger.unshift({
    id: uid('lg'),
    type,
    delta,
    balance: s.user.credits,
    title,
    createdAt: now(),
  })
}

function findAction(actionId: string) {
  return MOCK_ACTIONS.find((a) => a.id === actionId)
}

/** 推进模拟中的视频任务进度 */
function advanceJobs(s: MockState) {
  const t = now()
  for (const job of s.jobs) {
    if (job.status === 'generating_video' || job.status === 'packaging') {
      const ratio = Math.min(1, (t - job.createdAt) / VIDEO_MS)
      job.progress = Math.min(100, Math.round(ratio * 100))
      job.updatedAt = t
      if (ratio >= 1) {
        job.status = 'success'
        job.progress = 100
        job.outputVideo = `https://picsum.photos/id/1025/720/720?t=${job.id}`
        job.downloadUrl = `https://animapet.example.com/packs/${job.id}.pack.zip`
        job.downloadName = `${job.actionId}_${job.id.slice(-6)}.pack.zip`
      }
    }
  }
}

type Handler = (params: any) => Promise<any>

const handlers: Record<string, Handler> = {
  async login() {
    const s = load()
    syncDaily(s)
    save()
    return { openid: s.user.openid }
  },

  async getUserInfo() {
    const s = load()
    syncDaily(s)
    save()
    return s.user as UserInfo
  },

  async getActions(params: { species?: string }) {
    const list = MOCK_ACTIONS.filter((a) => a.enabled && (!params?.species || a.species === params.species))
    // 不返回提示词等后台字段
    return list.map(({ prompt, referencePrompt, ...rest }) => rest)
  },

  async getCreditLedger() {
    const s = load()
    return s.ledger.slice(0, 100)
  },

  async signIn(): Promise<SignInResult> {
    const s = load()
    syncDaily(s)
    if (s.user.signedToday) {
      throw new Error('今天已经签到啦，明天再来～')
    }
    const today = dayKey()
    const yesterday = dayKey(now() - 86400000)
    s.user.signStreak = s.meta.lastSignDate === yesterday ? s.user.signStreak + 1 : 1
    s.meta.lastSignDate = today
    const gained = 1
    pushLedger(s, 'sign', gained, `每日签到（连续 ${s.user.signStreak} 天）`)
    s.user.signedToday = true
    save()
    return { credits: s.user.credits, streak: s.user.signStreak, gained }
  },

  async rewardAd(): Promise<AdRewardResult> {
    const s = load()
    syncDaily(s)
    if (s.meta.adDate !== dayKey()) {
      s.meta.adDate = dayKey()
      s.user.adRewardToday = 0
    }
    if (s.user.adRewardToday >= s.user.adRewardLimit) {
      throw new Error('今日广告奖励次数已用完，明天再来～')
    }
    s.user.adRewardToday += 1
    const gained = 2
    pushLedger(s, 'ad', gained, '观看广告奖励')
    save()
    return { credits: s.user.credits, gained, remainToday: s.user.adRewardLimit - s.user.adRewardToday }
  },

  async getCreditPlans() {
    return MOCK_PLANS
  },

  async createPayOrder(params: { planId: string }): Promise<PayOrderResult> {
    const s = load()
    const plan = MOCK_PLANS.find((p) => p.id === params?.planId)
    if (!plan) throw new Error('套餐不存在')
    // 预览环境：直接模拟支付成功并到账
    const gained = plan.credits + plan.bonus
    pushLedger(s, 'recharge', gained, `购买积分 ${plan.priceYuan} 元`)
    save()
    return { orderId: uid('order'), mockPaid: true }
  },

  async confirmPayOrder(params: { orderId: string }) {
    // mock 环境下单时已到账，这里仅回执
    return { orderId: params?.orderId || '', alreadyPaid: true }
  },

  async createJob(params: CreateJobParams): Promise<Job> {
    const s = load()
    const action = findAction(params.actionId)
    if (!action) throw new Error('动作不存在')
    const job: Job = {
      id: uid('job'),
      actionId: action.id,
      actionName: action.name,
      species: action.species,
      status: 'queued',
      progress: 0,
      sourceImage: params.sourceImage,
      refImage: '',
      outputVideo: '',
      downloadUrl: '',
      downloadName: '',
      costCredits: action.costCredits,
      createdAt: now(),
      updatedAt: now(),
    }
    s.jobs.unshift(job)
    save()
    return job
  },

  async generateRef(params: { jobId: string; index?: number }): Promise<Job> {
    const s = load()
    const job = s.jobs.find((j) => j.id === params.jobId)
    if (!job) throw new Error('任务不存在')
    const action = findAction(job.actionId)
    if (!action) throw new Error('动作不存在')
    if (s.user.credits < action.refCostCredits) throw new Error('积分不足，请先充值或签到获取积分')
    pushLedger(s, 'consume', -action.refCostCredits, `生成参考图 · ${action.name}`)
    job.refImage = `https://picsum.photos/id/${1025 + (params.index || 0)}/720/720?r=${job.id}`
    job.status = 'awaiting_confirm'
    job.progress = 100
    job.updatedAt = now()
    save()
    return job
  },

  async generateAction(params: { jobId: string }): Promise<Job> {
    const s = load()
    const job = s.jobs.find((j) => j.id === params.jobId)
    if (!job) throw new Error('任务不存在')
    const action = findAction(job.actionId)
    if (!action) throw new Error('动作不存在')
    if (s.user.credits < action.costCredits) throw new Error('积分不足，请先充值或获取积分')
    pushLedger(s, 'consume', -action.costCredits, `生成动作 · ${action.name}`)
    job.status = 'generating_video'
    job.progress = 5
    job.createdAt = now()
    job.updatedAt = now()
    save()
    return job
  },

  async getJobs(params: { jobId?: string }): Promise<Job[]> {
    const s = load()
    advanceJobs(s)
    save()
    if (params?.jobId) {
      const job = s.jobs.find((j) => j.id === params.jobId)
      return job ? [job] : []
    }
    return s.jobs
  },
}

/** 供非微信环境（H5 / 其他平台）调用的 mock 分发器 */
export async function mockCall<T = unknown>(name: string, params: Record<string, any> = {}): Promise<T> {
  const handler = handlers[name]
  if (!handler) {
    throw new Error(`[mock] 未实现的云函数：${name}`)
  }
  await new Promise((r) => setTimeout(r, 320)) // 模拟网络延迟
  return (await handler(params)) as T
}
