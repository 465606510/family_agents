<script setup lang="ts">
import { ref, watch } from 'vue'
import type { MonthlySummaryResponse } from '@shared/types'
import { fetchMonthlySummary } from '@/api/client'
import { useAuth } from '@/stores/auth'
import { formatCurrency, formatMonthLabel, shiftMonth } from '@/utils/date'
import { Check, ChevronLeft, ChevronRight, Copy, LogOut, RefreshCw } from 'lucide-vue-next'

const props = defineProps<{
  month: string
  refreshKey: number
}>()

const emit = defineEmits<{
  (e: 'update:month', month: string): void
  (e: 'pending-count', count: number): void
  (e: 'toast', msg: string): void
}>()

const { state: authState, logout } = useAuth()

const loading = ref(false)
const errorMsg = ref('')
const summary = ref<MonthlySummaryResponse | null>(null)
const copied = ref(false)

async function loadSummary() {
  loading.value = true
  errorMsg.value = ''
  try {
    const res = await fetchMonthlySummary(props.month)
    summary.value = res
    emit('pending-count', res.pendingCount)
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : '加载月度看板失败'
  } finally {
    loading.value = false
  }
}

watch(
  [() => props.month, () => props.refreshKey],
  () => {
    void loadSummary()
  },
  { immediate: true },
)

async function copyMyMagicLink() {
  if (!authState.session?.token) return
  const link = `${window.location.origin}/?token=${encodeURIComponent(authState.session.token)}`
  try {
    await navigator.clipboard.writeText(link)
    copied.value = true
    emit('toast', '已复制当前身份的免密登录链接')
    setTimeout(() => {
      copied.value = false
    }, 2000)
  } catch {
    emit('toast', '复制失败，请手动复制地址')
  }
}
</script>

