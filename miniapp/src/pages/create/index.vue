<template>
  <view class="create">
    <nav-bar title="生成动作">
      <template #right>
        <credit-chip :credits="credits" @tap="goCredits" />
      </template>
    </nav-bar>

    <step-bar class="create__steps" :steps="steps" :current="step" />

    <!-- 步骤 0：选择动作 -->
    <view v-if="step === 0" class="panel">
      <view class="panel__head">
        <text class="panel__title">选择要生成的动作</text>
        <view class="tabs">
          <text
            v-for="t in speciesTabs"
            :key="t.value"
            class="tabs__item"
            :class="{ 'is-active': species === t.value }"
            @tap="switchSpecies(t.value)"
          >
            {{ t.label }}
          </text>
        </view>
      </view>
      <view class="list">
        <action-card
          v-for="a in actions"
          :key="a.id"
          layout="row"
          :action="a"
          :active="selected?.id === a.id"
          @tap="pickAction"
        />
      </view>
      <empty-state v-if="!loading && !actions.length" title="暂无可用动作" />
    </view>

    <!-- 步骤 1：上传照片 -->
    <view v-else-if="step === 1" class="panel">
      <text class="panel__title">上传宠物照片</text>
      <text class="panel__hint">建议选择正面、主体清晰、背景干净的照片，效果更佳</text>

      <view class="upload" :class="{ 'has-image': !!sourceImage }" @tap="choosePhoto">
        <image v-if="sourceImage" class="upload__img" :src="sourceImage" mode="aspectFit" />
        <view v-else class="upload__placeholder">
          <view class="upload__plus" />
          <text class="upload__text">点击选择照片</text>
        </view>
        <view v-if="sourceImage" class="upload__change">替换照片</view>
      </view>

      <view class="tip-box">
        <text class="tip-box__title">已选动作：{{ selected?.name }}</text>
        <view class="tip-box__row">
          <text class="tip-box__label">生成参考图</text>
          <cost-badge :cost="selected?.refCostCredits || 0" size="sm" />
        </view>
        <view class="tip-box__row">
          <text class="tip-box__label">生成动作</text>
          <cost-badge :cost="selected?.costCredits || 0" size="sm" />
        </view>
      </view>
    </view>

    <!-- 步骤 2：参考图确认 -->
    <view v-else-if="step === 2" class="panel">
      <text class="panel__title">确认参考图</text>
      <text class="panel__hint">检查形象是否一致，不满意可重新生成（会再次消耗积分）</text>

      <view class="preview">
        <image v-if="job?.refImage" class="preview__img" :src="job.refImage" mode="aspectFit" />
        <view v-else class="preview__loading">
          <text>参考图生成中…</text>
        </view>
      </view>

      <view class="panel__actions">
        <button class="btn-ghost" @tap="doGenerateRef(true)">重新生成</button>
        <button class="btn-primary" @tap="step = 3">下一步</button>
      </view>
      <view class="cost-note">
        <text class="cost-note__text">重新生成将再消耗</text>
        <cost-badge :cost="selected?.refCostCredits || 0" size="sm" />
      </view>
    </view>

    <!-- 步骤 3：生成动作 -->
    <view v-else-if="step === 3" class="panel">
      <text class="panel__title">生成动作视频</text>
      <text class="panel__hint">确认参考图无误后，开始生成 {{ selected?.duration }}s 动作</text>

      <view v-if="!job || job.status === 'awaiting_confirm'" class="gen-ready">
        <view class="gen-ready__preview">
          <image v-if="job?.refImage" class="gen-ready__img" :src="job.refImage" mode="aspectFit" />
        </view>
        <view class="gen-ready__cost">
          <text class="gen-ready__label">本次消耗</text>
          <cost-badge :cost="selected?.costCredits || 0" size="lg" />
        </view>
      </view>

      <view v-else class="progress-box">
        <view class="progress-ring">
          <text class="progress-ring__num">{{ progress }}%</text>
        </view>
        <text class="progress-box__label">{{ statusText }}</text>
        <view class="progress-bar">
          <view class="progress-bar__inner" :style="{ width: progress + '%' }" />
        </view>
        <text class="progress-box__tip">任务在后台执行，可退出页面稍后在「我的作品」查看</text>
      </view>
    </view>

    <!-- 步骤 4：完成 -->
    <view v-else class="panel">
      <view class="done">
        <view class="done__badge">生成完成</view>
        <text class="done__title">{{ job?.actionName }}</text>
      </view>

      <view class="preview">
        <image v-if="job?.outputVideo" class="preview__img" :src="job.outputVideo" mode="aspectFit" />
        <view v-else class="preview__loading"><text>预览加载中…</text></view>
      </view>

      <view class="download">
        <text class="download__label">下载链接（复制到电脑端下载）</text>
        <view class="download__row">
          <text class="download__url">{{ job?.downloadUrl }}</text>
          <button class="download__copy" @tap="copyLink">复制</button>
        </view>
        <text class="download__name">{{ job?.downloadName }}</text>
      </view>

      <view class="panel__actions">
        <button class="btn-ghost" @tap="goWorks">我的作品</button>
        <button class="btn-primary" @tap="resetFlow">再生成一个</button>
      </view>
    </view>

    <!-- 底部操作条（步骤 0 / 1） -->
    <view v-if="step <= 1" class="bottom">
      <button v-if="step === 1" class="btn-ghost bottom__half" @tap="step = 0">上一步</button>
      <button
        v-if="step === 1"
        class="btn-primary bottom__half"
        :class="{ 'is-disabled': !sourceImage }"
        @tap="doGenerateRef(false)"
      >
        生成参考图
      </button>
    </view>

    <!-- 底部操作条（步骤 3：确认开始生成动作） -->
    <view v-if="step === 3 && (!job || job.status === 'awaiting_confirm')" class="bottom">
      <button class="btn-ghost bottom__half" @tap="step = 2">上一步</button>
      <button class="btn-primary bottom__half" @tap="doGenerateAction">开始生成动作</button>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import type { ActionItem, Job, Species } from '@/types'
