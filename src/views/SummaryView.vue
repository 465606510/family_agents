<script setup lang="ts">
import { ref, watch } from 'vue'
import type { MonthlySummaryResponse } from '@shared/types'
import { fetchMonthlySummary } from '@/api/client'
import { formatCurrency, formatMonthLabel, shiftMonth } from '@/utils/date'

const props = defineProps<{
  month: string
  refreshKey: number
}>()

const emit = defineEmits<{
  (e: 'update:month', month: string): void
  (e: 'pending-count', count: number): void
}>()

const refreshing = ref(false)
const errorMsg = ref('')
const summary = ref<MonthlySummaryResponse | null>(null)

async function loadSummary() {
  errorMsg.value = ''
  try {
    const res = await fetchMonthlySummary(props.month)
    summary.value = res
    emit('pending-count', res.pendingCount)
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : '加载月度看板失败'
  } finally {
    refreshing.value = false
  }
}

watch(
  [() => props.month, () => props.refreshKey],
  () => {
    void loadSummary()
  },
  { immediate: true },
)
</script>

<template>
  <van-pull-refresh v-model="refreshing" @refresh="loadSummary">
    <div class="space-y-3.5 min-h-[70dvh]">
      <!-- 月份切换 -->
      <div class="flex items-center justify-between bg-white rounded-[4px] px-2 py-1.5 shadow-xs">
        <van-button
          icon="arrow-left"
          size="small"
          :border="false"
          @click="emit('update:month', shiftMonth(month, -1))"
        />
        <span class="text-sm font-bold text-slate-900">{{ formatMonthLabel(month) }} 统计</span>
        <van-button
          icon="arrow"
          size="small"
          :border="false"
          @click="emit('update:month', shiftMonth(month, 1))"
        />
      </div>

      <van-notice-bar
        v-if="errorMsg"
        color="#e11d48"
        background="#fff1f2"
        left-icon="warning-o"
        :text="errorMsg"
        class="rounded-[4px]!"
      />

      <template v-if="summary">
        <!-- 总支出主卡片 -->
        <div class="bg-gradient-to-br from-emerald-600 to-teal-700 text-white rounded-[4px] p-5 shadow-sm">
          <div class="text-xs text-emerald-100">
            本月家庭总支出（{{ summary.txCount }} 笔）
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

        <!-- 成员支出 -->
        <div class="bg-white rounded-[4px] p-4 shadow-xs space-y-3">
          <div class="text-sm font-bold text-slate-900">成员支出</div>

          <div class="grid grid-cols-2 gap-3">
            <div class="rounded-[4px] bg-emerald-50/70 p-3">
              <div class="flex items-center gap-1.5 text-xs font-semibold text-emerald-900">
                <img
                  src="/avatar-husband.png"
                  alt="老公"
                  class="w-5 h-5 rounded-full object-cover border border-white shadow-xs"
                />
                <span>老公支出</span>
              </div>
              <div class="text-lg font-bold text-slate-900 mt-1.5 tabular-nums">
                ¥{{ formatCurrency(summary.byRecorder.husband.total) }}
              </div>
              <div class="text-[11px] text-slate-500 mt-1">
                共 {{ summary.byRecorder.husband.count }} 笔
              </div>
            </div>

            <div class="rounded-[4px] bg-rose-50/70 p-3">
              <div class="flex items-center gap-1.5 text-xs font-semibold text-rose-900">
                <img
                  src="/avatar-wife.png"
                  alt="媳妇"
                  class="w-5 h-5 rounded-full object-cover border border-white shadow-xs"
                />
                <span>媳妇支出</span>
              </div>
              <div class="text-lg font-bold text-slate-900 mt-1.5 tabular-nums">
                ¥{{ formatCurrency(summary.byRecorder.wife.total) }}
              </div>
              <div class="text-[11px] text-slate-500 mt-1">
                共 {{ summary.byRecorder.wife.count }} 笔
              </div>
            </div>
          </div>
        </div>

        <!-- 分类支出排行 -->
        <div class="bg-white rounded-[4px] p-4 shadow-xs space-y-3">
          <div class="text-sm font-bold text-slate-900">分类支出排行</div>

          <van-empty
            v-if="summary.byCategory.length === 0"
            image-size="60"
            description="本月暂无支出分类数据"
          />

          <div v-else class="space-y-3.5">
            <div v-for="cat in summary.byCategory" :key="cat.category" class="space-y-1.5">
              <div class="flex items-center justify-between text-xs">
                <div class="flex items-center gap-1.5">
                  <span class="font-semibold text-slate-800">{{ cat.category }}</span>
                  <span class="text-slate-400">{{ cat.count }} 笔 · {{ cat.ratio }}%</span>
                </div>
                <span class="font-bold text-slate-900 tabular-nums">
                  ¥{{ formatCurrency(cat.amount) }}
                </span>
              </div>
              <van-progress
                :percentage="Math.min(Math.max(cat.ratio, 2), 100)"
                stroke-width="7"
                :show-pivot="false"
                color="linear-gradient(to right, #10b981, #0d9488)"
                track-color="#f1f5f9"
              />
            </div>
          </div>
        </div>
      </template>
    </div>
  </van-pull-refresh>
</template>
