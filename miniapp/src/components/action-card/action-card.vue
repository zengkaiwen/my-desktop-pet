<template>
  <view class="action-card" :class="`action-card--${layout}`" @tap="onTap">
    <view class="action-card__cover">
      <image class="action-card__img" :src="action.cover" mode="aspectFill" />
      <view class="action-card__cost">
        <text class="action-card__cost-num">{{ action.costCredits }}</text>
        <text class="action-card__cost-unit">积分</text>
      </view>
    </view>
    <view class="action-card__body">
      <view class="action-card__head">
        <text class="action-card__name">{{ action.name }}</text>
        <view v-if="active" class="action-card__check" />
      </view>
      <text class="action-card__desc">{{ action.desc }}</text>
      <view class="action-card__tags">
        <text v-for="t in action.tags" :key="t" class="action-card__tag">{{ t }}</text>
        <text class="action-card__tag action-card__tag--dur">{{ action.duration }}s</text>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import type { ActionItem } from '@/types'

const props = withDefaults(
  defineProps<{
    action: ActionItem
    layout?: 'grid' | 'row'
    active?: boolean
  }>(),
  { layout: 'grid', active: false },
)

const emit = defineEmits<{ (e: 'tap', action: ActionItem): void }>()

function onTap() {
  emit('tap', props.action)
}
</script>

<style lang="scss" scoped>
.action-card {
  background: $color-card;
  border: 1rpx solid $color-border;
  border-radius: $radius-lg;
  overflow: hidden;
  transition: transform $transition-base, border-color $transition-base;

  &:active {
    transform: scale(0.98);
  }

  &__cover {
    position: relative;
    width: 100%;
    background: $color-card-2;
  }

  &__img {
    width: 100%;
    display: block;
  }

  &__cost {
    position: absolute;
    right: $sp-sm;
    top: $sp-sm;
    padding: 2rpx 14rpx;
    border-radius: $radius-round;
    background: rgba(0, 0, 0, 0.55);
    display: flex;
    align-items: baseline;
  }

  &__cost-num {
    color: $color-gold;
    font-size: $fs-sm;
    font-weight: 700;
  }

  &__cost-unit {
    color: $color-gold;
    font-size: $fs-xs;
    margin-left: 2rpx;
  }

  &__body {
    padding: $sp-sm $sp-sm $sp-md;
  }

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  &__name {
    font-size: $fs-body;
    font-weight: 600;
    color: $color-text;
  }

  &__check {
    width: 32rpx;
    height: 32rpx;
    border-radius: $radius-round;
    background: $color-primary;
    position: relative;
    &::after {
      content: '';
      position: absolute;
      left: 11rpx;
      top: 6rpx;
      width: 8rpx;
      height: 15rpx;
      border-right: 3rpx solid #fff;
      border-bottom: 3rpx solid #fff;
      transform: rotate(45deg);
    }
  }

  &__desc {
    display: block;
    margin-top: 6rpx;
    color: $color-text-2;
    font-size: $fs-sm;
    @include text-ellipsis;
  }

  &__tags {
    margin-top: $sp-sm;
    display: flex;
    flex-wrap: wrap;
    gap: 8rpx;
  }

  &__tag {
    font-size: $fs-xs;
    color: $color-text-3;
    background: $color-card-2;
    padding: 2rpx 12rpx;
    border-radius: $radius-sm;
    &--dur {
      color: $color-accent;
    }
  }

  /* 横向列表布局 */
  &--row {
    display: flex;
    align-items: center;

    .action-card__cover {
      width: 180rpx;
      flex: 0 0 180rpx;
      height: 180rpx;
    }
    .action-card__img {
      height: 180rpx;
    }
    .action-card__body {
      flex: 1;
      padding: $sp-sm $sp-md;
      min-width: 0;
    }
    .action-card__desc {
      white-space: normal;
    }
  }

  /* 网格布局：固定高度封面 */
  &--grid {
    .action-card__cover {
      height: 300rpx;
    }
    .action-card__img {
      width: 100%;
      height: 100%;
    }
  }
}
</style>
