import { checkPayload, planIngest, windowOf } from '../src/lib/ingest.js'
import { adminClient, bearer, hashToken, jsonBody, send } from './_admin.js'

// POST /api/ingest — new workouts and weigh-ins from the iPhone (the Apple
// Shortcut reading Health). Authorized with the account's personal token from
// Rise's settings: "Authorization: Bearer rise_…". Body and rules in
// src/lib/ingest.js. Anything already in the account is skipped, so sending
// the same data twice is harmless.
//
// Replies { ok, added: { workouts, weights }, skipped: { … }, rejected }.
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return send(res, 405, { ok: false, error: 'Use POST.' })
  }

  const token = bearer(req)
  if (!token) return send(res, 401, { ok: false, error: 'Missing token.' })

  let admin
  try {
    admin = adminClient()
  } catch (error) {
    return send(res, 500, { ok: false, error: error.message })
  }

  const { data: tokenRow, error: tokenError } = await admin
    .from('api_tokens')
    .select('id, user_id')
    .eq('token_hash', hashToken(token))
    .maybeSingle()
  if (tokenError) return send(res, 500, { ok: false, error: 'Could not check the token.' })
  if (!tokenRow) return send(res, 401, { ok: false, error: 'Unknown or revoked token.' })
  const userId = tokenRow.user_id

  let checked
  try {
    checked = checkPayload(jsonBody(req))
  } catch (error) {
    return send(res, 400, { ok: false, error: error.message })
  }

  // what's already there around these times, to skip repeats
  const window = windowOf(checked)
  let existing = { workouts: [], weights: [] }
  if (window) {
    const [workouts, weights] = await Promise.all([
      admin
        .from('workouts')
        .select('started_at')
        .eq('user_id', userId)
        .gte('started_at', window.from)
        .lte('started_at', window.to),
      admin
        .from('weights')
        .select('at')
        .eq('user_id', userId)
        .gte('at', window.from)
        .lte('at', window.to),
    ])
    if (workouts.error || weights.error) {
      return send(res, 500, { ok: false, error: 'Could not read existing data.' })
    }
    existing = { workouts: workouts.data, weights: weights.data }
  }

  const plan = planIngest(checked, existing)
  const writes = []
  if (plan.workouts.length) {
    writes.push(
      admin.from('workouts').upsert(
        plan.workouts.map((w) => ({ ...w, user_id: userId })),
        { onConflict: 'user_id,id', ignoreDuplicates: true },
      ),
    )
  }
  if (plan.weights.length) {
    writes.push(
      admin.from('weights').upsert(
        plan.weights.map((w) => ({ ...w, user_id: userId })),
        { onConflict: 'user_id,id', ignoreDuplicates: true },
      ),
    )
  }
  writes.push(
    admin
      .from('api_tokens')
      .update({ last_used_at: new Date().toISOString() })
      .eq('id', tokenRow.id),
  )
  const results = await Promise.all(writes)
  if (results.some((r) => r.error)) {
    return send(res, 500, { ok: false, error: 'Could not save everything. Try again.' })
  }

  return send(res, 200, {
    ok: true,
    added: { workouts: plan.workouts.length, weights: plan.weights.length },
    skipped: {
      workouts: checked.workouts.length - plan.workouts.length,
      weights: checked.weights.length - plan.weights.length,
    },
    rejected: checked.rejected,
  })
}
