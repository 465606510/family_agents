<script setup lang="ts">
import { ref } from 'vue'
import type { Recorder } from '@shared/types'
import { useAuth } from '@/stores/auth'
import { KeyRound, ShieldCheck } from 'lucide-vue-next'

const { state, loginWithPasscode, loginWithToken } = useAuth()

const selectedRole = ref<Recorder>('husband')
const passcode = ref('')
const tokenMode = ref(false)
const rawToken = ref('')
const submitting = ref(false)

async function handleSubmit() {
  if (submitting.value) return
  submitting.value = true
  try {
    if (tokenMode.value) {
      await loginWithToken(rawToken.value)
    } else {
      await loginWithPasscode(selectedRole.value, passcode.value)
    }
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="min-h-dvh flex flex-col justify-center px-6 py-10 bg-gradient-to-b from-emerald-50/70 via-slate-50 to-slate-100">
    <div class="w-full max-w-sm mx-auto">
      <div class="text-center mb-8">
        <div class="w-16 h-16 mx-auto mb-4 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 shadow-lg shadow-emerald-200 flex items-center justify-center text-white text-3xl font-bold">
          ¥
        </div>
        <h1 class="text-2xl font-bold text-slate-900 tracking-tight">家庭智能账本</h1>
        <p class="text-sm text-slate-500 mt-1.5">首次打开选择身份并验证口令，后续永久免登</p>
      </div>

      <form
        class="bg-white rounded-3xl p-6 shadow-sm border border-slate-100 space-y-5"
        @submit.prevent="handleSubmit"
      >
        <template v-if="!tokenMode">
          <div>
            <label class="block text-xs font-medium text-slate-500 mb-2.5">你是哪位？</label>
            <div class="grid grid-cols-2 gap-3">
              <button
                type="button"
                class="flex flex-col items-center justify-center py-4 rounded-2xl border-2 transition-all active:scale-[0.98]"
                :class="
                  selectedRole === 'husband'
                    ? 'border-emerald-500 bg-emerald-50/70 text-emerald-800 shadow-xs'
                    : 'border-slate-100 bg-slate-50/60 text-slate-600'
                "
                @click="selectedRole = 'husband'"
              >
                <span class="text-3xl mb-1.5">👨</span>
                <span class="text-sm font-semibold">我是老公</span>
              </button>

              <button
                type="button"
                class="flex flex-col items-center justify-center py-4 rounded-2xl border-2 transition-all active:scale-[0.98]"
                :class="
                  selectedRole === 'wife'
                    ? 'border-emerald-500 bg-emerald-50/70 text-emerald-800 shadow-xs'
                    : 'border-slate-100 bg-slate-50/60 text-slate-600'
                "
                @click="selectedRole = 'wife'"
              >
                <span class="text-3xl mb-1.5">👩</span>
                <span class="text-sm font-semibold">我是媳妇</span>
              </button>
            </div>
          </div>

          <div>
            <label class="block text-xs font-medium text-slate-500 mb-2">家庭口令</label>
            <div class="relative">
              <KeyRound class="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                v-model="passcode"
                type="password"
                autocomplete="current-password"
                placeholder="输入家庭约定口令"
                class="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
              />
            </div>
          </div>
        </template>

        <template v-else>
          <div>
            <label class="block text-xs font-medium text-slate-500 mb-2">个人专属 Token</label>
            <input
              v-model="rawToken"
              type="password"
              placeholder="粘贴 HUSBAND_TOKEN 或 WIFE_TOKEN"
              class="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
            />
          </div>
        </template>

        <p v-if="state.error" class="text-xs text-rose-600 bg-rose-50 px-3 py-2 rounded-xl">
          {{ state.error }}
        </p>

        <button
          type="submit"
          :disabled="submitting"
          class="w-full py-3.5 rounded-xl bg-emerald-600 text-white font-semibold text-sm shadow-sm shadow-emerald-200 active:scale-[0.99] transition disabled:opacity-50"
        >
          {{ submitting ? '验证中...' : '进入家庭账本' }}
        </button>

        <div class="pt-1 flex items-center justify-between text-xs text-slate-400">
          <span class="inline-flex items-center gap-1">
            <ShieldCheck class="w-3.5 h-3.5 text-emerald-500" />
            仅存本地安全凭证
          </span>
          <button
            type="button"
            class="text-emerald-600 font-medium"
            @click="tokenMode = !tokenMode"
          >
            {{ tokenMode ? '改用口令登录' : '用专属 Token 登录' }}
          </button>
        </div>
      </form>
    </div>
  </div>
</template>
