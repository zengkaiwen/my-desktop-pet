/**
 * 草稿态：用于跨 tab 页传递「待生成的动作」
 * 例如：动作详情页选择动作 → 切到「生成」tab 自动带入
 */
import { reactive } from 'vue'

export const draft = reactive<{ actionId: string }>({
  actionId: '',
})

export function setDraftAction(actionId: string) {
  draft.actionId = actionId
}

export function takeDraftAction(): string {
  const id = draft.actionId
  draft.actionId = ''
  return id
}