import { api } from '@/services/api'
import { uploadImage } from '@/services/cloud'
import { useUserStore } from '@/store/user'
import { takeDraftAction } from '@/store/draft'
import { errMsg, toast } from '@/utils'

const { credits, refresh } = useUserStore()

const steps = ['选动作', '传照片', '参考图', '生成动作', '完成']
const speciesTabs: { label: string; value: Species }[] = [
  { label: '猫咪', value: 'cat' },
  { label: '狗狗', value: 'dog' },
]

const step = ref(0)
const species = ref<Species>('cat')
const actions = ref<ActionItem[]>([])
const loading = ref(false)

const selected = ref<ActionItem | null>(null)
const sourceImage = ref('')
const job = ref<Job | null>(null)
const busy = ref(false)
const progress = ref(0)
const refIndex = ref(0)

const statusText = computed(() => {
  const s = job.value?.status
  if (s === 'generating_video') return '正在生成动作视频…'
  if (s === 'packaging') return '正在打包资源…'
  return '排队中…'
})

async function loadActions() {
  loading.value = true
  try {
    actions.value = await api.getActions(species.value)
  } catch (e) {
    console.error('[create] load actions failed', e)
  } finally {
    loading.value = false
  }
}

watch(species, loadActions)

onShow(async () => {
  const draftId = takeDraftAction()
  await loadActions()
  if (draftId && !job.value && !sourceImage.value) {
    const a = actions.value.find((x) => x.id === draftId)
    if (a) {
      species.value = a.species
      selected.value = a
      step.value = 1
    }
  }
})

onUnmounted(stopPolling)

function switchSpecies(v: Species) {
  species.value = v
  selected.value = null
}

function pickAction(a: ActionItem) {
  selected.value = a
  step.value = 1
}

function getCreditTips(): string {
  return `当前 ${credits.value} 积分`
}

/** 选择照片 */
function choosePhoto() {
  uni.chooseImage({
    count: 1,
    sizeType: ['compressed'],
    sourceType: ['album', 'camera'],
    success: async (res) => {
      const path = res.tempFilePaths[0] as unknown as string
      uni.showLoading({ title: '上传中…', mask: true })
      try {
        sourceImage.value = await uploadImage(path)
        toast('照片已就绪', 'success')
      } catch (e) {
        toast(errMsg(e))
      } finally {
        uni.hideLoading()
      }
    },
    fail: () => {},
  })
}

