<script setup lang="ts">
import { reactive, ref } from 'vue'
import { showFailToast, showSuccessToast, type UploaderFileListItem } from 'vant'
import {
  CATEGORIES,
  OWNERSHIP_LABELS,
  PAYMENT_METHODS,
  RECORDER_LABELS,
  type Category,
  type DuplicateCandidate,
  type Ownership,
  type Recorder,
  type Transaction,
  type UploadResponse,
} from '@shared/types'
import { createManualTransaction, uploadReceiptImage } from '@/api/client'
import { useAuth } from '@/stores/auth'
import { compressImageFile } from '@/utils/image'
import { formatCurrency, getLocalDateTimeInputValue } from '@/utils/date'

const emit = defineEmits<{
  (e: 'changed'): void
  (e: 'edit-tx', tx: Transaction): void
}>()

const { state: authState } = useAuth()

const mode = ref<'ai' | 'manual'>('ai')

interface QueueItem {
  id: string
  fileName: string
  previewUrl: string
  status: 'waiting' | 'uploading' | 'done' | 'error'
  result?: UploadResponse
  error?: string
}

const uploadQueue = ref<QueueItem[]>([])
const isUploading = ref(false)

const supportedSources = [
  { icon: 'wechat-pay', label: '微信账单', color: '#07c160' },
  { icon: 'alipay', label: '支付宝', color: '#1677ff' },
  { icon: 'shopping-cart-o', label: '淘宝/京东', color: '#f97316' },
  { icon: 'orders-o', label: '流水长图', color: '#059669' },
]

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function handleAfterRead(items: UploaderFileListItem | UploaderFileListItem[]) {
  const list = Array.isArray(items) ? items : [items]
  const files = list.map((it) => it.file).filter((f): f is File => Boolean(f))
  if (files.length === 0) return

  const newEntries: QueueItem[] = files.map((file, idx) => ({
    id: `${Date.now()}-${idx}`,
    fileName: file.name,
    previewUrl: URL.createObjectURL(file),
    status: 'waiting',
  }))
  uploadQueue.value = [...newEntries, ...uploadQueue.value]

  isUploading.value = true
  let totalInserted = 0
  let totalWarnings = 0

  try {
    for (let i = 0; i < files.length; i++) {
      const entry = newEntries[i]
      entry.status = 'uploading'
      try {
        const compressed = await compressImageFile(files[i], 1080, 0.82)
        const res = await uploadReceiptImage(compressed)
        entry.result = res
        entry.status = 'done'
        totalInserted += res.insertedCount
        totalWarnings += res.warningCount
      } catch (err) {
        entry.status = 'error'
        entry.error = err instanceof Error ? err.message : '上传识别失败'
      }

      if (i < files.length - 1) {
        await sleep(1500)
      }
    }

    if (totalInserted > 0 || totalWarnings > 0) {
      emit('changed')
      showSuccessToast(
        `新增 ${totalInserted + totalWarnings} 笔${totalWarnings > 0 ? `（含 ${totalWarnings} 笔疑似重复）` : ''}`,
      )
    }
  } finally {
    isUploading.value = false
  }
}

// 手动补录表单
const manualForm = reactive({
  amount: '',
  merchant: '',
  category: '餐饮' as Category,
  ownership: 'shared' as Ownership,
  recorder: (authState.session?.recorder || 'husband') as Recorder,
  payment_method: '微信',
  tx_date: getLocalDateTimeInputValue(),
  note: '',
  save_rule: false,
})

const manualSubmitting = ref(false)
const duplicateDialog = ref<DuplicateCandidate[] | null>(null)

