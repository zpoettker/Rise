import { randomBytes } from 'node:crypto'
import { adminClient, bearer, cors, hashToken, jsonBody, send } from './_admin.js'

const MAX_TOKENS = 5

// POST /api/token — creates a personal token for the iPhone Shortcut. Called
// from Rise's settings while signed in ("Authorization: Bearer <the account's
// Supabase session token>"). Only a hash is stored; the token itself is in
// this reply and nowhere else, so it's shown once. Listing and revoking
// tokens happen in the app (row-level security allows that).
//
// Body: { name?: 'iPhone' }. Replies { ok, token, id, name, created_at }.
export default async function handler(req, res) {
  if (cors(req, res)) return
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return send(res, 405, { ok: false, error: 'Use POST.' })
  }

  const session = bearer(req)
  if (!session) return send(res, 401, { ok: false, error: 'Sign in first.' })

  let admin
  try {
    admin = adminClient()
  } catch (error) {
    return send(res, 500, { ok: false, error: error.message })
  }

  const { data: auth, error: authError } = await admin.auth.getUser(session)
  if (authError || !auth?.user) return send(res, 401, { ok: false, error: 'Sign in again.' })
  const userId = auth.user.id

  const { count, error: countError } = await admin
    .from('api_tokens')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
  if (countError) return send(res, 500, { ok: false, error: 'Could not check your tokens.' })
  if (count >= MAX_TOKENS) {
    return send(res, 400, { ok: false, error: `Revoke a token first (at most ${MAX_TOKENS}).` })
  }

  let name = 'iPhone'
  try {
    const body = jsonBody(req)
    if (typeof body.name === 'string' && body.name.trim()) name = body.name.trim().slice(0, 40)
  } catch {
    // no body is fine
  }

  const token = `rise_${randomBytes(24).toString('base64url')}`
  const { data, error } = await admin
    .from('api_tokens')
    .insert({ user_id: userId, name, token_hash: hashToken(token) })
    .select('id, name, created_at')
    .single()
  if (error) return send(res, 500, { ok: false, error: 'Could not create the token.' })

  return send(res, 200, { ok: true, token, ...data })
}
