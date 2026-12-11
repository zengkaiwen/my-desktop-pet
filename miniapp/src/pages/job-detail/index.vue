<template>
  <view class="job">
    <nav-bar title="生成结果" />

    <view v-if="job" class="job__body">
      <view class="status">
        <text class="status__badge" :class="statusClass">{{ statusLabel }}</text>
        <text class="status__name">{{ job.actionName }}</text>
        <text class="status__time">{{ formatTime(job.createdAt) }}</text>
      </view>

      <view v-if="inProgress" class="progress">
        <view class="progress-bar">
          <view class="progress-bar__inner" :style="{ width: job.progress + '%' }" />
        </view>
        <text class="progress__num">{{ job.progress }}%</text>
        <text class="progress__tip">任务后台执行中，可稍后回来查看</text>
      </view>

      <template v-else-if="job.status === 'success'">
        <view class="preview">
          <image v-if="job.outputVideo" class="preview__img" :src="job.outputVideo" mode="aspectFit" />
        </view>

        <view class="download">
          <text class="download__label">下载链接（复制到电脑端下载）</text>
          <view class="download__row">
            <text class="download__url">{{ job.downloadUrl }}</text>
            <button class="download__copy" @tap="copyLink">复制</button>
          </view>
          <text class="download__name">{{ job.downloadName }}</text>
        </view>

        <view class="ref">
          <text class="ref__label">参考图</text>
          <image class="ref__img" :src="job.refImage" mode="aspectFit" />
        </view>
      </template>

      <view v-else class="failed">
        <text class="failed__title">生成失败</text>
        <text class="failed__msg">{{ job.error || '请稍后重试' }}</text>
      </view>
    </view>

    <empty-state v-else title="任务不存在" desc="可能已被删除，请重新生成" />
  </view>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import type { Job } from '@/types'
import { api } from '@/services/api'
import { formatTime, toast } from '@/utils'

const job = ref<Job | null>(null)
let timer: ReturnType<typeof setInterval> | null = null

const inProgress = computed(() =>
  ['queued', 'generating_ref', 'generating_video', 'packaging'].includes(job.value?.status || ''),
)

const statusLabel = computed(() => {
  const map: Record<string, string> = {
    queued: '排队中',
    generating_ref: '生成参考图',
    awaiting_confirm: '待确认',
    generating_video: '生成中',
    packaging: '打包中',
    success: '已完成',
    failed: '已失败',
    canceled: '已取消',
  }
  return map[job.value?.status || ''] || '未知'
})

const statusClass = computed(() => {
  if (job.value?.status === 'success') return 'is-success'
  if (job.value?.status === 'failed') return 'is-failed'
  return 'is-running'
})

onLoad(async (query) => {
  const id = (query as Record<string, string>)?.id
  if (!id) return
  await load(id)
})

onUnmounted(stopPolling)

async function load(id: string) {
  try {
    job.value = (await api.getJob(id)) || null
    if (inProgress.value) startPolling(id)
  } catch (e) {
    console.error('[job-detail] load failed', e)
  }
}

function startPolling(id: string) {
  stopPolling()
  timer = setInterval(async () => {
    try {
      const j = await api.getJob(id)
      if (!j) return
      job.value = j
      if (!inProgress.value) stopPolling()
    } catch (e) {
      /* ignore */
    }
  }, 1000)
}

function stopPolling() {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
}

function copyLink() {
  if (!job.value?.downloadUrl) return
  uni.setClipboardData({
    data: job.value.downloadUrl,
    success: () => toast('下载链接已复制', 'success'),
  })
}
</script>

<style lang="scss" scoped>
.job {
  min-height: 100vh;

  &__body {
    padding: $sp-md $page-padding 60rpx;
  }
}

.status {
  text-align: center;
  padding: $sp-lg 0;

  &__badge {
    display: inline-block;
    padding: 6rpx 26rpx;
    border-radius: $radius-round;
    font-size: $fs-sm;

    &.is-success {
      background: rgba(52, 211, 153, 0.15);
      color: $color-success;
    }
    &.is-failed {
      background: rgba(248, 113, 113, 0.15);
      color: $color-danger;
    }
    &.is-running {
      background: rgba(110, 91, 255, 0.15);
      color: $color-primary-light;
    }
  }

  &__name {
    display: block;
    margin-top: $sp-sm;
    font-size: $fs-h2;
    font-weight: 700;
    color: $color-text;
  }

  &__time {
    display: block;
    margin-top: 6rpx;
    font-size: $fs-xs;
    color: $color-text-3;
  }
}

.progress {
  padding: $sp-xl 0;
  display: flex;
  flex-direction: column;
  align-items: center;

  &-bar {
    width: 100%;
    height: 14rpx;
    border-radius: $radius-round;
    background: $color-card-2;
    overflow: hidden;

    &__inner {
      height: 100%;
      background: $grad-primary;
      border-radius: $radius-round;
      transition: width 0.4s ease;
    }
  }

  &__num {
    margin-top: $sp-md;
    font-size: $fs-h2;
    font-weight: 700;
    color: $color-text;
  }

  &__tip {
    margin-top: $sp-xs;
    font-size: $fs-xs;
    color: $color-text-3;
  }
}

.preview {
  width: 100%;
  height: 640rpx;
  border-radius: $radius-lg;
  background: $color-card;
  border: 1rpx solid $color-border;
  overflow: hidden;
  @include flex-center;

  &__img {
    width: 100%;
    height: 100%;
  }
}

.download {
  margin-top: $sp-lg;
  padding: $sp-md;
  border-radius: $radius-lg;
  background: $color-card;
  border: 1rpx solid $color-border;

  &__label {
    display: block;
    font-size: $fs-sm;
    color: $color-text-3;
    margin-bottom: $sp-sm;
  }

  &__row {
    display: flex;
    align-items: center;
    gap: $sp-sm;
  }

  &__url {
    flex: 1;
    min-width: 0;
    font-size: $fs-sm;
    color: $color-accent;
    @include text-ellipsis;
  }

  &__copy {
    @include btn-reset;
    flex: 0 0 auto;
    padding: 0 28rpx;
    height: 60rpx;
    line-height: 60rpx;
    border-radius: $radius-round;
    background: $color-primary;
    color: #fff;
    font-size: $fs-sm;
  }

  &__name {
    display: block;
    margin-top: $sp-sm;
    font-size: $fs-xs;
    color: $color-text-3;
  }
}

.ref {
  margin-top: $sp-lg;

  &__label {
    display: block;
    font-size: $fs-sm;
    color: $color-text-3;
    margin-bottom: $sp-sm;
  }

  &__img {
    width: 320rpx;
    height: 320rpx;
    border-radius: $radius-md;
    background: $color-card;
    border: 1rpx solid $color-border;
  }
}

.failed {
  padding: $sp-xxl 0;
  text-align: center;

  &__title {
    display: block;
    font-size: $fs-h3;
    font-weight: 700;
    color: $color-danger;
  }

  &__msg {
    display: block;
    margin-top: $sp-xs;
    font-size: $fs-sm;
    color: $color-text-3;
  }
}
</style>
