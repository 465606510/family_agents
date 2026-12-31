export const CATEGORIES = [
  '餐饮',
  '居家',
  '交通',
  '购物',
  '医疗',
  '人情',
  '娱乐',
  '其他',
] as const

export type Category = (typeof CATEGORIES)[number]

export type Ownership = 'shared' | 'personal' | 'internal'

export type Recorder = 'husband' | 'wife'

export type TransactionStatus = 'pending' | 'confirmed' | 'duplicate_warning'

export const OWNERSHIP_LABELS: Record<Ownership, string> = {
  shared: '共同支出',
  personal: '个人支出',
  internal: '内部转账',
}

export const RECORDER_LABELS: Record<Recorder, string> = {
  husband: '老公',
  wife: '媳妇',
}

export const STATUS_LABELS: Record<TransactionStatus, string> = {
  pending: '待确认',
  confirmed: '已确认',
  duplicate_warning: '疑似重复',
}

export const PAYMENT_METHODS = [
  '微信',
  '支付宝',
  '银行卡',
  '京东',
  '淘宝',
  '现金',
  '未知',
] as const

export interface Transaction {
  id: number
  tx_date: string
  amount: number
  merchant: string
  category: Category
  ownership: Ownership
  recorder: Recorder
  payment_method: string
  status: TransactionStatus
  dedup_hash: string | null
  note: string
  created_at: string
}

export interface MerchantRule {
  id: number
  keyword: string
  default_category: Category
  default_ownership: Exclude<Ownership, 'internal'>
  updated_at: string
}

export interface ExtractedTransaction {
  tx_date: string
  amount: number
  merchant: string
  note: string
  category: Category
  ownership: Ownership
  payment_method: string
  order_no?: string | null
  confidence: 'high' | 'low'
}

export interface DuplicateCandidate {
  id: number
  tx_date: string
  amount: number
  merchant: string
  recorder: Recorder
  category: Category
}

export interface UploadResultItem {
  action: 'inserted' | 'duplicate_warning' | 'skipped'
  transaction?: Transaction
  reason?: string
  duplicateOf?: DuplicateCandidate[]
  raw: ExtractedTransaction
}

export interface UploadResponse {
  ok: boolean
  message: string
  insertedCount: number
  warningCount: number
  skippedCount: number
  items: UploadResultItem[]
}

export interface TransactionsListResponse {
  transactions: Transaction[]
  pendingCount: number
}

export interface ManualCreatePayload {
  tx_date: string
  amount: number
  merchant: string
  category: Category
  ownership: Ownership
  recorder?: Recorder
  payment_method?: string
  note?: string
  save_rule?: boolean
  force?: boolean
}

export interface ManualCreateResponse {
  ok: boolean
  needsConfirmation?: boolean
  duplicates?: DuplicateCandidate[]
  transaction?: Transaction
}

export interface UpdateTransactionPayload {
  tx_date?: string
  amount?: number
  merchant?: string
  category?: Category
  ownership?: Ownership
  recorder?: Recorder
  payment_method?: string
  status?: TransactionStatus
  note?: string
  save_rule?: boolean
  rule_keyword?: string
}

export interface CategorySummaryItem {
  category: Category
  amount: number
  count: number
  ratio: number
}

export interface RecorderSummary {
  total: number
  shared: number
  personal: number
  count: number
}

export interface MonthlySummaryResponse {
  month: string
  totalAmount: number
  sharedAmount: number
  personalAmount: number
  internalAmount: number
  txCount: number
  pendingCount: number
  byCategory: CategorySummaryItem[]
  byRecorder: {
    husband: RecorderSummary
    wife: RecorderSummary
  }
  settlement: {
    /** 正数表示老公共同支出垫付更多，负数表示媳妇垫付更多 */
    sharedDiff: number
    /** AA 平摊差额（绝对值的一半） */
    halfDiff: number
    morePaidBy: Recorder | 'even'
  }
}

export interface AuthSession {
  token: string
  recorder: Recorder
  label: string
}
