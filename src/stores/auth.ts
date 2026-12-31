import { reactive } from 'vue'
import type { AuthSession, Recorder } from '@shared/types'

const STORAGE_KEY = 'family_ledger_session_v1'

interface AuthState {
  session: AuthSession | null
  initializing: boolean
  error: string
}

function loadSavedSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as AuthSession
    if (parsed && parsed.token && (parsed.recorder === 'husband' || parsed.recorder === 'wife')) {
      return parsed
    }
  } catch {
    // ignore corrupted local storage
  }
  return null
}

const state = reactive<AuthState>({
  session: loadSavedSession(),
  initializing: true,
  error: '',
})

function persistSession(session: AuthSession | null) {
  state.session = session
  if (session) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session))
  } else {
    localStorage.removeItem(STORAGE_KEY)
  }
}

export function useAuth() {
  async function initAuth() {
    state.initializing = true
    state.error = ''
    try {
      // 支持专属直达链接：https://域名/?token=xxx（发给另一半一键免输登录）
      const params = new URLSearchParams(window.location.search)
      const urlToken = params.get('token')?.trim()

      if (urlToken) {
        const ok = await loginWithToken(urlToken)
        // 清理地址栏中的敏感 token 参数，防止截屏泄露
        params.delete('token')
        const cleanSearch = params.toString()
        const cleanUrl = `${window.location.pathname}${cleanSearch ? `?${cleanSearch}` : ''}${window.location.hash}`
        window.history.replaceState({}, '', cleanUrl)
        if (ok) return
      }

      // 校验已保存的 session 是否仍然有效
      if (state.session?.token) {
        const resp = await fetch('/api/me', {
          headers: { Authorization: `Bearer ${state.session.token}` },
        })
        if (resp.ok) {
          const data = (await resp.json()) as { recorder: Recorder; label: string }
          persistSession({
            token: state.session.token,
            recorder: data.recorder,
            label: data.label,
          })
        } else if (resp.status === 401) {
          persistSession(null)
        }
      }
    } catch {
      // 弱网或离线时保留本地 session，待后续请求再校验
    } finally {
      state.initializing = false
    }
  }

  async function loginWithPasscode(role: Recorder, passcode: string): Promise<boolean> {
    state.error = ''
    const resp = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role, passcode }),
    })
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean
      token?: string
      recorder?: Recorder
      label?: string
      error?: string
    }

    if (!resp.ok || !data.ok || !data.token || !data.recorder) {
      state.error = data.error || '验证失败，请检查家庭口令'
      return false
    }

    persistSession({
      token: data.token,
      recorder: data.recorder,
      label: data.label || (data.recorder === 'husband' ? '老公' : '媳妇'),
    })
    return true
  }

  async function loginWithToken(token: string): Promise<boolean> {
    state.error = ''
    const resp = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    })
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean
      token?: string
      recorder?: Recorder
      label?: string
      error?: string
    }

    if (!resp.ok || !data.ok || !data.token || !data.recorder) {
      state.error = data.error || '专属 Token 无效'
      return false
    }

    persistSession({
      token: data.token,
      recorder: data.recorder,
      label: data.label || (data.recorder === 'husband' ? '老公' : '媳妇'),
    })
    return true
  }

  function logout() {
    persistSession(null)
  }

  return {
    state,
    initAuth,
    loginWithPasscode,
    loginWithToken,
    logout,
  }
}
