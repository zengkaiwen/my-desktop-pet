<template>
  <view class="home">
    <nav-bar :show-back="false">
      <template #left>
        <text class="home__brand">Animapet</text>
      </template>
      <template #right>
        <credit-chip :credits="credits" @tap="goCredits" />
      </template>
    </nav-bar>

    <view class="hero">
      <view class="hero__glow" />
      <text class="hero__title">宠物动作工坊</text>
      <text class="hero__sub">上传一张照片，让毛孩子动起来</text>
    </view>

    <view class="quick">
      <view class="quick__item" @tap="goCredits">
        <text class="quick__value">+1</text>
        <view class="quick__text">
          <text class="quick__label">每日签到</text>
          <text class="quick__hint">{{ user?.signedToday ? '今天已领取' : '点击领取积分' }}</text>
        </view>
      </view>
      <view class="quick__item" @tap="goRecharge">
        <text class="quick__value quick__value--blue">10:1</text>
        <view class="quick__text">
          <text class="quick__label">购买积分</text>
          <text class="quick__hint">1 元 = 10 积分</text>
        </view>
      </view>
    </view>

    <view class="section">
      <view class="section__head">
        <text class="section__title">动作示例</text>
        <view class="tabs">
          <text
            v-for="t in speciesTabs"
            :key="t.value"
            class="tabs__item"
            :class="{ 'is-active': species === t.value }"
            @tap="species = t.value"
          >
            {{ t.label }}
          </text>
        </view>
      </view>

      <view v-if="loading" class="grid">
        <view v-for="n in 4" :key="n" class="skeleton" />
      </view>

      <view v-else-if="actions.length" class="grid">
        <action-card
          v-for="a in actions"
          :key="a.id"
          class="grid__item"
          :action="a"
          @tap="goActionDetail"
        />
      </view>

      <empty-state v-else title="该分类下暂无动作" desc="换个分类看看，或稍后再来～" />
    </view>

    <view class="cta-bar">
      <view class="cta-bar__tip">
        <text class="cta-bar__label">完整生成一个动作</text>
        <cost-badge :cost="minCost" size="sm" />
      </view>
      <button class="cta-bar__btn" @tap="goCreate">开始生成</button>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import type { ActionItem, Species } from '@/types'
import { api } from '@/services/api'
import { useUserStore } from '@/store/user'
import { setDraftAction } from '@/store/draft'

const { credits, user, refresh } = useUserStore()

const speciesTabs: { label: string; value: Species }[] = [
  { label: '猫咪', value: 'cat' },
  { label: '狗狗', value: 'dog' },
]

const species = ref<Species>('cat')
const actions = ref<ActionItem[]>([])
const loading = ref(true)

const minCost = computed(() => (actions.value.length ? Math.min(...actions.value.map((a) => a.costCredits)) : 20))

async function loadActions() {
  loading.value = true
  try {
    actions.value = await api.getActions(species.value)
  } catch (e) {
    console.error('[home] load actions failed', e)
  } finally {
    loading.value = false
  }
}

// 切换分类时重新拉取
watch(species, loadActions)

onShow(() => {
  loadActions()
  refresh()
})

function goCredits() {
  uni.switchTab({ url: '/pages/credits/index' })
}

function goRecharge() {
  uni.navigateTo({ url: '/pages/recharge/index' })
}

function goCreate() {
  uni.switchTab({ url: '/pages/create/index' })
}

function goActionDetail(a: ActionItem) {
  setDraftAction(a.id)
  uni.navigateTo({ url: `/pages/action-detail/index?id=${a.id}` })
}
</script>

<style lang="scss" scoped>
.home {
  min-height: 100vh;
  padding-bottom: 240rpx;

  &__brand {
    font-size: $fs-h3;
    font-weight: 700;
    color: $color-text;
    letter-spacing: 1rpx;
  }
}

.hero {
  position: relative;
  padding: $sp-lg $page-padding $sp-md;

  &__glow {
    position: absolute;
    top: -120rpx;
    left: 0;
    right: 0;
    height: 420rpx;
    background: $grad-glow;
    pointer-events: none;
  }

  &__title {
    position: relative;
    display: block;
    font-size: 56rpx;
    font-weight: 700;
    color: $color-text;
  }

  &__sub {
    position: relative;
    display: block;
    margin-top: $sp-xs;
    font-size: $fs-sm;
    color: $color-text-2;
  }
}

.quick {
  display: flex;
  gap: $sp-md;
  padding: 0 $page-padding;

  &__item {
    flex: 1;
    display: flex;
    align-items: center;
    padding: $sp-md;
    border-radius: $radius-lg;
    background: $grad-card;
    border: 1rpx solid $color-border;
    &:active {
      opacity: 0.9;
    }
  }

  &__value {
    font-size: $fs-h2;
    font-weight: 700;
    color: $color-gold;
    margin-right: $sp-sm;

    &--blue {
      color: $color-accent;
    }
  }

  &__text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  &__label {
    font-size: $fs-body;
    color: $color-text;
    font-weight: 600;
  }

  &__hint {
    font-size: $fs-xs;
    color: $color-text-3;
    margin-top: 2rpx;
    @include text-ellipsis;
  }
}

.section {
  padding: $sp-xl $page-padding 0;

  &__head {
    @include flex-between;
    margin-bottom: $sp-md;
  }

  &__title {
    font-size: $fs-h3;
    font-weight: 700;
    color: $color-text;
  }
}

.tabs {
  display: flex;
  background: $color-card;
  border-radius: $radius-round;
  padding: 4rpx;
  border: 1rpx solid $color-border;

  &__item {
    padding: 8rpx 26rpx;
    font-size: $fs-sm;
    color: $color-text-2;
    border-radius: $radius-round;
    transition: all $transition-base;

    &.is-active {
      background: $grad-primary;
      color: #fff;
      font-weight: 600;
    }
  }
}

.grid {
  display: flex;
  flex-wrap: wrap;
  gap: $sp-md;

  &__item {
    width: calc((100% - #{$sp-md}) / 2);
  }
}

.skeleton {
  width: calc((100% - #{$sp-md}) / 2);
  height: 360rpx;
  border-radius: $radius-lg;
  background: $color-card;
  animation: pulse 1.2s infinite ease-in-out;
}

@keyframes pulse {
  0%,
  100% {
    opacity: 0.6;
  }
  50% {
    opacity: 1;
  }
}

.cta-bar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  padding: $sp-md $page-padding calc(#{$sp-md} + env(safe-area-inset-bottom));
  background: rgba(15, 17, 21, 0.9);
  backdrop-filter: blur(12px);
  border-top: 1rpx solid $color-border;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: $sp-md;
  z-index: 50;

  &__tip {
    display: flex;
    flex-direction: column;
    gap: 8rpx;
  }

  &__label {
    font-size: $fs-xs;
    color: $color-text-3;
  }

  &__btn {
    @include btn-primary;
    flex: 1;
    max-width: 360rpx;
  }
}
</style>
