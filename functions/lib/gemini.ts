import {
  CATEGORIES,
  type Category,
  type ExtractedTransaction,
  type Ownership,
} from '../../shared/types'
import { type Env, getBeijingNowString } from './env'

const CATEGORY_SET = new Set<string>(CATEGORIES)

function buildSystemPrompt(beijingNow: string): string {
  const currentYear = beijingNow.slice(0, 4)
  return `你是一个专业的中国家庭财务记账助手。请识别用户上传的支付截图（微信、支付宝、云闪付、银行卡）、账单流水列表长截图或电商（淘宝、京东、拼多多、美团、饿了么、山姆、盒马等）订单详情页，提取出所有真实的消费或转账记录。

当前北京时间：${beijingNow}（年份：${currentYear}）

请严格遵守以下规则：
1. 严格按照指定的 JSON Schema 返回结果，返回一个包含 transactions 数组的 JSON 对象。如果图片里完全没有消费或金额信息，返回空数组 []。
2. 日期时间 tx_date 格式必须为 "YYYY-MM-DD HH:MM:SS"。如果截图中只有月日（如 "05-12 18:30"），年份默认补全为 ${currentYear}；如果显示“今天”“昨天”或没有时间，请结合当前北京时间 ${beijingNow} 推算。
3. 金额 amount 必须为正数（去掉负号、¥ 符号和逗号）。注意只提取“实付金额”，不要把原价、优惠金额重复计入。已退款/已取消的订单不要提取。
4. 归属 ownership 判断规则：
   - shared：家庭日常买菜、生鲜水果、水电燃气物业、共同外卖聚餐、居家日用品、超市采购、家庭出行、母婴宠物等。
   - personal：个人数码电子、个人服饰鞋包、美妆护肤、理发、个人游戏/爱好、个人咖啡奶茶等。
   - internal：夫妻/家庭成员之间的互相转账、微信红包、亲属卡还款、本人不同银行卡间互转、余额宝/零钱通转入转出、信用卡还款（避免重复计入支出）。
   - 如果拿不准是 shared 还是 personal，默认填 shared，并将 confidence 设为 "low" 以便用户在网页端复核。
5. 分类 category 必须严格从以下 8 个值中选一个：${CATEGORIES.join('、')}。
6. note 填具体商品名或消费摘要（尽量简明，不超过 40 字）；如果能看到交易单号/订单号请填入 order_no，看不到填 ""。
7. payment_method 填写支付渠道（如 微信、支付宝、银行卡、京东、淘宝、未知）。`
}

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    transactions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          tx_date: { type: 'STRING', description: 'YYYY-MM-DD HH:MM:SS' },
          amount: { type: 'NUMBER', description: '实付正数金额' },
          merchant: { type: 'STRING', description: '商户名称或收款方' },
          note: { type: 'STRING', description: '具体商品名称或备注摘要' },
          category: {
            type: 'STRING',
            enum: [...CATEGORIES],
          },
          ownership: {
            type: 'STRING',
            enum: ['shared', 'personal', 'internal'],
          },
          payment_method: { type: 'STRING', description: '微信/支付宝/银行卡/京东/淘宝/未知' },
          order_no: { type: 'STRING', description: '交易单号或订单号，没有则填空字符串' },
          confidence: {
            type: 'STRING',
            enum: ['high', 'low'],
          },
        },
        required: [
          'tx_date',
          'amount',
          'merchant',
          'note',
          'category',
          'ownership',
          'payment_method',
          'order_no',
          'confidence',
        ],
      },
    },
  },
  required: ['transactions'],
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  const chunkSize = 0x8000
  let binary = ''
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize)
    binary += String.fromCharCode(...slice)
  }
  return btoa(binary)
}

function normalizeDateTime(raw: unknown, fallbackNow: string): string {
  if (typeof raw !== 'string') return fallbackNow
  const cleaned = raw.trim().replace(/\//g, '-').replace('T', ' ')
  if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}$/.test(cleaned)) {
    return cleaned
  }
  if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}$/.test(cleaned)) {
    return `${cleaned}:00`
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) {
    return `${cleaned} ${fallbackNow.slice(11)}`
  }
  return fallbackNow
}

