<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { showConfirmDialog, showFailToast, showToast } from 'vant'
import {
  OWNERSHIP_LABELS,
  RECORDER_LABELS,
  type Transaction,
} from '@shared/types'
import { deleteTransaction, fetchTransactions } from '@/api/client'
import { formatCurrency, formatDayHeading, formatMonthLabel, shiftMonth } from '@/utils/date'

const props = defineProps<{
  month: string
  refreshKey: number
}>()

const emit = defineEmits<{
  (e: 'update:month', month: string): void
  (e: 'edit-tx', tx: Transaction): void
  (e: 'pending-count', count: number): void
  (e: 'changed'): void
}>()

type FilterMode = 'all' | 'review' | 'shared' | 'personal' | 'internal'

const filter = ref<FilterMode>('all')
const loading = ref(false)
const refreshing = ref(false)
const errorMsg = ref('')
const transactions = ref<Transaction[]>([])
const pendingCount = ref(0)

async function loadList() {
  loading.value = true
  errorMsg.value = ''
  try {
    const query: { month: string; status?: string; ownership?: string } = {
      month: props.month,
    }
    if (filter.value === 'review') {
      query.status = 'review'
    } else if (filter.value !== 'all') {
      query.ownership = filter.value
    }

    const res = await fetchTransactions(query)
    transactions.value = res.transactions
    pendingCount.value = res.pendingCount
    emit('pending-count', res.pendingCount)
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : '加载账单失败'
  } finally {
    loading.value = false
    refreshing.value = false
  }
}

watch(
  [() => props.month, () => props.refreshKey, filter],
  () => {
    void loadList()
  },
  { immediate: true },
)

async function handleSwipeDelete(tx: Transaction) {
  try {
    await showConfirmDialog({
      title: '删除账单',
      message: `确定删除「${tx.merchant} · ¥${formatCurrency(tx.amount)}」吗？`,
      confirmButtonText: '删除',
      confirmButtonColor: '#e11d48',
    })
  } catch {
    return
  }

  try {
    await deleteTransaction(tx.id)
    showToast('已删除')
    emit('changed')
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '删除失败')
  }
}

const groupedByDay = computed(() => {
  const groups = new Map<string, { day: string; total: number; items: Transaction[] }>()
  for (const tx of transactions.value) {
    const day = tx.tx_date.slice(0, 10)
    let group = groups.get(day)
    if (!group) {
      group = { day, total: 0, items: [] }
      groups.set(day, group)
    }
    group.items.push(tx)
    if (tx.ownership !== 'internal') {
      group.total += tx.amount
    }
  }
  return Array.from(groups.values())
})
</script>

<template>
  <van-pull-refresh v-model="refreshing" @refresh="loadList">
    <div class="space-y-3 min-h-[70dvh]">
      <!-- 月份切换 -->
      <div class="flex items-center justify-between bg-white rounded-[4px] px-2 py-1.5 shadow-xs">
        <van-button
          icon="arrow-left"
          size="small"
          :border="false"
          @click="emit('update:month', shiftMonth(month, -1))"
        />
        <span class="text-sm font-bold text-slate-900">{{ formatMonthLabel(month) }}</span>
        <van-button
          icon="arrow"
          size="small"
          :border="false"
          @click="emit('update:month', shiftMonth(month, 1))"
        />
      </div>

      <!-- Vant 筛选 Tabs -->
      <div class="rounded-[4px] overflow-hidden shadow-xs bg-white">
        <van-tabs v-model:active="filter" shrink line-width="20px">
          <van-tab name="all" title="全部" />
          <van-tab
            name="review"
            title="待确认"
            :badge="pendingCount > 0 ? pendingCount : undefined"
          />
          <van-tab name="shared" title="共同" />
          <van-tab name="personal" title="个人" />
          <van-tab name="internal" title="内部转账" />
        </van-tabs>
      </div>

      <van-notice-bar
        v-if="errorMsg"
        color="#e11d48"
        background="#fff1f2"
        left-icon="warning-o"
        :text="errorMsg"
        class="rounded-[4px]!"
      />

      <!-- 空态 -->
      <div v-if="!loading && groupedByDay.length === 0" class="bg-white rounded-[4px] py-6 shadow-xs">
        <van-empty
          :description="
            filter === 'review'
              ? '本月没有待确认的账单'
              : '本月暂无记账记录，去上传截图试试吧'
          "
        />
      </div>

      <!-- 按日分组账单（支持左滑快捷删除） -->
      <div v-for="group in groupedByDay" :key="group.day" class="space-y-1.5">
        <div class="flex items-center justify-between px-1.5">
          <span class="text-xs font-semibold text-slate-500">{{ formatDayHeading(group.day) }}</span>
          <span class="text-xs text-slate-400">支出 ¥{{ formatCurrency(group.total) }}</span>
        </div>

        <van-cell-group inset class="shadow-xs overflow-hidden">
          <van-swipe-cell v-for="tx in group.items" :key="tx.id">
            <van-cell clickable center @click="emit('edit-tx', tx)">
              <template #title>
                <div class="flex items-center gap-1.5">
                  <span class="text-sm font-semibold text-slate-900 truncate max-w-[160px]">
                    {{ tx.merchant }}
                  </span>
                  <van-tag v-if="tx.status === 'duplicate_warning'" type="danger" plain>
                    疑似重复
                  </van-tag>
                  <van-tag v-else-if="tx.status === 'pending'" type="warning" plain>
                    待确认
                  </van-tag>
                </div>
              </template>

              <template #label>
                <div class="mt-1 flex flex-wrap items-center gap-1 text-[11px]">
                  <van-tag color="#f1f5f9" text-color="#334155">{{ tx.category }}</van-tag>
                  <van-tag
                    :type="
                      tx.ownership === 'shared'
                        ? 'success'
                        : tx.ownership === 'personal'
                          ? 'primary'
                          : 'default'
                    "
                    plain
                  >
                    {{ OWNERSHIP_LABELS[tx.ownership] }}
                  </van-tag>
                  <span class="text-slate-500">{{ RECORDER_LABELS[tx.recorder] }}</span>
                  <span class="text-slate-300">·</span>
                  <span class="text-slate-400">{{ tx.tx_date.slice(11, 16) }}</span>
                  <span v-if="tx.note" class="text-slate-400 truncate max-w-[110px]">
                    · {{ tx.note }}
                  </span>
                </div>
              </template>

              <template #value>
                <div class="text-right">
                  <div
                    class="text-base font-bold tabular-nums"
                    :class="
                      tx.ownership === 'internal'
                        ? 'text-slate-400 line-through'
                        : 'text-slate-900'
                    "
                  >
                    ¥{{ formatCurrency(tx.amount) }}
                  </div>
                  <div class="text-[10px] text-slate-400">{{ tx.payment_method }}</div>
                </div>
              </template>
            </van-cell>

            <template #right>
              <van-button
                square
                type="danger"
                text="删除"
                class="h-full!"
                @click.stop="handleSwipeDelete(tx)"
              />
            </template>
          </van-swipe-cell>
        </van-cell-group>
      </div>
    </div>
  </van-pull-refresh>
</template>
