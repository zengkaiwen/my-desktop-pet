<template>
  <view class="ledger">
    <nav-bar title="积分明细" />

    <view class="summary">
      <text class="summary__label">当前可用积分</text>
      <text class="summary__num">{{ credits }}</text>
    </view>

    <view v-if="list.length" class="list">
      <view v-for="item in list" :key="item.id" class="item">
        <view class="item__left">
          <text class="item__title">{{ item.title }}</text>
          <text class="item__time">{{ formatTime(item.createdAt) }}</text>
        </view>
        <view class="item__right">
          <text class="item__delta" :class="{ 'is-plus': item.delta > 0 }">
            {{ item.delta > 0 ? '+' : '' }}{{ item.delta }}
          </text>
          <text class="item__balance">余额 {{ item.balance }}</text>
        </view>
      </view>
    </view>

    <empty-state v-else title="暂无积分记录" desc="签到、看广告或充值后会显示在这里" />
  </view>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import type { LedgerItem } from '@/types'
import { api } from '@/services/api'
import { useUserStore } from '@/store/user'
import { formatTime } from '@/utils'

const { credits, refresh } = useUserStore()
const list = ref<LedgerItem[]>([])

onShow(async () => {
  refresh()
  try {
    list.value = await api.getCreditLedger()
  } catch (e) {
    console.error('[ledger] load failed', e)
  }
})
</script>

<style lang="scss" scoped>
.ledger {
  min-height: 100vh;
  padding: 0 $page-padding 60rpx;
}

.summary {
  padding: $sp-lg 0;
  display: flex;
  flex-direction: column;

  &__label {
    font-size: $fs-sm;
    color: $color-text-3;
  }

  &__num {
    margin-top: $sp-xs;
    font-size: 72rpx;
    font-weight: 700;
    color: $color-gold;
  }
}

.list {
  border-radius: $radius-lg;
  background: $color-card;
  border: 1rpx solid $color-border;
  overflow: hidden;
}

.item {
  @include flex-between;
  padding: $sp-md $sp-lg;
  border-bottom: 1rpx solid $color-border;

  &:last-child {
    border-bottom: none;
  }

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

  &__right {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
  }

  &__delta {
    font-size: $fs-h3;
    font-weight: 700;
    color: $color-text-2;

    &.is-plus {
      color: $color-success;
    }
  }

  &__balance {
    margin-top: 4rpx;
    font-size: $fs-xs;
    color: $color-text-3;
  }
}
</style>
