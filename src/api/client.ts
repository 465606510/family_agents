import type {
  ManualCreatePayload,
  ManualCreateResponse,
  MonthlySummaryResponse,
  Transaction,
  TransactionsListResponse,
  UpdateTransactionPayload,
  UploadResponse,
} from '@shared/types'
import { useAuth } from '@/stores/auth'

async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { state, logout } = useAuth()
  const headers = new Headers(init.headers)
  if (state.session?.token) {
    headers.set('Authorization', `Bearer ${state.session.token}`)
  }
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json')
  }

  const resp = await fetch(path, { ...init, headers })

  if (resp.status === 401) {
    logout()
    throw new Error('登录凭证已失效，请重新验证身份')
  }

  const data = (await resp.json().catch(() => null)) as { error?: string } | null
  if (!resp.ok) {
    throw new Error(data?.error || `请求失败 (${resp.status})`)
  }
  return data as T
}

export async function uploadReceiptImage(file: File): Promise<UploadResponse> {
  const form = new FormData()
  form.append('image', file)
  return apiRequest<UploadResponse>('/api/upload?format=json', {
    method: 'POST',
    body: form,
  })
}

export async function fetchTransactions(params: {
  month: string
  status?: string
  ownership?: string
  recorder?: string
}): Promise<TransactionsListResponse> {
  const search = new URLSearchParams({ month: params.month })
  if (params.status && params.status !== 'all') search.set('status', params.status)
  if (params.ownership && params.ownership !== 'all') search.set('ownership', params.ownership)
  if (params.recorder && params.recorder !== 'all') search.set('recorder', params.recorder)
  return apiRequest<TransactionsListResponse>(`/api/transactions?${search.toString()}`)
}

export async function createManualTransaction(
  payload: ManualCreatePayload,
): Promise<ManualCreateResponse> {
  return apiRequest<ManualCreateResponse>('/api/transactions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export async function updateTransaction(
  id: number,
  payload: UpdateTransactionPayload,
): Promise<{ ok: boolean; transaction: Transaction }> {
  return apiRequest<{ ok: boolean; transaction: Transaction }>(`/api/transactions/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export async function deleteTransaction(id: number): Promise<{ ok: boolean; deletedId: number }> {
  return apiRequest<{ ok: boolean; deletedId: number }>(`/api/transactions/${id}`, {
    method: 'DELETE',
  })
}

export async function fetchMonthlySummary(month: string): Promise<MonthlySummaryResponse> {
  const search = new URLSearchParams({ month })
  return apiRequest<MonthlySummaryResponse>(`/api/summary?${search.toString()}`)
}
