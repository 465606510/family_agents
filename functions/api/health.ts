import { type Env, getBeijingNowString, jsonResponse } from '../lib/env'

export const onRequestGet: PagesFunction<Env> = async () => {
  return jsonResponse({
    ok: true,
    service: 'family-ledger',
    time: getBeijingNowString(),
  })
}
