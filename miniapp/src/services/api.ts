/**
 * 业务 API 层：对云函数调用的类型化封装
 * 页面只依赖本文件，不直接触碰 callFunction 细节。
 */
import type {
  ActionItem,
  CreateJobParams,
  CreditPlan,
  Job,
  LedgerItem,
  PayOrderResult,
  Species,
} from '@/types'
import { callFunction } from './cloud'

export const api = {
  /** 动作目录（不含提示词等后台字段） */
  getActions(species?: Species): Promise<ActionItem[]> {
    return callFunction<ActionItem[]>('getActions', species ? { species } : {})
  },

  /** 充值套餐 */
  getCreditPlans(): Promise<CreditPlan[]> {
    return callFunction<CreditPlan[]>('getCreditPlans')
  },

  /** 积分流水 */
  getCreditLedger(): Promise<LedgerItem[]> {
    return callFunction<LedgerItem[]>('getCreditLedger')
  },

  /** 创建虚拟支付订单（支付成功后返回，积分由云函数到账） */
  createPayOrder(planId: string): Promise<PayOrderResult> {
    return callFunction<PayOrderResult>('createPayOrder', { planId })
  },

  /** 支付成功确认（幂等到账）。生产环境需在 wx.requestVirtualPayment 成功后调用 */
  confirmPayOrder(orderId: string): Promise<{ orderId: string; credits?: number; alreadyPaid?: boolean }> {
    return callFunction('confirmPayOrder', { orderId })
  },

  /** 创建生成任务 */
  createJob(params: CreateJobParams): Promise<Job> {
    return callFunction<Job>('createJob', params)
  },

  /** 生成 / 重新生成参考图 */
  generateRef(jobId: string, index = 0): Promise<Job> {
    return callFunction<Job>('generateRef', { jobId, index })
  },

  /** 确认参考图并生成动作视频 */
  generateAction(jobId: string): Promise<Job> {
    return callFunction<Job>('generateAction', { jobId })
  },

  /** 任务列表 */
  getJobs(): Promise<Job[]> {
    return callFunction<Job[]>('getJobs')
  },

  /** 单个任务 */
  async getJob(jobId: string): Promise<Job | undefined> {
    const list = await callFunction<Job[]>('getJobs', { jobId })
    return list[0]
  },
}
