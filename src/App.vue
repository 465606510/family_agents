<script setup lang="ts">
import { onMounted, ref } from 'vue'
import type { Transaction } from '@shared/types'
import { useAuth } from '@/stores/auth'
import { getCurrentMonth } from '@/utils/date'
import LoginView from '@/components/LoginView.vue'
import TransactionDrawer from '@/components/TransactionDrawer.vue'
import UploadView from '@/views/UploadView.vue'
import ListView from '@/views/ListView.vue'
import SummaryView from '@/views/SummaryView.vue'
import { Camera, List, PieChart } from 'lucide-vue-next'

type TabKey = 'upload' | 'list' | 'summary'

const { state: authState, initAuth } = useAuth()

const activeTab = ref<TabKey>('list')
const currentMonth = ref(getCurrentMonth())
const refreshKey = ref(0)
const pendingCount = ref(0)
const editingTx = ref<Transaction | null>(null)
const toastMessage = ref('')
let toastTimer: number | undefined

function showToast(msg: string) {
  toastMessage.value = msg
  if (toastTimer) window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    toastMessage.value = ''
  }, 2600)
}

function triggerRefresh() {
  refreshKey.value += 1
}

function handleTxUpdated() {
  editingTx.value = null
  triggerRefresh()
  showToast('已确认并保存修改')
}

function handleTxDeleted() {
  editingTx.value = null
  triggerRefresh()
  showToast('已删除该条账单')
}

onMounted(() => {
  void initAuth()
})
</script>

<template>
  <!-- 初始化加载 -->
  <div v-if="authState.initializing" class="min-h-dvh flex items-center justify-center bg-slate-50">
    <div class="text-center">
      <div class="w-12 h-12 mx-auto rounded-2xl bg-emerald-600 text-white text-2xl font-bold flex items-center justify-center animate-pulse">
        ¥
      </div>
      <p class="text-xs text-slate-400 mt-3">正在连接家庭账本...</p>
    </div>
  </div>

  <!-- 首次登录：选择老公/媳妇 + 家庭口令 -->
  <LoginView v-else-if="!authState.session" />

  <!-- 主界面 -->
  <div v-else class="min-h-dvh bg-slate-50 pb-24">
    <!-- 顶部栏 -->
    <header class="sticky top-0 z-30 bg-slate-50/90 backdrop-blur-md border-b border-slate-200/60 safe-top">
      <div class="max-w-lg mx-auto px-4 pb-3 flex items-center justify-between">
        <div class="flex items-center gap-2">
          <span class="w-7 h-7 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 text-white text-sm font-bold flex items-center justify-center">
            ¥
          </span>
          <h1 class="text-base font-bold text-slate-900">家庭智能账本</h1>
        </div>
        <span class="text-xs font-medium px-2.5 py-1 rounded-full bg-white border border-slate-200 text-slate-600">
          {{ authState.session.recorder === 'wife' ? '👩' : '👨' }} {{ authState.session.label }}
        </span>
      </div>
    </header>

    <!-- 轻提示 Toast -->
    <div
      v-if="toastMessage"
      class="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-slate-900/90 text-white text-xs font-medium shadow-lg whitespace-nowrap"
    >
      {{ toastMessage }}
    </div>

    <!-- 页面内容区 -->
    <main class="max-w-lg mx-auto px-4 pt-4">
      <UploadView
        v-if="activeTab === 'upload'"
        @changed="triggerRefresh"
        @edit-tx="(tx) => (editingTx = tx)"
        @toast="showToast"
      />
      <ListView
        v-else-if="activeTab === 'list'"
        v-model:month="currentMonth"
        :refresh-key="refreshKey"
        @edit-tx="(tx) => (editingTx = tx)"
        @pending-count="(c) => (pendingCount = c)"
      />
      <SummaryView
        v-else
        v-model:month="currentMonth"
        :refresh-key="refreshKey"
        @pending-count="(c) => (pendingCount = c)"
        @toast="showToast"
      />
    </main>

    <!-- 底部 iOS 风格导航栏 -->
    <nav class="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200/80 safe-bottom">
      <div class="max-w-lg mx-auto grid grid-cols-3 pt-2 pb-1">
        <button
          type="button"
          class="flex flex-col items-center gap-0.5 py-1 transition"
          :class="activeTab === 'upload' ? 'text-emerald-600' : 'text-slate-400'"
          @click="activeTab = 'upload'"
        >
          <Camera class="w-5 h-5" />
          <span class="text-[11px] font-medium">记账</span>
        </button>

        <button
          type="button"
          class="relative flex flex-col items-center gap-0.5 py-1 transition"
          :class="activeTab === 'list' ? 'text-emerald-600' : 'text-slate-400'"
          @click="activeTab = 'list'"
        >
          <div class="relative">
            <List class="w-5 h-5" />
            <span
              v-if="pendingCount > 0"
              class="absolute -top-1.5 -right-3 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-white text-[10px] font-bold flex items-center justify-center"
            >
              {{ pendingCount > 99 ? '99+' : pendingCount }}
            </span>
          </div>
          <span class="text-[11px] font-medium">明细</span>
        </button>

        <button
          type="button"
          class="flex flex-col items-center gap-0.5 py-1 transition"
          :class="activeTab === 'summary' ? 'text-emerald-600' : 'text-slate-400'"
          @click="activeTab = 'summary'"
        >
          <PieChart class="w-5 h-5" />
          <span class="text-[11px] font-medium">看板</span>
        </button>
      </div>
    </nav>

    <!-- 账单复核/编辑底部抽屉 -->
    <TransactionDrawer
      :transaction="editingTx"
      @close="editingTx = null"
      @updated="handleTxUpdated"
      @deleted="handleTxDeleted"
    />
  </div>
</template>
