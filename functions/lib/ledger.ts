import {
  OWNERSHIP_LABELS,
  type Category,
  type DuplicateCandidate,
  type ExtractedTransaction,
  type MerchantRule,
  type Ownership,
  type Recorder,
  type Transaction,
  type TransactionStatus,
  type UploadResultItem,
} from '../../shared/types'

export function normalizeMerchantKey(merchant: string): string {
  return merchant
    .toLowerCase()
    .replace(/[\s\-_.,，。()（）【】[\]·•/\\]/g, '')
    .trim()
}

export function computeDedupHash(item: {
  tx_date: string
  amount: number
  merchant: string
  order_no?: string | null
}): string {
  if (item.order_no && item.order_no.trim().length >= 6) {
    return `order:${item.order_no.trim()}`
  }
  const day = item.tx_date.slice(0, 10)
  const cents = Math.round(Math.abs(item.amount) * 100)
  const merchantKey = normalizeMerchantKey(item.merchant).slice(0, 32)
  return `fp:${day}|${cents}|${merchantKey}`
}

export async function loadMerchantRules(db: D1Database): Promise<MerchantRule[]> {
  const res = await db
    .prepare(
      'SELECT id, keyword, default_category, default_ownership, updated_at FROM merchant_rules ORDER BY LENGTH(keyword) DESC',
    )
    .all<MerchantRule>()
  return res.results ?? []
}

export function matchMerchantRule(
  merchant: string,
  note: string,
  rules: MerchantRule[],
): MerchantRule | null {
  const haystack = `${merchant} ${note}`.toLowerCase()
  for (const rule of rules) {
    const kw = rule.keyword.trim().toLowerCase()
    if (kw && haystack.includes(kw)) {
      return rule
    }
  }
  return null
}

export async function upsertMerchantRule(
  db: D1Database,
  keyword: string,
  category: Category,
  ownership: Ownership,
): Promise<void> {
  const cleanKw = keyword.trim()
  if (!cleanKw || ownership === 'internal') return
  await db
    .prepare(
      `INSERT INTO merchant_rules (keyword, default_category, default_ownership, updated_at)
       VALUES (?, ?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(keyword) DO UPDATE SET
         default_category = excluded.default_category,
         default_ownership = excluded.default_ownership,
         updated_at = CURRENT_TIMESTAMP`,
    )
    .bind(cleanKw.slice(0, 60), category, ownership)
    .run()
}

function parseBeijingMs(txDate: string): number {
  const iso = txDate.replace(' ', 'T') + '+08:00'
  const t = Date.parse(iso)
  return Number.isNaN(t) ? Date.now() : t
}

export interface DuplicateCheckResult {
  kind: 'none' | 'hard' | 'soft'
  reason?: string
  matches: DuplicateCandidate[]
}

/**
 * 3 层去重检查：
 * - hard（强重复）：交易单号完全相同；或 5 分钟内同金额 + 同商户 + 同记录人
 * - soft（疑似重复）：同一天内金额完全一致（可能是跨平台截图或手动重录）
 */
export async function checkDuplicate(
  db: D1Database,
  item: {
    tx_date: string
    amount: number
    merchant: string
    order_no?: string | null
  },
  recorder: Recorder,
): Promise<DuplicateCheckResult> {
  const dedupHash = computeDedupHash(item)

  // 第 1 层 A：交易单号精确命中 -> 强重复
  if (dedupHash.startsWith('order:')) {
    const byOrder = await db
      .prepare(
        'SELECT id, tx_date, amount, merchant, recorder, category FROM transactions WHERE dedup_hash = ? LIMIT 5',
      )
      .bind(dedupHash)
      .all<DuplicateCandidate>()
    if ((byOrder.results?.length ?? 0) > 0) {
      return {
        kind: 'hard',
        reason: '交易单号已存在',
        matches: byOrder.results,
      }
    }
  }

  // 查询同一天内相同金额的记录（用于第 1 层 B 和第 2/3 层软去重）
  const day = item.tx_date.slice(0, 10)
  const sameDayRes = await db
    .prepare(
      `SELECT id, tx_date, amount, merchant, recorder, category
       FROM transactions
       WHERE substr(tx_date, 1, 10) = ?
         AND ABS(amount - ?) < 0.005
       ORDER BY tx_date DESC
       LIMIT 10`,
    )
    .bind(day, item.amount)
    .all<DuplicateCandidate>()

  const sameDayMatches = sameDayRes.results ?? []
  if (sameDayMatches.length === 0) {
    return { kind: 'none', matches: [] }
  }

  // 第 1 层 B：5 分钟内同金额 + 同商户 + 同记录人 -> 手抖连拍强重复
  const targetMs = parseBeijingMs(item.tx_date)
  const targetMerchant = normalizeMerchantKey(item.merchant)
  const rapidDup = sameDayMatches.find((m) => {
    const diffMs = Math.abs(parseBeijingMs(m.tx_date) - targetMs)
    return (
      diffMs <= 5 * 60 * 1000 &&
      m.recorder === recorder &&
      normalizeMerchantKey(m.merchant) === targetMerchant
    )
  })

  if (rapidDup) {
    return {
      kind: 'hard',
      reason: '5 分钟内已存在相同金额与商户的记录',
      matches: [rapidDup],
    }
  }

  // 第 2/3 层：同天同金额但商户或时间不同 -> 软去重提醒
  return {
    kind: 'soft',
    reason: '今天已存在相同金额的账单记录',
    matches: sameDayMatches,
  }
}

