<template>
  <view class="cost-badge" :class="[`cost-badge--${size}`, { 'is-warn': warn }]">
    <text class="cost-badge__label">{{ label }}</text>
    <view class="cost-badge__value">
      <text class="cost-badge__num">{{ cost }}</text>
      <text class="cost-badge__unit">积分</text>
    </view>
  </view>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    cost: number
    label?: string
    size?: 'sm' | 'md' | 'lg'
    warn?: boolean
  }>(),
  { label: '本次消耗', size: 'md', warn: false },
)
</script>

<style lang="scss" scoped>
.cost-badge {
  display: inline-flex;
  align-items: center;
  gap: $sp-sm;
  padding: 8rpx 20rpx;
  border-radius: $radius-round;
  background: rgba(255, 197, 61, 0.12);
  border: 1rpx solid rgba(255, 197, 61, 0.35);

  &.is-warn {
    background: rgba(248, 113, 113, 0.12);
    border-color: rgba(248, 113, 113, 0.4);
    .cost-badge__num,
    .cost-badge__unit,
    .cost-badge__label {
      color: $color-danger;
    }
  }

  &__label {
    font-size: $fs-sm;
    color: $color-gold-deep;
  }

  &__value {
    display: flex;
    align-items: baseline;
  }

  &__num {
    font-size: $fs-h2;
    font-weight: 700;
    color: $color-gold;
    line-height: 1;
  }

  &__unit {
    font-size: $fs-xs;
    color: $color-gold;
    margin-left: 4rpx;
  }

  &--sm {
    padding: 4rpx 14rpx;
    .cost-badge__num {
      font-size: $fs-body;
    }
    .cost-badge__label {
      font-size: $fs-xs;
    }
  }
}
</style>
