/**
 * 用户状态（轻量响应式 store，不引入 Pinia）
 * ------------------------------------------------------------
 * 负责：静默登录、拉取用户信息、签到、看广告奖励、余额刷新
 */
import { computed, reactive } from 'vue'
import type { AdRewardResult, SignInResult, UserInfo } from '@/types'
import { callFunction } from '@/services/cloud'

interface UserState {
  ready: boolean // 是否已完成首次引导
  loading: boolean
  user: UserInfo | null
}

const state = reactive<UserState>({
  ready: false,
  loading: false,
  user: null,
})

const user = computed(() => state.user)
const credits = computed(() => state.user?.credits ?? 0)
const heldCredits = computed(() => state.user?.heldCredits ?? 0)
const isLogin = computed(() => !!state.user)
const nickname = computed(() => state.user?.nickname || '微信用户')
const avatar = computed(() => state.user?.avatar || '')

let bootstrapped = false

/** 拉取（刷新）用户信息 */
async function fetchUser(): Promise<UserInfo> {
  const info = await callFunction<UserInfo>('getUserInfo')
  state.user = info
  return info
}

/** App onLaunch 调用：静默登录 + 拉取用户信息（只执行一次） */
async function bootstrap() {
  if (bootstrapped) return
  bootstrapped = true
  state.loading = true
  try {
    await callFunction('login')
    await fetchUser()
    state.ready = true
  } catch (e) {
    console.error('[user] bootstrap failed', e)
  } finally {
    state.loading = false
  }
}

/** 手动刷新（如支付成功、任务完成回调后） */
async function refresh() {
  try {
    await fetchUser()
  } catch (e) {
    console.error('[user] refresh failed', e)
  }
}

/** 每日签到 */
async function signIn(): Promise<SignInResult> {
  const res = await callFunction<SignInResult>('signIn')
  await refresh()
  return res
}

/** 观看广告领取奖励 */
async function rewardAd(): Promise<AdRewardResult> {
  const res = await callFunction<AdRewardResult>('rewardAd')
  await refresh()
  return res
}

/** 余额是否足够（含冻结积分判断，用于生成前校验） */
function canAfford(cost: number): boolean {
  return credits.value >= cost
}

export function useUserStore() {
  return {
    state,
    user,
    credits,
    heldCredits,
    isLogin,
    nickname,
    avatar,
    bootstrap,
    refresh,
    signIn,
    rewardAd,
    canAfford,
  }
}
