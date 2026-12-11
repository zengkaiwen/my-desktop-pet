/** 通用工具函数 */

/** 时间戳 → yyyy-MM-dd HH:mm */
export function formatTime(ts: number): string {
  const d = new Date(ts)
  const p = (n: number) => `${n}`.padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

/** 时间戳 → MM-dd HH:mm */
export function formatShortTime(ts: number): string {
  const d = new Date(ts)
  const p = (n: number) => `${n}`.padStart(2, '0')
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

export function toast(title: string, icon: 'none' | 'success' | 'error' = 'none') {
  uni.showToast({ title, icon, duration: 2000 })
}

export function showLoading(title = '处理中…') {
  uni.showLoading({ title, mask: true })
}

export function hideLoading() {
  uni.hideLoading()
}

/** 复制文本到剪贴板 */
export function copyText(text: string, tip = '已复制') {
  uni.setClipboardData({
    data: text,
    success: () => toast(tip, 'success'),
    fail: () => toast('复制失败'),
  })
}

/** 错误对象 → 可读文案 */
export function errMsg(e: unknown): string {
  if (e instanceof Error) return e.message
  if (typeof e === 'string') return e
  return '操作失败，请稍后重试'
}
