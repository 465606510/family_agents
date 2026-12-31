<script setup lang="ts">
import { reactive, ref } from 'vue'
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
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ImagePlus,
  Loader2,
  Sparkles,
} from 'lucide-vue-next'

const emit = defineEmits<{
  (e: 'changed'): void
  (e: 'edit-tx', tx: Transaction): void
  (e: 'toast', msg: string): void
}>()

const { state: authState } = useAuth()

const mode = ref<'ai' | 'manual'>('ai')
const fileInputRef = ref<HTMLInputElement | null>(null)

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

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function triggerFileSelect() {
  fileInputRef.value?.click()
}

async function handleFilesSelected(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files || [])
  input.value = ''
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
        // 浏览器端先压缩至 1080px JPEG 再上传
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

      // 批量多图串行间隔 1.5 秒，防止触发 Gemini 免费层 RPM 限流
      if (i < files.length - 1) {
        await sleep(1500)
      }
    }

    if (totalInserted > 0 || totalWarnings > 0) {
      emit('changed')
      emit(
        'toast',
        `识别完成：新增 ${totalInserted + totalWarnings} 笔${totalWarnings > 0 ? `（含 ${totalWarnings} 笔疑似重复）` : ''}`,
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
const manualError = ref('')
const duplicateDialog = ref<DuplicateCandidate[] | null>(null)

async function submitManual(force = false) {
  if (manualSubmitting.value) return
  manualError.value = ''

  const amountNum = Number(manualForm.amount)
  if (!Number.isFinite(amountNum) || amountNum <= 0) {
    manualError.value = '请输入有效金额'
    return
  }
  if (!manualForm.merchant.trim()) {
    manualError.value = '请输入商户或消费项目'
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
    emit('toast', `已记账：${manualForm.category} ¥${formatCurrency(amountNum)}`)
  } catch (err) {
    manualError.value = err instanceof Error ? err.message : '保存失败'
  } finally {
    manualSubmitting.value = false
  }
}
</script>

<template>
  <div class="space-y-4">
    <!-- 模式切换 -->
    <div class="bg-slate-200/70 p-1 rounded-2xl grid grid-cols-2 gap-1">
      <button
        type="button"
        class="py-2 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-1.5"
        :class="mode === 'ai' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'"
        @click="mode = 'ai'"
      >
        <Sparkles class="w-3.5 h-3.5 text-emerald-600" />
        AI 识图记账
      </button>
      <button
        type="button"
        class="py-2 rounded-xl text-xs font-semibold transition"
        :class="mode === 'manual' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'"
        @click="mode = 'manual'"
      >
        手动记一笔
      </button>
    </div>

    <!-- AI 识图上传模式 -->
    <template v-if="mode === 'ai'">
      <input
        ref="fileInputRef"
        type="file"
        accept="image/*"
        multiple
        class="hidden"
        @change="handleFilesSelected"
      />

      <button
        type="button"
        :disabled="isUploading"
        class="w-full bg-white rounded-3xl p-7 border-2 border-dashed border-emerald-200 hover:border-emerald-400 active:scale-[0.99] transition flex flex-col items-center justify-center text-center shadow-xs disabled:opacity-60"
        @click="triggerFileSelect"
      >
        <div
          class="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-3"
        >
          <Loader2 v-if="isUploading" class="w-7 h-7 animate-spin" />
          <ImagePlus v-else class="w-7 h-7" />
        </div>
        <span class="text-base font-bold text-slate-900">
          {{ isUploading ? '正在排队识图入库...' : '从相册选图 / 批量上传' }}
        </span>
        <span class="text-xs text-slate-500 mt-1.5 leading-relaxed">
          支持微信、支付宝、淘宝、京东单笔截图或流水长图<br />
          多图自动压缩并串行上传，图片仅内存识别不落盘
        </span>
      </button>

      <!-- 上传识别队列与结果 -->
      <div v-if="uploadQueue.length > 0" class="space-y-3">
        <div class="flex items-center justify-between px-1">
          <span class="text-xs font-semibold text-slate-500">本次上传记录</span>
          <button
            v-if="!isUploading"
            type="button"
            class="text-xs text-slate-400"
            @click="uploadQueue = []"
          >
            清空列表
          </button>
        </div>

        <div
          v-for="item in uploadQueue"
          :key="item.id"
          class="bg-white rounded-2xl p-3.5 border border-slate-100 shadow-xs space-y-2.5"
        >
          <div class="flex items-center gap-3">
            <img
              :src="item.previewUrl"
              alt="截图预览"
              class="w-12 h-12 rounded-xl object-cover bg-slate-100 shrink-0"
            />
            <div class="min-w-0 flex-1">
              <div class="text-xs font-medium text-slate-800 truncate">{{ item.fileName }}</div>
              <div class="mt-1 text-xs flex items-center gap-1">
                <template v-if="item.status === 'waiting'">
                  <Clock class="w-3.5 h-3.5 text-slate-400" />
                  <span class="text-slate-400">排队等待中...</span>
                </template>
                <template v-else-if="item.status === 'uploading'">
                  <Loader2 class="w-3.5 h-3.5 text-emerald-600 animate-spin" />
                  <span class="text-emerald-600">AI 正在解析金额与分类...</span>
                </template>
                <template v-else-if="item.status === 'done' && item.result">
                  <CheckCircle2 class="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span class="text-slate-600 truncate">{{ item.result.message }}</span>
                </template>
                <template v-else-if="item.status === 'error'">
                  <AlertTriangle class="w-3.5 h-3.5 text-rose-500 shrink-0" />
                  <span class="text-rose-600">{{ item.error }}</span>
                </template>
              </div>
            </div>
          </div>

          <!-- 识别出的账单卡片，点一下可直接编辑归属/分类 -->
          <div v-if="item.result && item.result.items.length > 0" class="space-y-1.5 pt-1 border-t border-slate-100">
            <div
              v-for="(resItem, rIdx) in item.result.items"
              :key="rIdx"
              class="flex items-center justify-between px-3 py-2 rounded-xl text-xs"
              :class="
                resItem.action === 'skipped'
                  ? 'bg-slate-50 text-slate-400'
                  : resItem.action === 'duplicate_warning'
                    ? 'bg-amber-50/80 text-slate-800 cursor-pointer'
                    : 'bg-emerald-50/50 text-slate-800 cursor-pointer'
              "
              @click="resItem.transaction && emit('edit-tx', resItem.transaction)"
            >
              <div class="min-w-0 pr-2">
                <div class="font-semibold truncate">
                  {{ resItem.transaction?.merchant ?? resItem.raw.merchant }}
                </div>
                <div class="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5">
                  <span>{{ resItem.transaction?.category ?? resItem.raw.category }}</span>
                  <span>·</span>
                  <span>{{ OWNERSHIP_LABELS[resItem.transaction?.ownership ?? resItem.raw.ownership] }}</span>
                  <span v-if="resItem.action === 'skipped'" class="text-slate-400">（已跳过重复）</span>
                  <span v-else-if="resItem.action === 'duplicate_warning'" class="text-amber-600 font-medium">
                    （疑似重复，点此核对）
                  </span>
                  <span v-else class="text-emerald-700">（点此可修改）</span>
                </div>
              </div>
              <div class="font-bold text-sm shrink-0">
                ¥{{ formatCurrency(resItem.transaction?.amount ?? resItem.raw.amount) }}
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 底部温馨提示 -->
      <div class="bg-slate-100/80 rounded-2xl p-3.5 text-[11px] text-slate-500 leading-relaxed">
        💡 <strong class="text-slate-700">更快捷的方式：</strong>在 iPhone 配置好「快捷指令 + 轻点背面两下」后，线下付完款直接轻拍手机背面即可 3 秒自动记账，不用打开网页。
      </div>
    </template>

    <!-- 手动记一笔模式 -->
    <template v-else>
      <form
        class="bg-white rounded-3xl p-5 border border-slate-100 shadow-xs space-y-4"
        @submit.prevent="submitManual(false)"
      >
        <div>
          <label class="block text-xs font-medium text-slate-500 mb-1.5">消费金额 (¥)</label>
          <input
            v-model="manualForm.amount"
            type="number"
            step="0.01"
            inputmode="decimal"
            placeholder="0.00"
            class="w-full px-4 py-3 rounded-2xl bg-slate-50 border border-slate-200 text-2xl font-bold text-slate-900 focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div>
          <label class="block text-xs font-medium text-slate-500 mb-1.5">商户 / 消费内容</label>
          <input
            v-model="manualForm.merchant"
            type="text"
            placeholder="例如：楼下菜市场、盒马鲜生"
            class="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div>
          <label class="block text-xs font-medium text-slate-500 mb-1.5">归属</label>
          <div class="grid grid-cols-3 gap-2">
            <button
              v-for="own in (['shared', 'personal', 'internal'] as Ownership[])"
              :key="own"
              type="button"
              class="py-2 rounded-xl text-xs font-semibold border transition"
              :class="
                manualForm.ownership === own
                  ? own === 'shared'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : own === 'personal'
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'bg-slate-700 text-white border-slate-700'
                  : 'bg-slate-50 text-slate-600 border-slate-200'
              "
              @click="manualForm.ownership = own"
            >
              {{ OWNERSHIP_LABELS[own] }}
            </button>
          </div>
        </div>

        <div>
          <label class="block text-xs font-medium text-slate-500 mb-1.5">分类</label>
          <div class="grid grid-cols-4 gap-2">
            <button
              v-for="cat in CATEGORIES"
              :key="cat"
              type="button"
              class="py-2 rounded-xl text-xs font-medium border transition"
              :class="
                manualForm.category === cat
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-500 font-semibold'
                  : 'bg-slate-50 text-slate-600 border-slate-200'
              "
              @click="manualForm.category = cat"
            >
              {{ cat }}
            </button>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-medium text-slate-500 mb-1">付款人</label>
            <div class="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                class="py-2 rounded-xl text-xs font-medium border"
                :class="
                  manualForm.recorder === 'husband'
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-700'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                "
                @click="manualForm.recorder = 'husband'"
              >
                👨 老公
              </button>
              <button
                type="button"
                class="py-2 rounded-xl text-xs font-medium border"
                :class="
                  manualForm.recorder === 'wife'
                    ? 'bg-rose-50 border-rose-400 text-rose-700'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                "
                @click="manualForm.recorder = 'wife'"
              >
                👩 媳妇
              </button>
            </div>
          </div>

          <div>
            <label class="block text-xs font-medium text-slate-500 mb-1">支付方式</label>
            <select
              v-model="manualForm.payment_method"
              class="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs h-[34px] focus:outline-none focus:border-emerald-500"
            >
              <option v-for="pm in PAYMENT_METHODS" :key="pm" :value="pm">{{ pm }}</option>
            </select>
          </div>
        </div>

        <div class="grid grid-cols-1 gap-3">
          <div>
            <label class="block text-xs font-medium text-slate-500 mb-1">消费时间</label>
            <input
              v-model="manualForm.tx_date"
              type="datetime-local"
              class="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <label class="block text-xs font-medium text-slate-500 mb-1">备注</label>
            <input
              v-model="manualForm.note"
              type="text"
              placeholder="选填商品详情"
              class="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-emerald-500"
            />
          </div>
        </div>

        <p v-if="manualError" class="text-xs text-rose-600 bg-rose-50 px-3 py-2 rounded-xl">
          {{ manualError }}
        </p>

        <button
          type="submit"
          :disabled="manualSubmitting"
          class="w-full py-3.5 rounded-2xl bg-emerald-600 text-white font-semibold text-sm shadow-sm shadow-emerald-200 active:scale-[0.99] transition disabled:opacity-50"
        >
          {{ manualSubmitting ? '保存中...' : '保存这笔账单' }}
        </button>
      </form>
    </template>

    <!-- 手动录入同天同金额重复提醒弹窗 -->
    <Teleport to="body">
      <div
        v-if="duplicateDialog"
        class="fixed inset-0 z-50 flex items-center justify-center p-5 bg-slate-900/45 backdrop-blur-[2px]"
      >
        <div class="w-full max-w-sm bg-white rounded-3xl p-5 shadow-2xl space-y-4">
          <div class="flex items-start gap-3">
            <div class="p-2 rounded-2xl bg-amber-50 text-amber-600 shrink-0">
              <AlertTriangle class="w-5 h-5" />
            </div>
            <div>
              <h3 class="text-base font-bold text-slate-900">检测到今天已有同金额账单</h3>
              <p class="text-xs text-slate-500 mt-1">
                为了防止重复记账，请确认是否已通过截图录过：
              </p>
            </div>
          </div>

          <div class="space-y-2 max-h-40 overflow-y-auto">
            <div
              v-for="dup in duplicateDialog"
              :key="dup.id"
              class="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs flex items-center justify-between"
            >
              <div>
                <div class="font-semibold text-slate-800">{{ dup.merchant }}</div>
                <div class="text-slate-500 mt-0.5">
                  {{ dup.tx_date.slice(11, 16) }} · {{ dup.category }} · {{ RECORDER_LABELS[dup.recorder] }}
                </div>
              </div>
              <div class="font-bold text-slate-900">¥{{ formatCurrency(dup.amount) }}</div>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              class="py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold"
              @click="duplicateDialog = null"
            >
              取消保存
            </button>
            <button
              type="button"
              class="py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
              @click="submitManual(true)"
            >
              确定，这是另一笔
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
