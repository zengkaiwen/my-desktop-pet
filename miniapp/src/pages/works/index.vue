<template>
  <view class="works">
    <nav-bar title="我的作品" />

    <view v-if="jobs.length" class="list">
      <view v-for="j in jobs" :key="j.id" class="work" @tap="goDetail(j)">
        <image class="work__thumb" :src="thumbOf(j)" mode="aspectFill" />
        <view class="work__body">
          <view class="work__head">
            <text class="work__name">{{ j.actionName }}</text>
            <text class="work__status" :class="statusClass(j)">{{ statusLabel(j) }}</text>
          </view>
          <text class="work__time">{{ formatTime(j.createdAt) }}</text>
          <view v-if="j.downloadUrl" class="work__actions" @tap.stop>
            <text class="work__copy" @tap="copyLink(j)">复制下载链接</text>
          </view>
        </view>
      </view>
    </view>

    <empty-state v-else title="还没有作品" desc="去生成第一个宠物动作吧" action-text="开始生成" @action="goCreate" />
  </view>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import type { Job } from '@/types'
import { api } from '@/services/api'
import { formatTime, toast } from '@/utils'

const jobs = ref<Job[]>([])

onShow(async () => {
  try {
    jobs.value = await api.getJobs()
  } catch (e) {
    console.error('[works] load failed', e)
  }
})

function thumbOf(j: Job): string {
  return j.outputVideo || j.refImage || j.sourceImage
}

function statusLabel(j: Job): string {
  const map: Record<string, string> = {
    queued: '排队中',
    generating_ref: '生成参考图',
    awaiting_confirm: '待确认',
    generating_video: '生成中',
    packaging: '打包中',
    success: '已完成',
    failed: '失败',
    canceled: '已取消',
  }
  return map[j.status] || '未知'
}

function statusClass(j: Job): string {
  if (j.status === 'success') return 'is-success'
  if (j.status === 'failed' || j.status === 'canceled') return 'is-failed'
  return 'is-running'
}

function goDetail(j: Job) {
  uni.navigateTo({ url: `/pages/job-detail/index?id=${j.id}` })
}

function copyLink(j: Job) {
  uni.setClipboardData({
    data: j.downloadUrl,
    success: () => toast('下载链接已复制', 'success'),
  })
}

function goCreate() {
  uni.switchTab({ url: '/pages/create/index' })
}
</script>

<style lang="scss" scoped>
.works {
  min-height: 100vh;
  padding: 0 $page-padding 60rpx;
}

.list {
  display: flex;
  flex-direction: column;
  gap: $sp-md;
  padding-top: $sp-md;
}

.work {
  display: flex;
  padding: $sp-md;
  border-radius: $radius-lg;
  background: $color-card;
  border: 1rpx solid $color-border;

  &:active {
    background: $color-card-2;
  }

  &__thumb {
    width: 140rpx;
    height: 140rpx;
    border-radius: $radius-md;
    background: $color-card-2;
    flex: 0 0 140rpx;
  }

  &__body {
    flex: 1;
    min-width: 0;
    margin-left: $sp-md;
    display: flex;
    flex-direction: column;
  }

  &__head {
    @include flex-between;
  }

  &__name {
    font-size: $fs-body;
    font-weight: 600;
    color: $color-text;
  }

  &__status {
    font-size: $fs-xs;

    &.is-success {
      color: $color-success;
    }
    &.is-failed {
      color: $color-danger;
    }
    &.is-running {
      color: $color-primary-light;
    }
  }

  &__time {
    margin-top: 6rpx;
    font-size: $fs-xs;
    color: $color-text-3;
  }

  &__actions {
    margin-top: auto;
    display: flex;
  }

  &__copy {
    font-size: $fs-xs;
    color: $color-accent;
    padding: 6rpx 20rpx;
    border-radius: $radius-round;
    border: 1rpx solid rgba(90, 169, 255, 0.4);
  }
}
</style>
