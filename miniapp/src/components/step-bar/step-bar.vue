<template>
  <view class="step-bar">
    <view v-for="(s, i) in steps" :key="s" class="step-bar__item">
      <view class="step-bar__dot" :class="{ 'is-done': i < current, 'is-active': i === current }">
        <view v-if="i < current" class="step-bar__tick" />
        <text v-else class="step-bar__idx">{{ i + 1 }}</text>
      </view>
      <text class="step-bar__label" :class="{ 'is-active': i === current }">{{ s }}</text>
      <view v-if="i < steps.length - 1" class="step-bar__line" :class="{ 'is-done': i < current }" />
    </view>
  </view>
</template>

<script setup lang="ts">
defineProps<{
  steps: string[]
  current: number
}>()
</script>

<style lang="scss" scoped>
.step-bar {
  display: flex;
  align-items: flex-start;
  padding: $sp-sm 0;

  &__item {
    position: relative;
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  &__dot {
    width: 48rpx;
    height: 48rpx;
    border-radius: $radius-round;
    @include flex-center;
    background: $color-card-2;
    border: 1rpx solid $color-border-strong;
    z-index: 1;
    transition: all $transition-base;

    &.is-active {
      background: $grad-primary;
      border-color: transparent;
      box-shadow: $shadow-glow;
    }
    &.is-done {
      background: $color-primary-deep;
      border-color: transparent;
    }
  }

  &__idx {
    font-size: $fs-sm;
    color: $color-text-2;
  }

  &__tick {
    width: 12rpx;
    height: 22rpx;
    border-right: 4rpx solid #fff;
    border-bottom: 4rpx solid #fff;
    transform: rotate(45deg) translate(-2rpx, -2rpx);
  }

  &__label {
    margin-top: $sp-xs;
    font-size: $fs-xs;
    color: $color-text-3;

    &.is-active {
      color: $color-text;
      font-weight: 600;
    }
  }

  &__line {
    position: absolute;
    top: 23rpx;
    left: 50%;
    right: -50%;
    height: 2rpx;
    background: $color-border-strong;
    z-index: 0;

    &.is-done {
      background: $color-primary;
    }
  }
}
</style>