<template>
  <div class="space-y-4">
    <!-- 月份切换 -->
    <div class="flex items-center justify-between bg-white rounded-2xl px-3 py-2 border border-slate-100 shadow-xs">
      <button
        type="button"
        class="p-2 rounded-xl text-slate-500 active:bg-slate-100"
        @click="emit('update:month', shiftMonth(month, -1))"
      >
        <ChevronLeft class="w-4 h-4" />
      </button>
      <div class="text-sm font-bold text-slate-900">{{ formatMonthLabel(month) }} 统计</div>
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
          @click="loadSummary"
        >
          <RefreshCw class="w-4 h-4" :class="loading ? 'animate-spin text-emerald-600' : ''" />
        </button>
      </div>
    </div>

    <p v-if="errorMsg" class="text-xs text-rose-600 bg-rose-50 px-3.5 py-2.5 rounded-2xl">
      {{ errorMsg }}
    </p>

    <template v-if="summary">
      <!-- 总支出主卡片 -->
      <div class="bg-gradient-to-br from-emerald-600 to-teal-700 text-white rounded-3xl p-5 shadow-md shadow-emerald-200/60">
        <div class="flex items-center justify-between text-xs text-emerald-100">
          <span>本月家庭总支出（{{ summary.txCount }} 笔）</span>
          <span v-if="summary.internalAmount > 0">
            已过滤内部转账 ¥{{ formatCurrency(summary.internalAmount) }}
          </span>
        </div>
        <div class="text-3xl font-bold mt-2 tracking-tight tabular-nums">
          ¥{{ formatCurrency(summary.totalAmount) }}
        </div>

        <div class="grid grid-cols-2 gap-3 mt-4 pt-4 border-t border-white/15">
          <div>
            <div class="text-[11px] text-emerald-100">共同支出</div>
            <div class="text-lg font-bold mt-0.5 tabular-nums">
              ¥{{ formatCurrency(summary.sharedAmount) }}
            </div>
          </div>
          <div>
            <div class="text-[11px] text-emerald-100">个人支出</div>
            <div class="text-lg font-bold mt-0.5 tabular-nums">
              ¥{{ formatCurrency(summary.personalAmount) }}
            </div>
          </div>
        </div>
      </div>

      <!-- 夫妻垫付对比卡片 -->
      <div class="bg-white rounded-3xl p-5 border border-slate-100 shadow-xs space-y-3.5">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-bold text-slate-900">夫妻垫付对比</h3>
          <span class="text-[11px] text-slate-400">不含内部转账</span>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div class="rounded-2xl bg-emerald-50/70 border border-emerald-100 p-3.5">
            <div class="flex items-center gap-1.5 text-xs font-semibold text-emerald-900">
              <span>👨</span>
              <span>老公支出</span>
            </div>
            <div class="text-lg font-bold text-slate-900 mt-1.5 tabular-nums">
              ¥{{ formatCurrency(summary.byRecorder.husband.total) }}
            </div>
            <div class="text-[11px] text-slate-500 mt-1 space-y-0.5">
              <div>共同：¥{{ formatCurrency(summary.byRecorder.husband.shared) }}</div>
              <div>个人：¥{{ formatCurrency(summary.byRecorder.husband.personal) }}</div>
            </div>
          </div>

          <div class="rounded-2xl bg-rose-50/70 border border-rose-100 p-3.5">
            <div class="flex items-center gap-1.5 text-xs font-semibold text-rose-900">
              <span>👩</span>
              <span>媳妇支出</span>
            </div>
            <div class="text-lg font-bold text-slate-900 mt-1.5 tabular-nums">
              ¥{{ formatCurrency(summary.byRecorder.wife.total) }}
            </div>
            <div class="text-[11px] text-slate-500 mt-1 space-y-0.5">
              <div>共同：¥{{ formatCurrency(summary.byRecorder.wife.shared) }}</div>
              <div>个人：¥{{ formatCurrency(summary.byRecorder.wife.personal) }}</div>
            </div>
          </div>
        </div>

        <div class="px-3.5 py-2.5 rounded-2xl bg-slate-50 text-xs text-slate-600">
          <template v-if="summary.settlement.morePaidBy === 'even'">
            本月共同支出双方垫付持平 🎉
          </template>
          <template v-else-if="summary.settlement.morePaidBy === 'husband'">
            共同支出中，<strong class="text-slate-900">老公</strong>多垫付
            <strong class="text-emerald-700">¥{{ formatCurrency(Math.abs(summary.settlement.sharedDiff)) }}</strong>
            （若 AA 平摊，媳妇可转老公 ¥{{ formatCurrency(summary.settlement.halfDiff) }}）
          </template>
          <template v-else>
            共同支出中，<strong class="text-slate-900">媳妇</strong>多垫付
            <strong class="text-rose-600">¥{{ formatCurrency(Math.abs(summary.settlement.sharedDiff)) }}</strong>
            （若 AA 平摊，老公可转媳妇 ¥{{ formatCurrency(summary.settlement.halfDiff) }}）
          </template>
        </div>
      </div>

      <!-- 分类支出排行 -->
      <div class="bg-white rounded-3xl p-5 border border-slate-100 shadow-xs space-y-3.5">
        <h3 class="text-sm font-bold text-slate-900">分类支出排行</h3>

        <div v-if="summary.byCategory.length === 0" class="py-6 text-center text-xs text-slate-400">
          本月暂无支出分类数据
        </div>

        <div v-else class="space-y-3">
          <div v-for="cat in summary.byCategory" :key="cat.category" class="space-y-1.5">
            <div class="flex items-center justify-between text-xs">
              <div class="flex items-center gap-2">
                <span class="font-semibold text-slate-800">{{ cat.category }}</span>
                <span class="text-slate-400">{{ cat.count }} 笔 · {{ cat.ratio }}%</span>
              </div>
              <span class="font-bold text-slate-900 tabular-nums">¥{{ formatCurrency(cat.amount) }}</span>
            </div>
            <div class="h-2 rounded-full bg-slate-100 overflow-hidden">
              <div
                class="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all"
                :style="{ width: `${Math.max(cat.ratio, 2)}%` }"
              />
            </div>
          </div>
        </div>
      </div>
    </template>

    <!-- 身份与设置 -->
    <div class="bg-white rounded-3xl p-4 border border-slate-100 shadow-xs flex items-center justify-between">
      <div class="flex items-center gap-2.5">
        <span class="text-xl">{{ authState.session?.recorder === 'wife' ? '👩' : '👨' }}</span>
        <div>
          <div class="text-xs font-semibold text-slate-900">
            当前身份：{{ authState.session?.label }}
          </div>
          <div class="text-[11px] text-slate-400">本机自动免登中</div>
        </div>
      </div>
      <div class="flex items-center gap-2">
        <button
          type="button"
          class="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-600 text-xs font-medium inline-flex items-center gap-1"
          @click="copyMyMagicLink"
        >
          <Check v-if="copied" class="w-3.5 h-3.5 text-emerald-600" />
          <Copy v-else class="w-3.5 h-3.5" />
          免密链接
        </button>
        <button
          type="button"
          class="px-3 py-1.5 rounded-xl bg-rose-50 text-rose-600 text-xs font-medium inline-flex items-center gap-1"
          @click="logout"
        >
          <LogOut class="w-3.5 h-3.5" />
          切换
        </button>
      </div>
    </div>
  </div>
</template>