function normalizeCategory(raw: unknown): Category {
  if (typeof raw === 'string' && CATEGORY_SET.has(raw.trim())) {
    return raw.trim() as Category
  }
  return '其他'
}

function normalizeOwnership(raw: unknown): Ownership {
  if (raw === 'shared' || raw === 'personal' || raw === 'internal') {
    return raw
  }
  return 'shared'
}

function parseGeminiTransactions(rawText: string, fallbackNow: string): ExtractedTransaction[] {
  const trimmed = rawText.trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim()
  const parsed = JSON.parse(trimmed) as { transactions?: unknown[] }
  const list = Array.isArray(parsed?.transactions) ? parsed.transactions : []

  const results: ExtractedTransaction[] = []
  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    const obj = item as Record<string, unknown>
    const amount = Math.abs(Number(obj.amount))
    if (!Number.isFinite(amount) || amount <= 0) continue

    const merchant =
      typeof obj.merchant === 'string' && obj.merchant.trim()
        ? obj.merchant.trim().slice(0, 80)
        : '未知商户'

    const orderNo =
      typeof obj.order_no === 'string' && obj.order_no.trim().length >= 6
        ? obj.order_no.trim().slice(0, 100)
        : null

    results.push({
      tx_date: normalizeDateTime(obj.tx_date, fallbackNow),
      amount: Math.round(amount * 100) / 100,
      merchant,
      note: typeof obj.note === 'string' ? obj.note.trim().slice(0, 120) : '',
      category: normalizeCategory(obj.category),
      ownership: normalizeOwnership(obj.ownership),
      payment_method:
        typeof obj.payment_method === 'string' && obj.payment_method.trim()
          ? obj.payment_method.trim().slice(0, 20)
          : '未知',
      order_no: orderNo,
      confidence: obj.confidence === 'low' ? 'low' : 'high',
    })
  }
  return results
}

async function callGemini(
  parts: Array<Record<string, unknown>>,
  env: Env,
): Promise<ExtractedTransaction[]> {
  if (!env.GEMINI_API_KEY) {
    throw new Error('后端未配置 GEMINI_API_KEY 环境变量')
  }

  const beijingNow = getBeijingNowString()
  const model = (env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim()
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY.trim())}`

  const payload = {
    systemInstruction: {
      parts: [{ text: buildSystemPrompt(beijingNow) }],
    },
    contents: [
      {
        role: 'user',
        parts,
      },
    ],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA,
    },
  }

  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '')
    if (resp.status === 429) {
      throw new Error('Gemini 免费接口触发限流（429），请稍等几秒后重试')
    }
    if (errText.includes('User location is not supported')) {
      throw new Error('当前 Cloudflare 节点地区暂不支持直连 Gemini API，请检查路由或配置 AI Gateway')
    }
    throw new Error(`Gemini API 调用失败 (${resp.status}): ${errText.slice(0, 200)}`)
  }

  const data = (await resp.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> }
    }>
  }
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text
  if (!text) {
    throw new Error('Gemini 未返回可解析的文本内容')
  }

  return parseGeminiTransactions(text, beijingNow)
}

export async function extractTransactionsFromImage(
  imageBuffer: ArrayBuffer,
  mimeType: string,
  env: Env,
): Promise<ExtractedTransaction[]> {
  const base64 = arrayBufferToBase64(imageBuffer)
  return callGemini(
    [
      {
        text: '请识别这张截图中的所有消费或转账记录，严格输出 JSON。',
      },
      {
        inlineData: {
          mimeType: mimeType || 'image/jpeg',
          data: base64,
        },
      },
    ],
    env,
  )
}

export async function extractTransactionsFromText(
  ocrText: string,
  env: Env,
): Promise<ExtractedTransaction[]> {
  return callGemini(
    [
      {
        text: `以下是手机本地 OCR 从支付/订单页面提取的文字，请从中解析出消费或转账记录，严格输出 JSON：\n\n${ocrText}`,
      },
    ],
    env,
  )
}