/** 消耗确认弹窗 */
function confirmCost(title: string, cost: number, extra = ''): Promise<boolean> {
  return new Promise((resolve) => {
    uni.showModal({
      title,
      content: `本次将消耗 ${cost} 积分\n${getCreditTips()}${extra ? '\n' + extra : ''}`,
      confirmText: '确认消耗',
      cancelText: '再想想',
      confirmColor: '#6e5bff',
      success: (r) => resolve(!!r.confirm),
      fail: () => resolve(false),
    })
  })
}

async function ensureJob(): Promise<Job> {
  if (!selected.value) throw new Error('请先选择动作')
  if (!sourceImage.value) throw new Error('请先上传照片')
  if (job.value) return job.value
  job.value = await api.createJob({ actionId: selected.value.id, sourceImage: sourceImage.value })
  return job.value
}

/** 生成 / 重新生成参考图 */
async function doGenerateRef(regen: boolean) {
  if (busy.value || !selected.value) return
  if (!sourceImage.value) {
    toast('请先上传照片')
    return
  }
  const cost = selected.value.refCostCredits
  const ok = await confirmCost(regen ? '重新生成参考图' : '生成参考图', cost, regen ? '将重新生成并替换当前参考图' : '')
  if (!ok) return

  busy.value = true
  uni.showLoading({ title: regen ? '重新生成中…' : '生成中…', mask: true })
  try {
    const j = await ensureJob()
    refIndex.value += 1
    job.value = await api.generateRef(j.id, refIndex.value)
    await refresh()
    step.value = 2
    toast('参考图已生成', 'success')
  } catch (e) {
    toast(errMsg(e))
  } finally {
    uni.hideLoading()
    busy.value = false
  }
}

/** 生成动作视频 */
async function doGenerateAction() {
  if (busy.value || !selected.value || !job.value) return
  const cost = selected.value.costCredits
  const ok = await confirmCost('生成动作', cost, '生成完成后可在「我的作品」下载')
  if (!ok) return

  busy.value = true
  uni.showLoading({ title: '提交任务…', mask: true })
  try {
    job.value = await api.generateAction(job.value.id)
    await refresh()
    progress.value = job.value.progress
    uni.hideLoading()
    startPolling()
  } catch (e) {
    uni.hideLoading()
    toast(errMsg(e))
  } finally {
    busy.value = false
  }
}

let timer: ReturnType<typeof setInterval> | null = null

