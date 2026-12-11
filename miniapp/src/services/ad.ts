/**
 * 激励视频广告封装
 * ------------------------------------------------------------
 * 小程序端：使用 uni.createRewardedVideoAd 播放激励视频，看完后回调 resolve(true)
 * 预览环境（无广告位）：直接 resolve(true)，保证流程可自测
 * 真正的积分发放由云函数 rewardAd 完成（带每日次数上限校验）
 */

/** 激励视频广告位 ID：在微信公众平台创建后填入 */
export const AD_UNIT_ID = ''

export function showRewardedAd(): Promise<boolean> {
  return new Promise((resolve) => {
    // #ifdef MP-WEIXIN
    const createAd = (uni as unknown as { createRewardedVideoAd?: (o: { adUnitId: string }) => any })
      .createRewardedVideoAd
    if (AD_UNIT_ID && typeof createAd === 'function') {
      const ad = createAd({ adUnitId: AD_UNIT_ID })
      const onClose = (res: { isEnded?: boolean }) => {
        ad.offClose(onClose)
        resolve(!!res?.isEnded)
      }
      ad.onClose(onClose)
      ad.onError(() => {
        ad.offClose(onClose)
        resolve(false)
      })
      ad.show().catch(() => {
        ad.load()
          .then(() => ad.show())
          .catch(() => resolve(false))
      })
      return
    }
    // #endif
    // 未配置广告位（预览环境）：视为已看完，便于自测
    resolve(true)
  })
}
