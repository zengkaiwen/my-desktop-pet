<template>
  <view class="nav-bar">
    <view class="nav-bar__fixed" :style="{ background: bg }">
      <view :style="{ height: statusBarHeight + 'px' }" />
      <view class="nav-bar__bar">
        <view class="nav-bar__left">
          <view v-if="showBack" class="nav-bar__back" @tap="onBack">
            <view class="nav-bar__chevron" />
          </view>
          <slot name="left" />
        </view>
        <view class="nav-bar__title">
          <slot>{{ title }}</slot>
        </view>
        <view class="nav-bar__right">
          <slot name="right" />
        </view>
      </view>
    </view>
    <!-- 占位，避免固定定位遮挡内容 -->
    <view :style="{ height: statusBarHeight + 44 + 'px' }" />
  </view>
</template>

<script setup lang="ts">
import { ref } from 'vue'

const props = withDefaults(
  defineProps<{
    title?: string
    showBack?: boolean
    bg?: string
    /** 无上一页时是否回到首页 tab */
    fallbackTab?: boolean
  }>(),
  { title: '', showBack: true, bg: '#0f1115', fallbackTab: true },
)

const statusBarHeight = ref(20)
try {
  statusBarHeight.value = uni.getSystemInfoSync().statusBarHeight || 20
} catch (e) {
  statusBarHeight.value = 20
}

function onBack() {
  const pages = getCurrentPages()
  if (pages.length > 1) {
    uni.navigateBack()
  } else if (props.fallbackTab) {
    uni.switchTab({ url: '/pages/home/index' })
  } else {
    uni.reLaunch({ url: '/pages/home/index' })
  }
}
</script>

<style lang="scss" scoped>
.nav-bar {
  &__fixed {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    z-index: 100;
  }

  &__bar {
    position: relative;
    height: 44px;
    display: flex;
    align-items: center;
    padding: 0 $page-padding;
  }

  &__left {
    display: flex;
    align-items: center;
    min-width: 120rpx;
  }

  &__back {
    width: 64rpx;
    height: 64rpx;
    margin-left: -14rpx;
    @include flex-center;
    border-radius: $radius-round;
    transition: background $transition-base;
    &:active {
      background: rgba(255, 255, 255, 0.06);
    }
  }

  /* CSS 绘制的返回箭头，避免依赖图标字体 */
  &__chevron {
    width: 18rpx;
    height: 18rpx;
    border-left: 4rpx solid $color-text;
    border-bottom: 4rpx solid $color-text;
    transform: rotate(45deg);
    margin-left: 6rpx;
  }

  &__title {
    flex: 1;
    text-align: center;
    font-size: $fs-h3;
    font-weight: 600;
    color: $color-text;
    @include text-ellipsis;
  }

  &__right {
    min-width: 120rpx;
    display: flex;
    align-items: center;
    justify-content: flex-end;
  }
}
</style>
