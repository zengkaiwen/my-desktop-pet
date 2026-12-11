/**
 * 云能力封装
 * ------------------------------------------------------------
 * 微信小程序：走真实「微信云开发」云函数（wx.cloud.callFunction）
 * 其它平台（H5 / 其它小程序）：自动降级为本地 mock，便于在 IDE 内预览调试
 */
import type { ApiResp } from '@/types'
import { mockCall } from '@/mocks'

/** 微信云开发环境 ID：部署时填入，留空则使用默认环境 */
export const CLOUD_ENV = ''

/** 仅在小程序端提供，IDE 预览环境无此对象 */
declare const wx:
  | {
      cloud?: {
        init: (opts: { env?: string; traceUser?: boolean }) => void
        callFunction: (opts: { name: string; data?: Record<string, any> }) => Promise<{ result: unknown }>
        uploadFile: (opts: { cloudPath: string; filePath: string }) => Promise<{ fileID: string }>
      }
    }
  | undefined

let inited = false

/** 当前编译目标是否为微信小程序（uni 条件编译，编译期确定） */
let IS_WEAPP = false
// #ifdef MP-WEIXIN
IS_WEAPP = true
// #endif

export function isRealCloud(): boolean {
  return IS_WEAPP
}

/** 初始化云开发，App onLaunch 调用一次即可 */
export function initCloud() {
  if (inited || !IS_WEAPP) return
  inited = true
  if (typeof wx === 'undefined' || !wx.cloud) {
    console.error('[cloud] 请使用 2.2.3 或以上的基础库以使用云能力')
    return
  }
  wx.cloud.init({ env: CLOUD_ENV || undefined, traceUser: true })
  console.log('[cloud] init ok, env =', CLOUD_ENV || '(default)')
}

/**
 * 统一云函数调用入口
 * @param name   云函数名（与 cloudfunctions/ 下目录同名）
 * @param params 入参
 * @returns      业务数据（已剥离 ApiResp 外层）
 */
export async function callFunction<T = unknown>(name: string, params: Record<string, any> = {}): Promise<T> {
  if (!IS_WEAPP) {
    return mockCall<T>(name, params)
  }

  const res = await wx!.cloud!.callFunction({ name, data: params })
  const resp = res.result as ApiResp<T> | undefined
  // 后端统一返回 { code, message, data }，code !== 0 视为失败
  if (resp && typeof resp.code === 'number') {
    if (resp.code !== 0) throw new Error(resp.message || '请求失败')
    return resp.data
  }
  return resp as unknown as T
}

/** 云存储文件是否可下载（简单校验 fileID 形态） */
export function isCloudFileId(url: string): boolean {
  return !!url && url.startsWith('cloud://')
}

/**
 * 上传图片到云存储
 * @param filePath 本地临时文件路径（如 uni.chooseImage 返回的路径）
 * @param dir      云存储目录
 * @returns        可直接用于 <image src> 的地址（小程序端为 cloud:// fileID）
 */
export async function uploadImage(filePath: string, dir = 'uploads'): Promise<string> {
  if (!IS_WEAPP) {
    // 非小程序环境：直接复用本地路径即可预览
    return filePath
  }
  const ext = filePath.split('.').pop() || 'png'
  const cloudPath = `${dir}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
  const res = await wx!.cloud!.uploadFile({ cloudPath, filePath })
  return res.fileID
}
