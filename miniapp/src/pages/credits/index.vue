<template>
  <view class="credits">
    <nav-bar title="积分中心" :show-back="false" />

    <view class="balance">
      <view class="balance__glow" />
      <text class="balance__label">可用积分</text>
      <text class="balance__num">{{ credits }}</text>
      <view v-if="heldCredits > 0" class="balance__held">冻结中 {{ heldCredits }}</view>
      <view class="balance__rate">1 元 = 10 积分</view>
    </view>

    <view class="tasks">
      <view class="task" :class="{ 'is-done': user?.signedToday }" @tap="doSignIn">
        <view class="task__icon task__icon--sign">
          <text class="task__icon-text">签</text>
        </view>
        <view class="task__body">
          <text class="task__title">每日签到</text>
          <text class="task__desc">{{ user?.signedToday ? '今天已签到' : '领取 1 积分' }}</text>
        </view>
        <view class="task__reward">
          <text class="task__reward-num">+1</text>
          <text class="task__reward-btn">{{ user?.signedToday ? '已领' : '领取' }}</text>
        </view>
      </view>

      <view class="task" :class="{ 'is-done': adRemain <= 0 }" @tap="doWatchAd">
        <view class="task__icon task__icon--ad">
          <text class="task__icon-text">播</text>
        </view>
        <view class="task__body">
          <text class="task__title">观看广告</text>
          <text class="task__desc">今日剩余 {{ adRemain }}/{{ user?.adRewardLimit || 5 }} 次</text>
        </view>
        <view class="task__reward">
          <text class="task__reward-num">+2</text>
          <text class="task__reward-btn">{{ adRemain <= 0 ? '已用完' : '观看' }}</text>
        </view>
      </view>
    </view>

    <view class="recharge-entry" @tap="goRecharge">
      <view class="recharge-entry__left">
        <text class="recharge-entry__title">购买积分</text>
        <text class="recharge-entry__desc">支持微信虚拟支付，到账即时</text>
      </view>
      <text class="recharge-entry__btn">去充值</text>
    </view>

    <view class="ledger">
      <view class="ledger__head">
        <text class="ledger__title">积分明细</text>
        <text class="ledger__more" @tap="goLedger">全部 ›</text>
      </view>

      <view v-if="ledger.length" class="ledger__list">
        <view v-for="item in ledger" :key="item.id" class="ledger-item">
          <view class="ledger-item__left">
            <text class="ledger-item__title">{{ item.title }}</text>
            <text class="ledger-item__time">{{ formatShortTime(item.createdAt) }}</text>
          </view>
          <text class="ledger-item__delta" :class="{ 'is-plus': item.delta > 0 }">
            {{ item.delta > 0 ? '+' : '' }}{{ item.delta }}
          </text>
        </view>
      </view>
      <empty-state v-else title="暂无积分记录" desc="签到、看广告或充值后会显示在这里" />
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import type { LedgerItem } from '@/types'
import { api } from '@/services/api'
import { showRewardedAd } from '@/services/ad'
import { useUserStore } from '@/store/user'
import { errMsg, formatShortTime, toast } from '@/utils'

const { credits, heldCredits, user, refresh, signIn, rewardAd } = useUserStore()

const ledger = ref<LedgerItem[]>([])
const busy = ref(false)

const adRemain = computed(() => {
  const limit = user.value?.adRewardLimit ?? 5
  return Math.max(0, limit - (user.value?.adRewardToday ?? 0))
})

async function loadLedger() {
  try {
    const list = await api.getCreditLedger()
    ledger.value = list.slice(0, 5)
  } catch (e) {
    console.error('[credits] load ledger failed', e)
  }
}

onShow(() => {
  refresh()
  loadLedger()
})

async function doSignIn() {
  if (user.value?.signedToday) {
    toast('今天已经签到啦')
    return
  }
  if (busy.value) return
  busy.value = true
  uni.showLoading({ title: '签到中…', mask: true })
  try {
    const res = await signIn()
    toast(`签到成功，+${res.gained} 积分`, 'success')
    loadLedger()
  } catch (e) {
    toast(errMsg(e))
  } finally {
    uni.hideLoading()
    busy.value = false
  }
}

async function doWatchAd() {
  if (adRemain.value <= 0) {
    toast('今日广告奖励已用完')
    return
  }
  if (busy.value) return
  busy.value = true
  try {
    const finished = await showRewardedAd()
    if (!finished) {
      toast('需要看完广告才能领取奖励')
      return
    }
    uni.showLoading({ title: '领取中…', mask: true })
    const res = await rewardAd()
    uni.hideLoading()
    toast(`观看完成，+${res.gained} 积分`, 'success')
    loadLedger()
  } catch (e) {
    uni.hideLoading()
    toast(errMsg(e))
  } finally {
    busy.value = false
  }
}

