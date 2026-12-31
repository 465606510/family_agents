import type { Recorder } from '../../shared/types'

export interface Env {
  DB: D1Database
  GEMINI_API_KEY: string
  GEMINI_MODEL?: string
  HUSBAND_TOKEN: string
  WIFE_TOKEN: string
  FAMILY_PASSCODE?: string
}

export interface AuthData extends Record<string, unknown> {
  recorder: Recorder
}

export function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  })
}

export function textResponse(text: string, status = 200): Response {
  return new Response(text, {
    status,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  })
}

export function errorResponse(message: string, status = 400, extra?: Record<string, unknown>): Response {
  return jsonResponse({ ok: false, error: message, ...extra }, status)
}

export function resolveRecorderByToken(token: string, env: Env): Recorder | null {
  const trimmed = token.trim()
  if (!trimmed) return null
  if (env.HUSBAND_TOKEN && trimmed === env.HUSBAND_TOKEN.trim()) {
    return 'husband'
  }
  if (env.WIFE_TOKEN && trimmed === env.WIFE_TOKEN.trim()) {
    return 'wife'
  }
  return null
}

/** 获取当前北京时间 YYYY-MM-DD HH:mm:ss */
export function getBeijingNowString(date = new Date()): string {
  const bj = new Date(date.getTime() + 8 * 60 * 60 * 1000)
  return bj.toISOString().slice(0, 19).replace('T', ' ')
}

/** 获取当前北京年月 YYYY-MM */
export function getBeijingMonthString(date = new Date()): string {
  return getBeijingNowString(date).slice(0, 7)
}