async function submitManual(force = false) {
  if (manualSubmitting.value) return

  const amountNum = Number(manualForm.amount)
  if (!Number.isFinite(amountNum) || amountNum <= 0) {
    showFailToast('请输入有效金额')
    return
  }
  if (!manualForm.merchant.trim()) {
    showFailToast('请输入商户或消费项目')
    return
  }

  manualSubmitting.value = true
  try {
    const res = await createManualTransaction({
      amount: amountNum,
      merchant: manualForm.merchant.trim(),
      category: manualForm.category,
      ownership: manualForm.ownership,
      recorder: manualForm.recorder,
      payment_method: manualForm.payment_method,
      tx_date: `${manualForm.tx_date.replace('T', ' ')}:00`,
      note: manualForm.note.trim(),
      save_rule: manualForm.save_rule,
      force,
    })

    if (res.needsConfirmation && res.duplicates && res.duplicates.length > 0) {
      duplicateDialog.value = res.duplicates
      return
    }

    duplicateDialog.value = null
    manualForm.amount = ''
    manualForm.merchant = ''
    manualForm.note = ''
    manualForm.tx_date = getLocalDateTimeInputValue()
    emit('changed')
    showSuccessToast(`已记账 ¥${formatCurrency(amountNum)}`)
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '保存失败')
  } finally {
    manualSubmitting.value = false
  }
}
</script>