function startPolling() {
  stopPolling()
  timer = setInterval(async () => {
    if (!job.value) return
    try {
      const j = await api.getJob(job.value.id)
      if (!j) return
      job.value = j
      progress.value = j.progress
      if (j.status === 'success') {
        stopPolling()
        step.value = 4
        refresh()
      } else if (j.status === 'failed' || j.status === 'canceled') {
        stopPolling()
        toast(j.error || '生成失败，请重试')
      }
    } catch (e) {
      /* 轮询失败静默重试 */
    }
  }, 800)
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

function goCredits() {
  uni.switchTab({ url: '/pages/credits/index' })
}

function goWorks() {
  uni.navigateTo({ url: '/pages/works/index' })
}

function resetFlow() {
  stopPolling()
  step.value = 0
  selected.value = null
  sourceImage.value = ''
  job.value = null
  progress.value = 0
  refIndex.value = 0
}
</script>

<style lang="scss" scoped>
.create {
  min-height: 100vh;
  padding-bottom: 220rpx;

  &__steps {
    padding: $sp-md $page-padding 0;
  }
}

.panel {
  padding: $sp-lg $page-padding;

  &__head {
    @include flex-between;
    margin-bottom: $sp-md;
  }

  &__title {
    display: block;
    font-size: $fs-h2;
    font-weight: 700;
    color: $color-text;
    margin-bottom: $sp-xs;
  }

  &__hint {
    display: block;
    font-size: $fs-sm;
    color: $color-text-3;
    line-height: 1.6;
    margin-bottom: $sp-md;
  }

  &__actions {
    display: flex;
    gap: $sp-md;
    margin-top: $sp-lg;

    button {
      flex: 1;
    }
  }
}

.tabs {
  display: flex;
  background: $color-card;
  border-radius: $radius-round;
  padding: 4rpx;
  border: 1rpx solid $color-border;

  &__item {
    padding: 8rpx 26rpx;
    font-size: $fs-sm;
    color: $color-text-2;
    border-radius: $radius-round;

    &.is-active {
      background: $grad-primary;
      color: #fff;
      font-weight: 600;
    }
  }
}

.list {
  display: flex;
  flex-direction: column;
  gap: $sp-md;
}

.upload {
  position: relative;
  width: 100%;
  height: 640rpx;
  border-radius: $radius-lg;
  border: 2rpx dashed $color-border-strong;
  background: $color-card;
  @include flex-center;
  overflow: hidden;

  &.has-image {
    border-style: solid;
    border-color: $color-border;
  }

  &__img {
    width: 100%;
    height: 100%;
  }

  &__placeholder {
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  &__plus {
    width: 88rpx;
    height: 88rpx;
    border-radius: $radius-round;
    background: $color-card-2;
    position: relative;
    margin-bottom: $sp-sm;
    &::before,
    &::after {
      content: '';
      position: absolute;
      background: $color-text-2;
    }
    &::before {
      left: 50%;
      top: 26rpx;
      bottom: 26rpx;
      width: 4rpx;
      transform: translateX(-50%);
    }
    &::after {
      top: 50%;
      left: 26rpx;
      right: 26rpx;
      height: 4rpx;
      transform: translateY(-50%);
    }
  }

  &__text {
    color: $color-text-3;
    font-size: $fs-body;
  }

  &__change {
    position: absolute;
    left: 50%;
    bottom: $sp-md;
    transform: translateX(-50%);
    background: rgba(0, 0, 0, 0.6);
    color: #fff;
    font-size: $fs-sm;
    padding: 10rpx 32rpx;
    border-radius: $radius-round;
  }
}

.tip-box {
  margin-top: $sp-lg;
  padding: $sp-md;
  border-radius: $radius-lg;
  background: $color-card;
  border: 1rpx solid $color-border;

  &__title {
    display: block;
    font-size: $fs-body;
    color: $color-text;
    font-weight: 600;
    margin-bottom: $sp-sm;
  }

  &__row {
    @include flex-between;
    padding: 10rpx 0;
  }

  &__label {
    font-size: $fs-sm;
    color: $color-text-2;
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

  &__loading {
    color: $color-text-3;
    font-size: $fs-sm;
  }
}

.cost-note {
  margin-top: $sp-md;
  @include flex-center;
  gap: $sp-xs;

  &__text {
    font-size: $fs-sm;
    color: $color-text-3;
  }
}

.gen-ready {
  &__preview {
    width: 100%;
    height: 560rpx;
    border-radius: $radius-lg;
    overflow: hidden;
    background: $color-card;
    border: 1rpx solid $color-border;
  }

  &__img {
    width: 100%;
    height: 100%;
  }

  &__cost {
    margin-top: $sp-lg;
    @include flex-between;
    padding: $sp-md;
    border-radius: $radius-lg;
    background: $color-card;
    border: 1rpx solid $color-border;
  }

  &__label {
    font-size: $fs-body;
    color: $color-text-2;
  }
}

.progress-box {
  padding: $sp-xl 0;
  display: flex;
  flex-direction: column;
  align-items: center;

  &__label {
    margin-top: $sp-md;
    font-size: $fs-body;
    color: $color-text-2;
  }

  &__tip {
    margin-top: $sp-sm;
    font-size: $fs-xs;
    color: $color-text-3;
    text-align: center;
  }
}

.progress-ring {
  width: 240rpx;
  height: 240rpx;
  border-radius: $radius-round;
  border: 6rpx solid $color-primary;
  @include flex-center;
  box-shadow: $shadow-glow;

  &__num {
    font-size: 56rpx;
    font-weight: 700;
    color: $color-text;
  }
}

.progress-bar {
  margin-top: $sp-lg;
  width: 100%;
  height: 12rpx;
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

.done {
  text-align: center;
  margin-bottom: $sp-lg;

  &__badge {
    display: inline-block;
    padding: 6rpx 24rpx;
    border-radius: $radius-round;
    background: rgba(52, 211, 153, 0.15);
    color: $color-success;
    font-size: $fs-sm;
    margin-bottom: $sp-sm;
  }

  &__title {
    display: block;
    font-size: $fs-h2;
    font-weight: 700;
    color: $color-text;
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
  gap: $sp-md;
  z-index: 50;

  &__half {
    flex: 1;
  }
}

.btn-primary {
  @include btn-primary;
  &.is-disabled {
    @include btn-disabled;
  }
}

.btn-ghost {
  @include btn-ghost;
}
</style>
