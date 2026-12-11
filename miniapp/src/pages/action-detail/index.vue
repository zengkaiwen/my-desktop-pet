<template>
  <view class="detail">
    <nav-bar title="动作详情" />

    <view v-if="action" class="detail__body">
      <view class="cover">
        <image class="cover__img" :src="action.cover" mode="aspectFill" />
        <view class="cover__shade" />
        <view class="cover__meta">
          <text class="cover__name">{{ action.name }}</text>
          <text class="cover__desc">{{ action.desc }}</text>
        </view>
      </view>

      <view class="tags">
        <text v-for="t in action.tags" :key="t" class="tags__item">{{ t }}</text>
        <text class="tags__item tags__item--dur">{{ action.duration }}s</text>
      </view>

      <view class="card">
        <view class="card__row">
          <text class="card__label">生成参考图</text>
          <cost-badge :cost="action.refCostCredits" size="sm" />
        </view>
        <view class="card__row">
          <text class="card__label">生成动作视频</text>
          <cost-badge :cost="action.costCredits" size="sm" />
        </view>
      </view>

      <view class="card">
        <text class="card__title">生成说明</text>
        <text class="card__text">· 上传一张宠物照片，先生成参考图，确认形象一致后再生成动作</text>
        <text class="card__text">· 生成的是 720×720、30fps 的透明背景循环动作</text>
        <text class="card__text">· 生成完成后可在「我的作品」复制下载链接，在电脑端下载</text>
      </view>
    </view>

    <view class="bottom">
      <view class="bottom__tip">
        <text class="bottom__label">完整生成消耗</text>
        <cost-badge :cost="totalCost" size="sm" />
      </view>
      <button class="bottom__btn" @tap="useAction">用这个动作生成</button>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import type { ActionItem } from '@/types'
import { api } from '@/services/api'
import { setDraftAction } from '@/store/draft'
import { toast } from '@/utils'

const action = ref<ActionItem | null>(null)
const totalCost = computed(() => (action.value ? action.value.refCostCredits + action.value.costCredits : 0))

onLoad(async (query) => {
  const id = (query as Record<string, string>)?.id
  setDraftAction(id || '')
  try {
    const list = await api.getActions()
    action.value = list.find((a) => a.id === id) || null
  } catch (e) {
    console.error('[action-detail] load failed', e)
  }
})

function useAction() {
  if (!action.value) {
    toast('动作不存在')
    return
  }
  setDraftAction(action.value.id)
  uni.switchTab({ url: '/pages/create/index' })
}
</script>

<style lang="scss" scoped>
.detail {
  min-height: 100vh;
  padding-bottom: 220rpx;

  &__body {
    padding: $sp-md $page-padding;
  }
}

.cover {
  position: relative;
  width: 100%;
  height: 640rpx;
  border-radius: $radius-xl;
  overflow: hidden;
  background: $color-card;

  &__img {
    width: 100%;
    height: 100%;
  }

  &__shade {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 320rpx;
    background: linear-gradient(180deg, rgba(15, 17, 21, 0) 0%, rgba(15, 17, 21, 0.9) 100%);
  }

  &__meta {
    position: absolute;
    left: $sp-lg;
    right: $sp-lg;
    bottom: $sp-lg;
    display: flex;
    flex-direction: column;
  }

  &__name {
    font-size: 44rpx;
    font-weight: 700;
    color: #fff;
  }

  &__desc {
    margin-top: 6rpx;
    font-size: $fs-sm;
    color: rgba(255, 255, 255, 0.75);
  }
}

.tags {
  display: flex;
  flex-wrap: wrap;
  gap: $sp-xs;
  margin: $sp-md 0;

  &__item {
    font-size: $fs-xs;
    color: $color-text-2;
    background: $color-card;
    border: 1rpx solid $color-border;
    padding: 6rpx 20rpx;
    border-radius: $radius-round;

    &--dur {
      color: $color-accent;
    }
  }
}

.card {
  margin-top: $sp-md;
  padding: $sp-lg;
  border-radius: $radius-lg;
  background: $color-card;
  border: 1rpx solid $color-border;

  &__row {
    @include flex-between;
    padding: 10rpx 0;
  }

  &__label {
    font-size: $fs-body;
    color: $color-text-2;
  }

  &__title {
    display: block;
    font-size: $fs-body;
    font-weight: 600;
    color: $color-text;
    margin-bottom: $sp-sm;
  }

  &__text {
    display: block;
    font-size: $fs-sm;
    color: $color-text-3;
    line-height: 1.8;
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
  }
}
</style>
