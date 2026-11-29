import { createHash } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

// Shared by the server endpoints (files starting with _ aren't endpoints).
// The admin client uses Supabase's secret key, so it can write for any
// account: every endpoint first works out which account a request belongs to
// and only ever touches that account's rows. The secret key lives only in
// Vercel's environment variables (SUPABASE_SECRET_KEY), never in the app.

export function adminClient() {
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_SECRET_KEY
  if (!url || !key) throw new Error('Server is missing SUPABASE_SECRET_KEY or the Supabase URL.')
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

// Tokens are stored only as a SHA-256 hash, so a database leak doesn't leak them
export const hashToken = (token) => createHash('sha256').update(token).digest('hex')

// The token from an "Authorization: Bearer …" header, or null
export function bearer(req) {
  const match = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? '')
  return match ? match[1] : null
}

// The JSON body (Vercel usually parses it; a raw string is parsed here)
export function jsonBody(req) {
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}')
  return req.body ?? {}
}

export function send(res, status, data) {
  res.status(status).setHeader('Cache-Control', 'no-store')
  res.json(data)
}

// The browser app on these sites may call the endpoints (the dev server can't
// run them, so it uses the live site's)
const ALLOWED_ORIGINS = ['https://rise.zachpoettker.com', 'http://localhost:5173']

// CORS headers for a browser request from an allowed origin; true when the
// request was only the browser's preflight check (already answered)
export function cors(req, res) {
  const origin = req.headers.origin
  if (ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type')
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end()
    return true
  }
  return false
}
