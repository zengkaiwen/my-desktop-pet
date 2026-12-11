<template>
  <view class="mine">
    <nav-bar title="我的" :show-back="false" />

    <view class="profile">
      <image class="profile__avatar" :src="avatar || defaultAvatar" mode="aspectFill" />
      <view class="profile__info">
        <text class="profile__name">{{ nickname }}</text>
        <text class="profile__id">ID: {{ shortId }}</text>
      </view>
    </view>

    <view class="wallet" @tap="goCredits">
      <view class="wallet__item">
        <text class="wallet__num">{{ credits }}</text>
        <text class="wallet__label">可用积分</text>
      </view>
      <view class="wallet__divider" />
      <view class="wallet__item">
        <text class="wallet__num">{{ user?.signStreak || 0 }}</text>
        <text class="wallet__label">连续签到</text>
      </view>
      <view class="wallet__btn">积分中心</view>
    </view>

    <view class="menu">
      <view v-for="m in menus" :key="m.key" class="menu__item" @tap="onMenu(m)">
        <text class="menu__label">{{ m.label }}</text>
        <view class="menu__right">
          <text v-if="m.extra" class="menu__extra">{{ m.extra }}</text>
          <view class="menu__arrow" />
        </view>
      </view>
    </view>

    <view class="footer">
      <text class="footer__ver">Animapet 动作工坊 v1.0.0</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import type { Job } from '@/types'
import { api } from '@/services/api'
import { useUserStore } from '@/store/user'

const { credits, user, nickname, avatar, refresh } = useUserStore()
const defaultAvatar = 'https://picsum.photos/id/64/200/200'

const worksCount = ref(0)

const shortId = computed(() => (user.value?.openid || '').slice(-8) || '—')

const menus = computed(() => [
  { key: 'works', label: '我的作品', extra: worksCount.value ? `${worksCount.value} 个` : '' },
  { key: 'ledger', label: '积分明细', extra: '' },
  { key: 'recharge', label: '购买积分', extra: '1 元 = 10 积分' },
  { key: 'agreement', label: '用户协议与隐私', extra: '' },
])

onShow(async () => {
  refresh()
  try {
    const jobs: Job[] = await api.getJobs()
    worksCount.value = jobs.filter((j) => j.status === 'success').length
  } catch (e) {
    console.error('[mine] load jobs failed', e)
  }
})

function goCredits() {
  uni.switchTab({ url: '/pages/credits/index' })
}

function onMenu(m: { key: string }) {
  const routes: Record<string, string> = {
    works: '/pages/works/index',
    ledger: '/pages/ledger/index',
    recharge: '/pages/recharge/index',
    agreement: '/pages/agreement/index',
  }
  const url = routes[m.key]
  if (url) uni.navigateTo({ url })
}
</script>

<style lang="scss" scoped>
.mine {
  min-height: 100vh;
  padding: 0 $page-padding 60rpx;
}

.profile {
  display: flex;
  align-items: center;
  padding: $sp-lg 0;

  &__avatar {
    width: 128rpx;
    height: 128rpx;
    border-radius: $radius-round;
    background: $color-card;
    border: 2rpx solid $color-border;
  }

  &__info {
    margin-left: $sp-md;
    display: flex;
    flex-direction: column;
  }

  &__name {
    font-size: $fs-h2;
    font-weight: 700;
    color: $color-text;
  }

  &__id {
    margin-top: 6rpx;
    font-size: $fs-xs;
    color: $color-text-3;
  }
}

.wallet {
  display: flex;
  align-items: center;
  padding: $sp-lg;
  border-radius: $radius-lg;
  background: $grad-card;
  border: 1rpx solid $color-border;

  &__item {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  &__num {
    font-size: $fs-h2;
    font-weight: 700;
    color: $color-gold;
  }

  &__label {
    margin-top: 4rpx;
    font-size: $fs-xs;
    color: $color-text-3;
  }

  &__divider {
    width: 1rpx;
    height: 60rpx;
    background: $color-border;
  }

  &__btn {
    margin-left: $sp-md;
    padding: 10rpx 26rpx;
    border-radius: $radius-round;
    background: rgba(110, 91, 255, 0.15);
    color: $color-primary-light;
    font-size: $fs-sm;
  }
}

.menu {
  margin-top: $sp-lg;
  border-radius: $radius-lg;
  background: $color-card;
  border: 1rpx solid $color-border;
  overflow: hidden;

  &__item {
    @include flex-between;
    padding: $sp-md $sp-lg;
    border-bottom: 1rpx solid $color-border;

    &:last-child {
      border-bottom: none;
    }
    &:active {
      background: $color-card-2;
    }
  }

  &__label {
    font-size: $fs-body;
    color: $color-text;
  }

  &__right {
    display: flex;
    align-items: center;
    gap: $sp-sm;
  }

  &__extra {
    font-size: $fs-xs;
    color: $color-text-3;
  }

  &__arrow {
    width: 16rpx;
    height: 16rpx;
    border-top: 3rpx solid $color-text-3;
    border-right: 3rpx solid $color-text-3;
    transform: rotate(45deg);
  }
}

.footer {
  margin-top: $sp-xxl;
  @include flex-center;

  &__ver {
    font-size: $fs-xs;
    color: $color-text-4;
  }
}
</style>
