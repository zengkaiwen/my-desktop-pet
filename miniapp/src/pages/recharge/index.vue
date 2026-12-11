<template>
  <view class="recharge">
    <nav-bar title="购买积分" />

    <view class="head">
      <text class="head__title">选择充值套餐</text>
      <text class="head__desc">1 元 = 10 积分，积分可用于生成宠物动作</text>
      <view class="head__balance">
        <text class="head__balance-label">当前积分</text>
        <text class="head__balance-num">{{ credits }}</text>
      </view>
    </view>

    <view class="plans">
      <view
        v-for="p in plans"
        :key="p.id"
        class="plan"
        :class="{ 'is-active': p.id === picked }"
        @tap="picked = p.id"
      >
        <view v-if="p.tag" class="plan__tag" :class="{ 'is-hot': p.hot }">{{ p.tag }}</view>
        <text class="plan__credits">{{ p.credits + p.bonus }}</text>
        <text class="plan__unit">积分</text>
        <text v-if="p.bonus" class="plan__bonus">含赠送 {{ p.bonus }}</text>
        <text class="plan__price">¥{{ p.priceYuan }}</text>
      </view>
    </view>

    <view class="notice">
      <text class="notice__text">· 虚拟商品一经充值不支持退款，请确认后购买</text>
      <text class="notice__text">· 支付由微信虚拟支付提供，到账即时</text>
    </view>

    <view class="bottom">
      <view class="bottom__price">
        <text class="bottom__label">应付</text>
        <text class="bottom__num">¥{{ currentPlan?.priceYuan ?? 0 }}</text>
      </view>
      <button class="bottom__btn" :class="{ 'is-disabled': !picked || busy }" @tap="doPay">
        立即支付
      </button>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import type { CreditPlan } from '@/types'
import { api } from '@/services/api'
import { useUserStore } from '@/store/user'
import { errMsg, toast } from '@/utils'

const { credits, refresh } = useUserStore()

const plans = ref<CreditPlan[]>([])
const picked = ref('')
const busy = ref(false)

const currentPlan = computed(() => plans.value.find((p) => p.id === picked.value))

onLoad(async () => {
  try {
    plans.value = await api.getCreditPlans()
    picked.value = plans.value[0]?.id || ''
  } catch (e) {
    console.error('[recharge] load plans failed', e)
  }
})

async function doPay() {
  if (!picked.value || busy.value) return
  busy.value = true
  uni.showLoading({ title: '支付中…', mask: true })
  try {
    const order = await api.createPayOrder(picked.value)
    if (!order.mockPaid) {
      // 生产环境：在此接入微信虚拟支付
      // wx.requestVirtualPayment({ signData: order.signData, ... }) 成功后调用：
      // await api.confirmPayOrder(order.orderId)
      throw new Error('虚拟支付尚未配置，请先在服务端完成签名接入')
    }
    await refresh()
    uni.hideLoading()
    const gained = currentPlan.value ? currentPlan.value.credits + currentPlan.value.bonus : 0
    uni.showModal({
      title: '支付成功',
      content: `已到账 ${gained} 积分`,
      showCancel: false,
      confirmText: '知道了',
      confirmColor: '#6e5bff',
    })
  } catch (e) {
    uni.hideLoading()
    toast(errMsg(e))
  } finally {
    busy.value = false
  }
}
</script>

<style lang="scss" scoped>
.recharge {
  min-height: 100vh;
  padding: 0 $page-padding 220rpx;
}

.head {
  padding: $sp-md 0 $sp-lg;

  &__title {
    display: block;
    font-size: $fs-h2;
    font-weight: 700;
    color: $color-text;
  }

  &__desc {
    display: block;
    margin-top: $sp-xs;
    font-size: $fs-sm;
    color: $color-text-3;
  }

  &__balance {
    margin-top: $sp-md;
    display: inline-flex;
    align-items: baseline;
    gap: $sp-xs;
    padding: 10rpx 24rpx;
    border-radius: $radius-round;
    background: rgba(255, 197, 61, 0.12);
    border: 1rpx solid rgba(255, 197, 61, 0.3);
  }

  &__balance-label {
    font-size: $fs-xs;
    color: $color-gold-deep;
  }

  &__balance-num {
    font-size: $fs-h2;
    font-weight: 700;
    color: $color-gold;
  }
}

.plans {
  display: flex;
  flex-wrap: wrap;
  gap: $sp-md;
}

.plan {
  position: relative;
  width: calc((100% - #{$sp-md}) / 2);
  padding: $sp-lg $sp-md;
  border-radius: $radius-lg;
  background: $color-card;
  border: 2rpx solid $color-border;
  display: flex;
  flex-direction: column;
  align-items: center;
  transition: all $transition-base;

  &.is-active {
    border-color: $color-primary;
    background: rgba(110, 91, 255, 0.1);
    box-shadow: $shadow-glow;
  }

  &__tag {
    position: absolute;
    right: -2rpx;
    top: -2rpx;
    padding: 4rpx 16rpx;
    border-top-right-radius: $radius-lg;
    border-bottom-left-radius: $radius-lg;
    background: $color-accent;
    color: #fff;
    font-size: $fs-xs;

    &.is-hot {
      background: $grad-gold;
      color: #5a3a00;
    }
  }

  &__credits {
    font-size: 60rpx;
    font-weight: 700;
    color: $color-gold;
    line-height: 1;
  }

  &__unit {
    margin-top: 6rpx;
    font-size: $fs-xs;
    color: $color-text-3;
  }

  &__bonus {
    margin-top: $sp-xs;
    font-size: $fs-xs;
    color: $color-success;
  }

  &__price {
    margin-top: $sp-md;
    font-size: $fs-h3;
    font-weight: 700;
    color: $color-text;
  }
}

.notice {
  margin-top: $sp-xl;

  &__text {
    display: block;
    font-size: $fs-xs;
    color: $color-text-3;
    line-height: 1.9;
  }
}

.bottom {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  padding: $sp-md $page-padding calc(#{$sp-md} + env(safe-area-inset-bottom));
  background: rgba(15, 17, 21, 0.92);
  backdrop-filter: blur(12px);
  border-top: 1rpx solid $color-border;
  display: flex;
  align-items: center;
  gap: $sp-md;
  z-index: 50;

  &__price {
    display: flex;
    flex-direction: column;
  }

  &__label {
    font-size: $fs-xs;
    color: $color-text-3;
  }

  &__num {
    font-size: $fs-h2;
    font-weight: 700;
    color: $color-gold;
  }

  &__btn {
    @include btn-primary;
    flex: 1;
    &.is-disabled {
      @include btn-disabled;
    }
  }
}
</style>
