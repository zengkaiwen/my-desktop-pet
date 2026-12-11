<template>
  <view class="empty">
    <view class="empty__icon">
      <slot name="icon">
        <view class="empty__box" />
      </slot>
    </view>
    <text class="empty__title">{{ title }}</text>
    <text v-if="desc" class="empty__desc">{{ desc }}</text>
    <button v-if="actionText" class="empty__btn" @tap="emit('action')">{{ actionText }}</button>
  </view>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    title?: string
    desc?: string
    actionText?: string
  }>(),
  { title: '暂无内容', desc: '', actionText: '' },
)

const emit = defineEmits<{ (e: 'action'): void }>()
</script>

<style lang="scss" scoped>
.empty {
  padding: $sp-xxl $sp-lg;
  display: flex;
  flex-direction: column;
  align-items: center;

  &__icon {
    width: 160rpx;
    height: 160rpx;
    @include flex-center;
    margin-bottom: $sp-md;
  }

  &__box {
    width: 120rpx;
    height: 120rpx;
    border-radius: $radius-lg;
    border: 2rpx dashed $color-border-strong;
    background: $color-card;
  }

  &__title {
    font-size: $fs-body;
    color: $color-text-2;
    font-weight: 600;
  }

  &__desc {
    margin-top: $sp-xs;
    font-size: $fs-sm;
    color: $color-text-3;
    text-align: center;
    line-height: 1.6;
  }

  &__btn {
    @include btn-ghost;
    margin-top: $sp-lg;
    height: 72rpx;
    line-height: 72rpx;
    padding: 0 $sp-xl;
    font-size: $fs-body;
    color: $color-primary-light;
    border: 1rpx solid $color-primary;
  }
}
</style>
