<template>
  <view class="credit-chip" @tap="emit('tap')">
    <view class="credit-chip__coin" />
    <text class="credit-chip__num">{{ credits }}</text>
    <text v-if="showPlus" class="credit-chip__plus">+</text>
  </view>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    credits: number
    showPlus?: boolean
  }>(),
  { showPlus: true },
)

const emit = defineEmits<{ (e: 'tap'): void }>()
</script>

<style lang="scss" scoped>
.credit-chip {
  display: inline-flex;
  align-items: center;
  height: 60rpx;
  padding: 0 22rpx 0 16rpx;
  border-radius: $radius-round;
  background: rgba(255, 197, 61, 0.12);
  border: 1rpx solid rgba(255, 197, 61, 0.3);

  &__coin {
    width: 28rpx;
    height: 28rpx;
    border-radius: $radius-round;
    background: $grad-gold;
    margin-right: 10rpx;
  }

  &__num {
    font-size: $fs-sm;
    font-weight: 700;
    color: $color-gold;
  }

  &__plus {
    margin-left: 10rpx;
    font-size: $fs-sm;
    color: $color-gold;
    font-weight: 700;
  }
}
</style>
