import { RECORDER_LABELS } from '../../shared/types'
import { type AuthData, type Env, jsonResponse } from '../lib/env'

export const onRequestGet: PagesFunction<Env, string, AuthData> = async (context) => {
  const recorder = context.data.recorder
  return jsonResponse({
    ok: true,
    recorder,
    label: RECORDER_LABELS[recorder],
  })
}
