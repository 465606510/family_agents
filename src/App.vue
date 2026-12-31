<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { showConfirmDialog, showSuccessToast, showToast } from 'vant'
import type { Transaction } from '@shared/types'
import { useAuth } from '@/stores/auth'
import { getCurrentMonth } from '@/utils/date'
import LoginView from '@/components/LoginView.vue'
import TransactionDrawer from '@/components/TransactionDrawer.vue'
import UploadView from '@/views/UploadView.vue'
import ListView from '@/views/ListView.vue'
import SummaryView from '@/views/SummaryView.vue'

type TabKey = 'upload' | 'list' | 'summary'

const { state: authState, initAuth, logout } = useAuth()

const activeTab = ref<TabKey>('list')
const currentMonth = ref(getCurrentMonth())
const refreshKey = ref(0)
const pendingCount = ref(0)
const editingTx = ref<Transaction | null>(null)

function triggerRefresh() {
  refreshKey.value += 1
}

function handleTxUpdated() {
  editingTx.value = null
  triggerRefresh()
  showSuccessToast('已确认并保存')
}

function handleTxDeleted() {
  editingTx.value = null
  triggerRefresh()
  showToast('已删除该条账单')
}

async function handleAvatarClick() {
  if (!authState.session) return
  try {
    await showConfirmDialog({
      title: `当前身份：${authState.session.label}`,
      message: '是否退出当前身份并重新登录？',
      confirmButtonText: '切换身份',
      confirmButtonColor: '#e11d48',
    })
    logout()
  } catch {
    // cancelled
  }
}

onMounted(() => {
  void initAuth()
})
</script>

<template>
  <!-- 初始化加载 -->
  <div v-if="authState.initializing" class="min-h-dvh flex items-center justify-center bg-[#f7f8fa]">
    <div class="text-center">
      <img
        src="/icon-180.png"
        alt="家庭智能账本"
        class="w-16 h-16 mx-auto rounded-[4px] shadow-md object-cover mb-3"
      />
      <van-loading size="20px" vertical>正在连接家庭账本...</van-loading>
    </div>
  </div>

  <!-- 首次登录 -->
  <LoginView v-else-if="!authState.session" />

  <!-- 主界面 -->
  <div v-else class="min-h-dvh bg-[#f7f8fa]">
    <!-- 顶部 Vant NavBar -->
    <van-nav-bar fixed placeholder safe-area-inset-top :border="false" class="shadow-[0_1px_4px_rgba(0,0,0,0.03)]">
      <template #left>
        <div class="flex items-center gap-2">
          <img
            src="/icon-180.png"
            alt="家庭智能账本"
            class="w-7 h-7 rounded-[4px] object-cover shadow-xs"
          />
          <span class="text-base font-bold text-slate-900">家庭智能账本</span>
        </div>
      </template>
      <template #right>
        <button
          type="button"
          :title="`当前身份：${authState.session.label}（点击切换）`"
          class="w-8 h-8 rounded-full overflow-hidden border-2 shadow-xs active:scale-95 transition shrink-0"
          :class="
            authState.session.recorder === 'wife'
              ? 'border-rose-300'
              : 'border-emerald-400'
          "
          @click="handleAvatarClick"
        >
          <img
            :src="authState.session.recorder === 'wife' ? '/avatar-wife.png' : '/avatar-husband.png'"
            :alt="authState.session.label"
            class="w-full h-full object-cover"
          />
        </button>
      </template>
    </van-nav-bar>

    <!-- 页面主内容区 -->
    <main class="max-w-lg mx-auto px-3.5 pt-3 pb-20">
      <UploadView
        v-if="activeTab === 'upload'"
        @changed="triggerRefresh"
        @edit-tx="(tx) => (editingTx = tx)"
      />
      <ListView
        v-else-if="activeTab === 'list'"
        v-model:month="currentMonth"
        :refresh-key="refreshKey"
        @edit-tx="(tx) => (editingTx = tx)"
        @pending-count="(c) => (pendingCount = c)"
        @changed="triggerRefresh"
      />
      <SummaryView
        v-else
        v-model:month="currentMonth"
        :refresh-key="refreshKey"
        @pending-count="(c) => (pendingCount = c)"
      />
    </main>

    <!-- 底部 Vant Tabbar -->
    <van-tabbar v-model="activeTab" fixed placeholder safe-area-inset-bottom>
      <van-tabbar-item name="upload" icon="photograph">记账</van-tabbar-item>
      <van-tabbar-item
        name="list"
        icon="orders-o"
        :badge="pendingCount > 0 ? (pendingCount > 99 ? '99+' : pendingCount) : undefined"
      >
        明细
      </van-tabbar-item>
      <van-tabbar-item name="summary" icon="chart-trending-o">看板</van-tabbar-item>
    </van-tabbar>

    <!-- 账单复核/编辑底部弹层 -->
    <TransactionDrawer
      :transaction="editingTx"
      @close="editingTx = null"
      @updated="handleTxUpdated"
      @deleted="handleTxDeleted"
    />
  </div>
</template>
