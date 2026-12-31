<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import {
  CATEGORIES,
  OWNERSHIP_LABELS,
  PAYMENT_METHODS,
  type Category,
  type Ownership,
  type Recorder,
  type Transaction,
} from '@shared/types'
import { deleteTransaction, updateTransaction } from '@/api/client'
import { CheckCircle2, Trash2, X } from 'lucide-vue-next'

const props = defineProps<{
  transaction: Transaction | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'updated', tx: Transaction): void
  (e: 'deleted', id: number): void
}>()

const form = reactive({
  amount: '',
  merchant: '',
  category: '餐饮' as Category,
  ownership: 'shared' as Ownership,
  recorder: 'husband' as Recorder,
  payment_method: '微信',
  tx_date: '',
  note: '',
  save_rule: true,
})

const saving = ref(false)
const deleting = ref(false)
const confirmDelete = ref(false)
const errorMsg = ref('')

watch(
  () => props.transaction,
  (tx) => {
    if (!tx) return
    form.amount = String(tx.amount)
    form.merchant = tx.merchant
    form.category = tx.category
    form.ownership = tx.ownership
    form.recorder = tx.recorder
    form.payment_method = tx.payment_method || '未知'
    form.tx_date = tx.tx_date.slice(0, 16).replace(' ', 'T')
    form.note = tx.note || ''
    form.save_rule = tx.ownership !== 'internal'
    confirmDelete.value = false
    errorMsg.value = ''
  },
  { immediate: true },
)

async function handleSave() {
  if (!props.transaction || saving.value) return
  const numAmount = Number(form.amount)
  if (!Number.isFinite(numAmount) || numAmount <= 0) {
    errorMsg.value = '请输入有效金额'
    return
  }
  if (!form.merchant.trim()) {
    errorMsg.value = '商户名不能为空'
    return
  }

  saving.value = true
  errorMsg.value = ''
  try {
    const res = await updateTransaction(props.transaction.id, {
      amount: numAmount,
      merchant: form.merchant.trim(),
      category: form.category,
      ownership: form.ownership,
      recorder: form.recorder,
      payment_method: form.payment_method,
      tx_date: form.tx_date ? `${form.tx_date.replace('T', ' ')}:00` : props.transaction.tx_date,
      note: form.note.trim(),
      status: 'confirmed',
      save_rule: form.save_rule && form.ownership !== 'internal',
    })
    emit('updated', res.transaction)
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : '保存失败'
  } finally {
    saving.value = false
  }
}

