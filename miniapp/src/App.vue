<script setup lang="ts">
import { onLaunch, onShow } from '@dcloudio/uni-app'
import { initCloud } from '@/services/cloud'
import { useUserStore } from '@/store/user'

onLaunch(() => {
  console.log('[App] launch')
  // 初始化微信云开发（仅 mp-weixin 生效）
  initCloud()
  // 静默登录 + 拉取用户信息
  useUserStore().bootstrap()
})

onShow(() => {
  console.log('[App] show')
})
</script>

<style lang="scss">
page {
  background-color: $color-bg;
  color: $color-text;
  font-size: $fs-body;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}

view,
text,
image,
button,
input,
scroll-view,
textarea {
  box-sizing: border-box;
}

/* 去除 Button 默认边框 */
button::after {
  border: none;
}
</style>
