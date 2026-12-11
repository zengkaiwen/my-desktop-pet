<template>
  <view class="agreement">
    <nav-bar title="用户协议与隐私" />

    <view class="doc">
      <text class="doc__title">Animapet 动作工坊 用户协议与隐私政策</text>
      <text class="doc__updated">更新日期：2026-11-30</text>

      <text class="doc__h">一、服务内容</text>
      <text class="doc__p">
        本小程序为宠物动画生成工具。用户上传宠物照片后，可选择动作并生成对应的透明背景循环动画，用于个人桌面宠物等用途。生成动作由平台对接的 AI 模型在云端完成。
      </text>

      <text class="doc__h">二、积分规则</text>
      <text class="doc__p">1. 积分通过充值、每日签到、观看激励视频广告等方式获得。</text>
      <text class="doc__p">2. 充值比例：1 元 = 10 积分；签到每天可领取 1 积分；观看广告每次可领取 2 积分，每日有次数上限。</text>
      <text class="doc__p">3. 生成参考图每次消耗 1 积分；生成一个完整动作（含视频生成与打包）消耗 20 积分。</text>
      <text class="doc__p">4. 积分不可转让、不可提现，仅可用于本小程序内的功能消耗。</text>

      <text class="doc__h">三、虚拟支付说明</text>
      <text class="doc__p">
        充值通过微信虚拟支付完成。虚拟商品一经充值即视为已消费，除法律法规另有规定外，不支持退款。请在确认套餐与金额后再行支付。
      </text>

      <text class="doc__h">四、内容与责任</text>
      <text class="doc__p">
        用户需确保上传的照片为本人合法拥有或已获授权的内容，不得上传违法违规或侵犯他人权益的内容。因用户上传内容引发的纠纷由用户自行承担。
      </text>

      <text class="doc__h">五、隐私保护</text>
      <text class="doc__p">
        我们仅收集为完成服务所必需的信息（如微信 OpenID、上传的照片）。照片仅用于生成动作，不会用于其他用途。生成结果保存在云端，可供用户下载。
      </text>

      <text class="doc__h">六、免责声明</text>
      <text class="doc__p">
        AI 生成结果存在一定随机性，平台不对生成效果作出绝对保证。如遇生成失败，相关积分将按规则退回。
      </text>

      <text class="doc__foot">如对以上条款有疑问，可通过小程序内反馈渠道联系我们。</text>
    </view>
  </view>
</template>

<script setup lang="ts"></script>

<style lang="scss" scoped>
.agreement {
  min-height: 100vh;
}

.doc {
  padding: $sp-lg $page-padding 80rpx;

  &__title {
    display: block;
    font-size: $fs-h2;
    font-weight: 700;
    color: $color-text;
    line-height: 1.5;
  }

  &__updated {
    display: block;
    margin-top: $sp-xs;
    font-size: $fs-xs;
    color: $color-text-3;
  }

  &__h {
    display: block;
    margin-top: $sp-lg;
    margin-bottom: $sp-xs;
    font-size: $fs-h3;
    font-weight: 600;
    color: $color-text;
  }

  &__p {
    display: block;
    font-size: $fs-body;
    color: $color-text-2;
    line-height: 1.9;
  }

  &__foot {
    display: block;
    margin-top: $sp-xl;
    font-size: $fs-xs;
    color: $color-text-4;
  }
}
</style>