async function handleDelete() {
  if (!props.transaction || deleting.value) return
  if (!confirmDelete.value) {
    confirmDelete.value = true
    return
  }
  deleting.value = true
  errorMsg.value = ''
  try {
    await deleteTransaction(props.transaction.id)
    emit('deleted', props.transaction.id)
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : '删除失败'
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="transaction"
      class="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 backdrop-blur-[2px]"
      @click.self="emit('close')"
    >
      <div
        class="w-full max-w-lg bg-white rounded-t-3xl px-5 pt-4 pb-6 safe-bottom max-h-[90dvh] overflow-y-auto shadow-2xl"
      >
        <div class="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-3" />

        <div class="flex items-center justify-between mb-4">
          <div>
            <h3 class="text-base font-bold text-slate-900">核对与编辑账单</h3>
            <p
              v-if="transaction.status === 'duplicate_warning'"
              class="text-xs text-rose-600 mt-0.5"
            >
              系统提示：当天存在同金额记录，请确认是否重复
            </p>
          </div>
          <button
            type="button"
            class="p-1.5 rounded-full bg-slate-100 text-slate-500"
            @click="emit('close')"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <div class="space-y-4">
          <!-- 归属快选 -->
          <div>
            <label class="block text-xs font-medium text-slate-500 mb-1.5">费用归属</label>
            <div class="grid grid-cols-3 gap-2">
              <button
                v-for="own in (['shared', 'personal', 'internal'] as Ownership[])"
                :key="own"
                type="button"
                class="py-2.5 rounded-xl text-xs font-semibold border transition"
                :class="
                  form.ownership === own
                    ? own === 'shared'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : own === 'personal'
                        ? 'bg-sky-600 text-white border-sky-600'
                        : 'bg-slate-700 text-white border-slate-700'
                    : 'bg-slate-50 text-slate-600 border-slate-200'
                "
                @click="form.ownership = own"
              >
                {{ OWNERSHIP_LABELS[own] }}
              </button>
            </div>
          </div>

          <!-- 分类快选 -->
          <div>
            <label class="block text-xs font-medium text-slate-500 mb-1.5">消费分类</label>
            <div class="grid grid-cols-4 gap-2">
              <button
                v-for="cat in CATEGORIES"
                :key="cat"
                type="button"
                class="py-2 rounded-xl text-xs font-medium border transition"
                :class="
                  form.category === cat
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-500 font-semibold'
                    : 'bg-slate-50 text-slate-600 border-slate-200'
                "
                @click="form.category = cat"
              >
                {{ cat }}
              </button>
            </div>
          </div>

          <!-- 金额与商户 -->
          <div class="grid grid-cols-3 gap-3">
            <div class="col-span-1">
              <label class="block text-xs font-medium text-slate-500 mb-1">金额 (¥)</label>
              <input
                v-model="form.amount"
                type="number"
                step="0.01"
                inputmode="decimal"
                class="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div class="col-span-2">
              <label class="block text-xs font-medium text-slate-500 mb-1">商户 / 项目</label>
              <input
                v-model="form.merchant"
                type="text"
                class="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <!-- 付款人与支付方式 -->
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-medium text-slate-500 mb-1">付款 / 记录人</label>
              <div class="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  class="py-2 rounded-xl text-xs font-medium border"
                  :class="
                    form.recorder === 'husband'
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-700'
                      : 'bg-slate-50 border-slate-200 text-slate-600'
                  "
                  @click="form.recorder = 'husband'"
                >
                  👨 老公
                </button>
                <button
                  type="button"
                  class="py-2 rounded-xl text-xs font-medium border"
                  :class="
                    form.recorder === 'wife'
                      ? 'bg-rose-50 border-rose-400 text-rose-700'
                      : 'bg-slate-50 border-slate-200 text-slate-600'
                  "
                  @click="form.recorder = 'wife'"
                >
                  👩 媳妇
                </button>
              </div>
            </div>

            <div>
              <label class="block text-xs font-medium text-slate-500 mb-1">支付方式</label>
              <select
                v-model="form.payment_method"
                class="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs h-[34px] focus:outline-none focus:border-emerald-500"
              >
                <option v-for="pm in PAYMENT_METHODS" :key="pm" :value="pm">{{ pm }}</option>
              </select>
            </div>
          </div>

          <!-- 时间与备注 -->
          <div class="grid grid-cols-1 gap-3">
            <div>
              <label class="block text-xs font-medium text-slate-500 mb-1">消费时间</label>
              <input
                v-model="form.tx_date"
                type="datetime-local"
                class="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label class="block text-xs font-medium text-slate-500 mb-1">备注（商品详情）</label>
              <input
                v-model="form.note"
                type="text"
                placeholder="选填具体商品名称"
                class="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <!-- 商户规则学习开关 -->
          <label
            v-if="form.ownership !== 'internal'"
            class="flex items-center gap-2.5 p-3 rounded-xl bg-emerald-50/70 border border-emerald-100 cursor-pointer"
          >
            <input
              v-model="form.save_rule"
              type="checkbox"
              class="w-4 h-4 accent-emerald-600 rounded"
            />
            <span class="text-xs text-emerald-900">
              记住「{{ form.merchant || '该商户' }}」的分类与归属，下次自动归类
            </span>
          </label>

          <p v-if="errorMsg" class="text-xs text-rose-600 bg-rose-50 px-3 py-2 rounded-xl">
            {{ errorMsg }}
          </p>

          <!-- 操作按钮 -->
          <div class="flex items-center gap-3 pt-1">
            <button
              type="button"
              :disabled="deleting"
              class="px-4 py-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition"
              :class="
                confirmDelete
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-rose-50 text-rose-600 border-rose-100'
              "
              @click="handleDelete"
            >
              <Trash2 class="w-4 h-4" />
              {{ deleting ? '删除中' : confirmDelete ? '再次点击确认删' : '删除' }}
            </button>

            <button
              type="button"
              :disabled="saving"
              class="flex-1 py-3 rounded-xl bg-emerald-600 text-white text-sm font-semibold flex items-center justify-center gap-1.5 shadow-sm shadow-emerald-200 active:scale-[0.99] transition disabled:opacity-50"
              @click="handleSave"
            >
              <CheckCircle2 class="w-4 h-4" />
              {{ saving ? '保存中...' : '确认并保存' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>
