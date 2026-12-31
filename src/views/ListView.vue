<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  OWNERSHIP_LABELS,
  RECORDER_LABELS,
  type Transaction,
} from '@shared/types'
import { fetchTransactions } from '@/api/client'
import { formatCurrency, formatDayHeading, formatMonthLabel, shiftMonth } from '@/utils/date'
import { AlertTriangle, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-vue-next'

const props = defineProps<{
  month: string
  refreshKey: number
}>()

const emit = defineEmits<{
  (e: 'update:month', month: string): void
  (e: 'edit-tx', tx: Transaction): void
  (e: 'pending-count', count: number): void
}>()

type FilterMode = 'all' | 'review' | 'shared' | 'personal' | 'internal'

const filter = ref<FilterMode>('all')
const loading = ref(false)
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
  }
}

watch(
  [() => props.month, () => props.refreshKey, filter],
  () => {
    void loadList()
  },
  { immediate: true },
)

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

const filterTabs: Array<{ key: FilterMode; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'review', label: '待确认' },
  { key: 'shared', label: '共同' },
  { key: 'personal', label: '个人' },
  { key: 'internal', label: '内部转账' },
]
</script>

<template>
  <div class="space-y-3.5">
    <!-- 月份切换 -->
    <div class="flex items-center justify-between bg-white rounded-2xl px-3 py-2 border border-slate-100 shadow-xs">
      <button
        type="button"
        class="p-2 rounded-xl text-slate-500 active:bg-slate-100"
        @click="emit('update:month', shiftMonth(month, -1))"
      >
        <ChevronLeft class="w-4 h-4" />
      </button>
      <div class="text-sm font-bold text-slate-900">{{ formatMonthLabel(month) }}</div>
      <div class="flex items-center gap-1">
        <button
          type="button"
          class="p-2 rounded-xl text-slate-500 active:bg-slate-100"
          @click="emit('update:month', shiftMonth(month, 1))"
        >
          <ChevronRight class="w-4 h-4" />
        </button>
        <button
          type="button"
          class="p-2 rounded-xl text-slate-400 active:bg-slate-100"
          @click="loadList"
        >
          <RefreshCw class="w-4 h-4" :class="loading ? 'animate-spin text-emerald-600' : ''" />
        </button>
      </div>
    </div>

    <!-- 快捷筛选 -->
    <div class="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
      <button
        v-for="tab in filterTabs"
        :key="tab.key"
        type="button"
        class="px-3.5 py-1.5 rounded-full text-xs font-medium shrink-0 transition border flex items-center gap-1"
        :class="
          filter === tab.key
            ? 'bg-slate-900 text-white border-slate-900'
            : 'bg-white text-slate-600 border-slate-200'
        "
        @click="filter = tab.key"
      >
        <span>{{ tab.label }}</span>
        <span
          v-if="tab.key === 'review' && pendingCount > 0"
          class="px-1.5 py-0.2 rounded-full text-[10px] font-bold"
          :class="filter === 'review' ? 'bg-amber-400 text-slate-900' : 'bg-amber-100 text-amber-700'"
        >
          {{ pendingCount }}
        </span>
      </button>
    </div>

    <p v-if="errorMsg" class="text-xs text-rose-600 bg-rose-50 px-3.5 py-2.5 rounded-2xl">
      {{ errorMsg }}
    </p>

    <!-- 账单分组列表 -->
    <div v-if="!loading && groupedByDay.length === 0" class="bg-white rounded-3xl py-14 px-6 text-center border border-slate-100">
      <p class="text-sm font-medium text-slate-600">
        {{ filter === 'review' ? '太棒了，本月没有待确认的账单' : '本月还没有记账记录' }}
      </p>
      <p class="text-xs text-slate-400 mt-1">
        去「记账」页上传截图，或直接轻拍 iPhone 背面两下试试吧
      </p>
    </div>

    <div v-for="group in groupedByDay" :key="group.day" class="space-y-2">
      <div class="flex items-center justify-between px-1.5">
        <span class="text-xs font-semibold text-slate-500">{{ formatDayHeading(group.day) }}</span>
        <span class="text-xs text-slate-400">支出 ¥{{ formatCurrency(group.total) }}</span>
      </div>

      <div class="bg-white rounded-2xl border border-slate-100 shadow-xs divide-y divide-slate-100 overflow-hidden">
        <button
          v-for="tx in group.items"
          :key="tx.id"
          type="button"
          class="w-full text-left px-4 py-3.5 flex items-center justify-between gap-3 active:bg-slate-50 transition"
          @click="emit('edit-tx', tx)"
        >
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5">
              <span class="text-sm font-semibold text-slate-900 truncate">{{ tx.merchant }}</span>
              <span
                v-if="tx.status === 'duplicate_warning'"
                class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-rose-50 text-rose-600 text-[10px] font-semibold shrink-0"
              >
                <AlertTriangle class="w-3 h-3" />
                疑似重复
              </span>
              <span
                v-else-if="tx.status === 'pending'"
                class="px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-700 text-[10px] font-semibold shrink-0"
              >
                待确认
              </span>
            </div>

            <div class="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
              <span class="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium">
                {{ tx.category }}
              </span>
              <span
                class="px-1.5 py-0.5 rounded-md font-medium"
                :class="
                  tx.ownership === 'shared'
                    ? 'bg-emerald-50 text-emerald-700'
                    : tx.ownership === 'personal'
                      ? 'bg-sky-50 text-sky-700'
                      : 'bg-slate-100 text-slate-400'
                "
              >
                {{ OWNERSHIP_LABELS[tx.ownership] }}
              </span>
              <span>{{ RECORDER_LABELS[tx.recorder] }}</span>
              <span>·</span>
              <span>{{ tx.tx_date.slice(11, 16) }}</span>
              <span v-if="tx.note" class="truncate max-w-[140px] text-slate-400">· {{ tx.note }}</span>
            </div>
          </div>

          <div class="text-right shrink-0">
            <div
              class="text-base font-bold tabular-nums"
              :class="tx.ownership === 'internal' ? 'text-slate-400 line-through' : 'text-slate-900'"
            >
              ¥{{ formatCurrency(tx.amount) }}
            </div>
            <div class="text-[10px] text-slate-400 mt-0.5">{{ tx.payment_method }}</div>
          </div>
        </button>
      </div>
    </div>
  </div>
</template>
