<script setup lang="ts">
import { ref } from 'vue'
import type { Recorder } from '@shared/types'
import { useAuth } from '@/stores/auth'

const { state, loginWithPasscode } = useAuth()

const selectedRole = ref<Recorder>('husband')
const passcode = ref('')
const submitting = ref(false)

async function handleSubmit() {
  if (submitting.value) return
  submitting.value = true
  try {
    await loginWithPasscode(selectedRole.value, passcode.value)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="min-h-dvh flex flex-col justify-center px-5 py-10 bg-gradient-to-b from-emerald-50/60 via-[#f7f8fa] to-[#f2f4f7]">
    <div class="w-full max-w-sm mx-auto">
      <div class="text-center mb-7">
        <img
          src="/icon-180.png"
          alt="家庭智能账本"
          class="w-20 h-20 mx-auto mb-3.5 rounded-[4px] shadow-md object-cover border-2 border-white"
        />
        <h1 class="text-xl font-bold text-slate-900 tracking-tight">家庭智能账本</h1>
        <p class="text-xs text-slate-500 mt-1">首次打开选择身份并验证口令，后续永久免登</p>
      </div>

      <van-form @submit="handleSubmit" class="space-y-4">
        <div class="bg-white rounded-[4px] p-4 shadow-xs">
          <div class="text-xs font-medium text-slate-500 mb-3">你是哪位？</div>
          <div class="grid grid-cols-2 gap-3">
            <button
              type="button"
              class="flex flex-col items-center justify-center py-4 rounded-[4px] border-2 transition-all active:scale-[0.98]"
              :class="
                selectedRole === 'husband'
                  ? 'border-emerald-600 bg-emerald-50/70 text-emerald-800'
                  : 'border-slate-100 bg-slate-50 text-slate-600'
              "
              @click="selectedRole = 'husband'"
            >
              <img
                src="/avatar-husband.png"
                alt="我是老公"
                class="w-12 h-12 rounded-full object-cover border-2 border-white shadow-xs mb-2"
              />
              <span class="text-sm font-semibold">我是老公</span>
            </button>

            <button
              type="button"
              class="flex flex-col items-center justify-center py-4 rounded-[4px] border-2 transition-all active:scale-[0.98]"
              :class="
                selectedRole === 'wife'
                  ? 'border-emerald-600 bg-emerald-50/70 text-emerald-800'
                  : 'border-slate-100 bg-slate-50 text-slate-600'
              "
              @click="selectedRole = 'wife'"
            >
              <img
                src="/avatar-wife.png"
                alt="我是媳妇"
                class="w-12 h-12 rounded-full object-cover border-2 border-white shadow-xs mb-2"
              />
              <span class="text-sm font-semibold">我是媳妇</span>
            </button>
          </div>
        </div>

        <van-cell-group inset class="shadow-xs">
          <van-field
            v-model="passcode"
            type="password"
            name="passcode"
            label="家庭口令"
            left-icon="lock"
            placeholder="请输入家庭约定口令"
            clearable
            autocomplete="current-password"
          />
        </van-cell-group>

        <van-notice-bar
          v-if="state.error"
          color="#e11d48"
          background="#fff1f2"
          left-icon="warning-o"
          :text="state.error"
          class="rounded-[4px]!"
        />

        <div class="pt-1">
          <van-button
            block
            type="primary"
            native-type="submit"
            :loading="submitting"
            loading-text="验证中..."
            size="large"
          >
            进入家庭账本
          </van-button>
        </div>
      </van-form>
    </div>
  </div>
</template>
