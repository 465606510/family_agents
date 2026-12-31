<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { showConfirmDialog, showFailToast } from 'vant'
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
  },
  { immediate: true },
)

async function handleSave() {
  if (!props.transaction || saving.value) return
  const numAmount = Number(form.amount)
  if (!Number.isFinite(numAmount) || numAmount <= 0) {
    showFailToast('请输入有效金额')
    return
  }
  if (!form.merchant.trim()) {
    showFailToast('商户名不能为空')
    return
  }

  saving.value = true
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
    showFailToast(err instanceof Error ? err.message : '保存失败')
  } finally {
    saving.value = false
  }
}

async function handleDelete() {
  if (!props.transaction || deleting.value) return
  try {
    await showConfirmDialog({
      title: '删除账单',
      message: `确定删除「${props.transaction.merchant} · ¥${props.transaction.amount.toFixed(2)}」吗？`,
      confirmButtonText: '确认删除',
      confirmButtonColor: '#e11d48',
    })
  } catch {
    return
  }

  deleting.value = true
  try {
    await deleteTransaction(props.transaction.id)
    emit('deleted', props.transaction.id)
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '删除失败')
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <van-popup
    :show="Boolean(transaction)"
    position="bottom"
    round
    closeable
    safe-area-inset-bottom
    class="max-h-[90dvh] bg-[#f7f8fa]!"
    @update:show="(val: boolean) => !val && emit('close')"
  >
    <div v-if="transaction" class="pt-4 pb-5 px-4 overflow-y-auto max-h-[88dvh] space-y-3.5">
      <div class="pr-8">
        <div class="text-base font-bold text-slate-900">核对与编辑账单</div>
      </div>

      <van-notice-bar
        v-if="transaction.status === 'duplicate_warning'"
        color="#e11d48"
        background="#fff1f2"
        left-icon="warning-o"
        text="当天存在相同金额的账单，请核对是否重复记录"
        class="rounded-[4px]!"
      />

      <!-- 费用归属 -->
      <div class="bg-white rounded-[4px] p-3.5">
        <div class="text-xs font-medium text-slate-500 mb-2">费用归属</div>
        <div class="grid grid-cols-2 gap-2">
          <van-button
            v-for="own in (['shared', 'personal'] as Ownership[])"
            :key="own"
            size="small"
            :type="form.ownership === own ? 'primary' : 'default'"
            :plain="form.ownership !== own"
            @click="form.ownership = own"
          >
            {{ OWNERSHIP_LABELS[own] }}
          </van-button>
        </div>
      </div>

      <!-- 消费分类 -->
      <div class="bg-white rounded-[4px] p-3.5">
        <div class="text-xs font-medium text-slate-500 mb-2">消费分类</div>
        <div class="grid grid-cols-4 gap-2">
          <van-button
            v-for="cat in CATEGORIES"
            :key="cat"
            size="small"
            :type="form.category === cat ? 'primary' : 'default'"
            :plain="form.category !== cat"
            @click="form.category = cat"
          >
            {{ cat }}
          </van-button>
        </div>
      </div>

      <!-- 表单详情 -->
      <van-cell-group inset>
        <van-field
          v-model="form.amount"
          type="number"
          label="金额 (¥)"
          placeholder="0.00"
          input-align="right"
        />
        <van-field
          v-model="form.merchant"
          label="商户 / 项目"
          placeholder="请输入商户名"
          input-align="right"
        />
        <van-cell title="付款 / 记录人" center>
          <template #value>
            <div class="inline-flex gap-1.5">
              <van-button
                size="mini"
                :type="form.recorder === 'husband' ? 'primary' : 'default'"
                @click="form.recorder = 'husband'"
              >
                <span class="inline-flex items-center gap-1">
                  <img src="/avatar-husband.png" alt="老公" class="w-4 h-4 rounded-full object-cover" />
                  老公
                </span>
              </van-button>
              <van-button
                size="mini"
                :type="form.recorder === 'wife' ? 'danger' : 'default'"
                @click="form.recorder = 'wife'"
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
              v-model="form.payment_method"
              class="text-right text-sm text-slate-700 bg-transparent focus:outline-none"
            >
              <option v-for="pm in PAYMENT_METHODS" :key="pm" :value="pm">{{ pm }}</option>
            </select>
          </template>
        </van-cell>
        <van-cell title="消费时间" center>
          <template #value>
            <input
              v-model="form.tx_date"
              type="datetime-local"
              class="text-right text-xs text-slate-700 bg-transparent focus:outline-none"
            />
          </template>
        </van-cell>
        <van-field
          v-model="form.note"
          label="备注"
          placeholder="选填具体商品名称"
          input-align="right"
        />
        <van-cell
          title="记住该商户归类习惯"
          label="下次遇到该商户自动套用此分类与归属"
          center
        >
          <template #right-icon>
            <van-switch v-model="form.save_rule" size="20px" />
          </template>
        </van-cell>
      </van-cell-group>

      <!-- 操作按钮 -->
      <div class="flex items-center gap-3 pt-1">
        <van-button
          plain
          type="danger"
          icon="delete-o"
          :loading="deleting"
          class="w-28!"
          @click="handleDelete"
        >
          删除
        </van-button>
        <van-button
          block
          type="primary"
          icon="passed"
          :loading="saving"
          loading-text="保存中..."
          @click="handleSave"
        >
          确认并保存
        </van-button>
      </div>
    </div>
  </van-popup>
</template>