function goRecharge() {
  uni.navigateTo({ url: '/pages/recharge/index' })
}

function goLedger() {
  uni.navigateTo({ url: '/pages/ledger/index' })
}
</script>

<style lang="scss" scoped>
.credits {
  min-height: 100vh;
  padding: 0 $page-padding 60rpx;
}

.balance {
  position: relative;
  margin: $sp-md 0 $sp-lg;
  padding: $sp-xl $sp-lg;
  border-radius: $radius-xl;
  background: $grad-card;
  border: 1rpx solid $color-border;
  overflow: hidden;

  &__glow {
    position: absolute;
    top: -80rpx;
    right: -60rpx;
    width: 320rpx;
    height: 320rpx;
    border-radius: $radius-round;
    background: radial-gradient(circle, rgba(255, 197, 61, 0.25) 0%, rgba(255, 197, 61, 0) 70%);
  }

  &__label {
    position: relative;
    font-size: $fs-sm;
    color: $color-text-2;
  }

  &__num {
    position: relative;
    display: block;
    font-size: 96rpx;
    font-weight: 700;
    color: $color-gold;
    line-height: 1.1;
    margin-top: $sp-xs;
  }

  &__held {
    position: relative;
    margin-top: $sp-xs;
    font-size: $fs-xs;
    color: $color-warning;
  }

  &__rate {
    position: relative;
    margin-top: $sp-sm;
    display: inline-block;
    padding: 4rpx 18rpx;
    border-radius: $radius-round;
    background: rgba(255, 255, 255, 0.06);
    font-size: $fs-xs;
    color: $color-text-3;
  }
}

.tasks {
  display: flex;
  flex-direction: column;
  gap: $sp-md;
}

.task {
  display: flex;
  align-items: center;
  padding: $sp-md;
  border-radius: $radius-lg;
  background: $color-card;
  border: 1rpx solid $color-border;
  transition: all $transition-base;

  &:active {
    transform: scale(0.99);
  }

  &.is-done {
    opacity: 0.6;
  }

  &__icon {
    width: 84rpx;
    height: 84rpx;
    border-radius: $radius-md;
    @include flex-center;
    margin-right: $sp-md;

    &--sign {
      background: $grad-primary;
    }
    &--ad {
      background: $grad-gold;
    }
  }

  &__icon-text {
    color: #fff;
    font-size: $fs-h3;
    font-weight: 700;
  }

  &__body {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  &__title {
    font-size: $fs-body;
    color: $color-text;
    font-weight: 600;
  }

  &__desc {
    margin-top: 4rpx;
    font-size: $fs-xs;
    color: $color-text-3;
  }

  &__reward {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 6rpx;
  }

  &__reward-num {
    font-size: $fs-h3;
    font-weight: 700;
    color: $color-gold;
  }

  &__reward-btn {
    font-size: $fs-xs;
    color: $color-primary-light;
    padding: 2rpx 20rpx;
    border-radius: $radius-round;
    border: 1rpx solid $color-primary;
  }
}

.recharge-entry {
  margin-top: $sp-lg;
  padding: $sp-lg;
  border-radius: $radius-lg;
  background: $grad-primary;
  @include flex-between;

  &__left {
    display: flex;
    flex-direction: column;
  }

  &__title {
    font-size: $fs-h3;
    font-weight: 700;
    color: #fff;
  }

  &__desc {
    margin-top: 4rpx;
    font-size: $fs-xs;
    color: rgba(255, 255, 255, 0.8);
  }

  &__btn {
    padding: 12rpx 32rpx;
    border-radius: $radius-round;
    background: rgba(255, 255, 255, 0.2);
    color: #fff;
    font-size: $fs-sm;
    font-weight: 600;
  }
}

.ledger {
  margin-top: $sp-xl;

  &__head {
    @include flex-between;
    margin-bottom: $sp-sm;
  }

  &__title {
    font-size: $fs-h3;
    font-weight: 700;
    color: $color-text;
  }

  &__more {
    font-size: $fs-sm;
    color: $color-text-3;
  }
}

.ledger-item {
  @include flex-between;
  padding: $sp-md 0;
  border-bottom: 1rpx solid $color-border;

  &__left {
    display: flex;
    flex-direction: column;
    min-width: 0;
    flex: 1;
  }

  &__title {
    font-size: $fs-body;
    color: $color-text;
    @include text-ellipsis;
  }

  &__time {
    margin-top: 4rpx;
    font-size: $fs-xs;
    color: $color-text-3;
  }

  &__delta {
    font-size: $fs-h3;
    font-weight: 700;
    color: $color-text-2;

    &.is-plus {
      color: $color-success;
    }
  }
}
</style>