export async function processExtractedTransactions(
  db: D1Database,
  extractedList: ExtractedTransaction[],
  recorder: Recorder,
): Promise<UploadResultItem[]> {
  const rules = await loadMerchantRules(db)
  const results: UploadResultItem[] = []

  for (const raw of extractedList) {
    let category: Category = raw.category
    let ownership: Ownership = raw.ownership
    let matchedRule = false

    // 内部转账优先保留 internal；普通消费尝试套用商户习惯规则
    if (ownership !== 'internal') {
      const rule = matchMerchantRule(raw.merchant, raw.note, rules)
      if (rule) {
        category = rule.default_category
        ownership = rule.default_ownership
        matchedRule = true
      }
    }

    const dup = await checkDuplicate(db, raw, recorder)
    if (dup.kind === 'hard') {
      results.push({
        action: 'skipped',
        reason: dup.reason,
        duplicateOf: dup.matches,
        raw: { ...raw, category, ownership },
      })
      continue
    }

    let status: TransactionStatus = 'confirmed'
    if (dup.kind === 'soft') {
      status = 'duplicate_warning'
    } else if (raw.confidence === 'low' && !matchedRule) {
      status = 'pending'
    } else if (ownership === 'internal') {
      status = 'pending'
    }

    const dedupHash = computeDedupHash(raw)
    const insertRes = await db
      .prepare(
        `INSERT INTO transactions
         (tx_date, amount, merchant, category, ownership, recorder, payment_method, status, dedup_hash, note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        raw.tx_date,
        raw.amount,
        raw.merchant,
        category,
        ownership,
        recorder,
        raw.payment_method || '未知',
        status,
        dedupHash,
        raw.note || '',
      )
      .run()

    const insertedId = insertRes.meta.last_row_id
    const saved = await db
      .prepare('SELECT * FROM transactions WHERE id = ?')
      .bind(insertedId)
      .first<Transaction>()

    results.push({
      action: dup.kind === 'soft' ? 'duplicate_warning' : 'inserted',
      transaction: saved ?? undefined,
      reason: dup.reason,
      duplicateOf: dup.kind === 'soft' ? dup.matches : undefined,
      raw: { ...raw, category, ownership },
    })
  }

  return results
}

export function formatShortcutMessage(items: UploadResultItem[]): string {
  if (items.length === 0) {
    return '未从图片中识别到有效消费记录，请确认截图包含金额信息'
  }

  if (items.length === 1) {
    const it = items[0]
    const amt = it.raw.amount.toFixed(2)
    if (it.action === 'skipped') {
      return `已跳过重复账单：¥${amt}（${it.raw.merchant}）`
    }
    const tx = it.transaction
    const cat = tx?.category ?? it.raw.category
    const ownLabel = OWNERSHIP_LABELS[tx?.ownership ?? it.raw.ownership]
    if (it.action === 'duplicate_warning') {
      return `⚠️ 疑似重复：${cat} ¥${amt}（${it.raw.merchant}），今日已有同金额记录，请到待确认核对`
    }
    const pendingTip = tx?.status === 'pending' ? '（待确认）' : ''
    return `已记账：${cat} ¥${amt} · ${ownLabel}（${it.raw.merchant}）${pendingTip}`
  }

  const inserted = items.filter((i) => i.action === 'inserted' || i.action === 'duplicate_warning')
  const warnings = items.filter((i) => i.action === 'duplicate_warning')
  const skipped = items.filter((i) => i.action === 'skipped')

  if (inserted.length === 0) {
    return `识别到 ${items.length} 笔记录，全部为已记过的重复账单，已跳过`
  }

  const total = inserted.reduce((sum, i) => sum + (i.transaction?.amount ?? i.raw.amount), 0)
  const parts = [`已批量记账 ${inserted.length} 笔，共 ¥${total.toFixed(2)}`]
  if (warnings.length > 0) parts.push(`${warnings.length} 笔疑似重复`)
  if (skipped.length > 0) parts.push(`跳过 ${skipped.length} 笔重复`)
  return parts.join(' · ')
}