<template>
  <div class="space-y-3">
    <!-- 与下方卡片严格左右对齐的模式切换 -->
    <van-tabs v-model:active="mode" type="card" class="aligned-card-tabs">
      <van-tab name="ai" title="AI 识图记账" />
      <van-tab name="manual" title="手动记一笔" />
    </van-tabs>

    <!-- AI 识图上传模式 -->
    <template v-if="mode === 'ai'">
      <!-- 满宽居中主上传卡片 -->
      <div class="bg-white rounded-[4px] border border-slate-200/80 shadow-xs overflow-hidden">
        <van-uploader
          multiple
          accept="image/*"
          :disabled="isUploading"
          :after-read="handleAfterRead"
          class="full-uploader"
        >
          <div class="w-full px-5 pt-7 pb-6 flex flex-col items-center justify-center text-center bg-gradient-to-b from-emerald-50/50 to-white">
            <div
              class="w-14 h-14 rounded-[4px] bg-emerald-600 text-white flex items-center justify-center shadow-sm mb-3.5"
            >
              <van-loading v-if="isUploading" size="26px" color="#ffffff" />
              <van-icon v-else name="photograph" size="28" />
            </div>

            <div class="text-base font-bold text-slate-900">
              {{ isUploading ? '正在排队识图入库...' : '上传账单截图 · AI 自动记账' }}
            </div>
            <div class="text-xs text-slate-500 mt-1.5">
              自动提取金额、商户、商品明细并智能归类
            </div>

            <div class="mt-4 w-full max-w-[220px]">
              <van-button
                block
                size="small"
                type="primary"
                icon="plus"
                :loading="isUploading"
                loading-text="正在识别..."
              >
                从相册选图（支持多选）
              </van-button>
            </div>
          </div>
        </van-uploader>

        <!-- 支持识别的 4 种账单类型 -->
        <div class="grid grid-cols-4 border-t border-slate-100 bg-slate-50/60 py-2.5 px-2">
          <div
            v-for="src in supportedSources"
            :key="src.label"
            class="flex flex-col items-center justify-center gap-1"
          >
            <van-icon :name="src.icon" :color="src.color" size="18" />
            <span class="text-[11px] text-slate-600">{{ src.label }}</span>
          </div>
        </div>
      </div>

      <!-- 上传识别队列 -->
      <div v-if="uploadQueue.length > 0" class="space-y-2.5">
        <div class="flex items-center justify-between px-0.5">
          <span class="text-xs font-semibold text-slate-500">本次上传记录</span>
          <van-button
            v-if="!isUploading"
            size="mini"
            plain
            type="default"
            @click="uploadQueue = []"
          >
            清空列表
          </van-button>
        </div>

        <van-cell-group
          v-for="item in uploadQueue"
          :key="item.id"
          inset
          class="overflow-hidden border border-slate-200/70"
        >
          <van-cell center>
            <template #icon>
              <img
                :src="item.previewUrl"
                alt="截图预览"
                class="w-11 h-11 rounded-[4px] object-cover bg-slate-100 mr-3 shrink-0"
              />
            </template>
            <template #title>
              <div class="text-xs font-medium text-slate-800 truncate max-w-[180px]">
                {{ item.fileName }}
              </div>
            </template>
            <template #label>
              <span v-if="item.status === 'waiting'" class="text-slate-400">排队等待中...</span>
              <span v-else-if="item.status === 'uploading'" class="text-emerald-600">
                AI 正在解析金额与分类...
              </span>
              <span v-else-if="item.status === 'done' && item.result" class="text-slate-600">
                {{ item.result.message }}
              </span>
              <span v-else-if="item.status === 'error'" class="text-rose-600">
                {{ item.error }}
              </span>
            </template>
            <template #right-icon>
              <van-loading v-if="item.status === 'uploading'" size="16px" color="#059669" />
              <van-tag v-else-if="item.status === 'done'" type="success" plain>完成</van-tag>
              <van-tag v-else-if="item.status === 'error'" type="danger" plain>失败</van-tag>
              <van-tag v-else type="default" plain>排队</van-tag>
            </template>
          </van-cell>

          <van-cell
            v-for="(resItem, rIdx) in item.result?.items ?? []"
            :key="rIdx"
            :is-link="Boolean(resItem.transaction)"
            clickable
            center
            @click="resItem.transaction && emit('edit-tx', resItem.transaction)"
          >
            <template #title>
              <div class="flex items-center gap-1.5">
                <span class="text-sm font-semibold text-slate-800">
                  {{ resItem.transaction?.merchant ?? resItem.raw.merchant }}
                </span>
                <van-tag v-if="resItem.action === 'skipped'" type="default">已跳过重复</van-tag>
                <van-tag v-else-if="resItem.action === 'duplicate_warning'" type="warning">
                  疑似重复
                </van-tag>
              </div>
            </template>
            <template #label>
              {{ resItem.transaction?.category ?? resItem.raw.category }} ·
              {{ OWNERSHIP_LABELS[resItem.transaction?.ownership ?? resItem.raw.ownership] }}
            </template>
            <template #value>
              <span class="text-sm font-bold text-slate-900 tabular-nums">
                ¥{{ formatCurrency(resItem.transaction?.amount ?? resItem.raw.amount) }}
              </span>
            </template>
          </van-cell>
        </van-cell-group>
      </div>

      <!-- 底部功能说明卡片 -->
      <van-cell-group inset class="border border-slate-200/70 overflow-hidden">
        <van-cell
          icon="phone-o"
          title="iPhone 轻点背面 3 秒记账"
          label="配好快捷指令后，付款完拍两下手机背面自动截屏入库"
          center
        />
      </van-cell-group>
    </template>

    <!-- 手动记一笔模式 -->
    <template v-else>
      <van-form @submit="submitManual(false)" class="space-y-3">
        <van-cell-group inset class="border border-slate-200/70">
          <van-field
            v-model="manualForm.amount"
            type="number"
            label="金额 (¥)"
            placeholder="0.00"
            input-align="right"
            size="large"
          />
          <van-field
            v-model="manualForm.merchant"
            label="商户 / 项目"
            placeholder="例如：菜市场、盒马鲜生"
            input-align="right"
          />
        </van-cell-group>

        <div class="bg-white rounded-[4px] p-3.5 border border-slate-200/70 space-y-3">
          <div>
            <div class="text-xs font-medium text-slate-500 mb-2">费用归属</div>
            <div class="grid grid-cols-2 gap-2">
              <van-button
                v-for="own in (['shared', 'personal'] as Ownership[])"
                :key="own"
                size="small"
                :type="manualForm.ownership === own ? 'primary' : 'default'"
                :plain="manualForm.ownership !== own"
                @click="manualForm.ownership = own"
              >
                {{ OWNERSHIP_LABELS[own] }}
              </van-button>
            </div>
          </div>

          <div>
            <div class="text-xs font-medium text-slate-500 mb-2">消费分类</div>
            <div class="grid grid-cols-4 gap-2">
              <van-button
                v-for="cat in CATEGORIES"
                :key="cat"
                size="small"
                :type="manualForm.category === cat ? 'primary' : 'default'"
                :plain="manualForm.category !== cat"
                @click="manualForm.category = cat"
              >
                {{ cat }}
              </van-button>
            </div>
          </div>
        </div>

        <van-cell-group inset class="border border-slate-200/70">
          <van-cell title="付款人" center>
            <template #value>
              <div class="inline-flex gap-1.5">
                <van-button
                  size="mini"
                  :type="manualForm.recorder === 'husband' ? 'primary' : 'default'"
                  @click="manualForm.recorder = 'husband'"
                >
                  <span class="inline-flex items-center gap-1">
                    <img src="/avatar-husband.png" alt="老公" class="w-4 h-4 rounded-full object-cover" />
                    老公
                  </span>
                </van-button>
                <van-button
                  size="mini"
                  :type="manualForm.recorder === 'wife' ? 'danger' : 'default'"
                  @click="manualForm.recorder = 'wife'"
                >
                  <span class="inline-flex items-center gap-1">
                    <img src="/avatar-wife.png" alt="媳妇" class="w-4 h-4 rounded-full object-cover" />
                    媳妇
                  </span>
                </van-button>
              </div>
            </template>
          </van-cell>
          <van-cell title="支付方式" center>
            <template #value>
              <select
                v-model="manualForm.payment_method"
                class="text-right text-sm text-slate-700 bg-transparent focus:outline-none"
              >
                <option v-for="pm in PAYMENT_METHODS" :key="pm" :value="pm">{{ pm }}</option>
              </select>
            </template>
          </van-cell>
          <van-cell title="消费时间" center>
            <template #value>
              <input
                v-model="manualForm.tx_date"
                type="datetime-local"
                class="text-right text-xs text-slate-700 bg-transparent focus:outline-none"
              />
            </template>
          </van-cell>
          <van-field
            v-model="manualForm.note"
            label="备注"
            placeholder="选填商品详情"
            input-align="right"
          />
          <van-cell
            title="记住商户归类习惯"
            center
          >
            <template #right-icon>
              <van-switch v-model="manualForm.save_rule" size="20px" />
            </template>
          </van-cell>
        </van-cell-group>

        <van-button
          block
          type="primary"
          native-type="submit"
          size="large"
          :loading="manualSubmitting"
          loading-text="保存中..."
        >
          保存这笔账单
        </van-button>
      </van-form>
    </template>

    <!-- 手动录入同天同金额重复提醒弹窗 -->
    <van-dialog
      :show="Boolean(duplicateDialog)"
      title="检测到今天已有同金额账单"
      show-cancel-button
      cancel-button-text="取消保存"
      confirm-button-text="确定，这是另一笔"
      confirm-button-color="#059669"
      @cancel="duplicateDialog = null"
      @confirm="submitManual(true)"
    >
      <div class="px-4 py-3 space-y-2 max-h-48 overflow-y-auto">
        <div class="text-xs text-slate-500">请确认是否已通过截屏自动录过：</div>
        <div
          v-for="dup in duplicateDialog ?? []"
          :key="dup.id"
          class="px-3 py-2 rounded-[4px] bg-slate-50 text-xs flex items-center justify-between"
        >
          <div>
            <div class="font-semibold text-slate-800">{{ dup.merchant }}</div>
            <div class="text-slate-500 mt-0.5">
              {{ dup.tx_date.slice(11, 16) }} · {{ dup.category }} · {{ RECORDER_LABELS[dup.recorder] }}
            </div>
          </div>
          <div class="font-bold text-slate-900 tabular-nums">¥{{ formatCurrency(dup.amount) }}</div>
        </div>
      </div>
    </van-dialog>
  </div>
</template>
