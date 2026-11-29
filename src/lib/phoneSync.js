import { supabase } from './supabase'

// The iPhone (Health) connection: personal tokens the Shortcut uses to send
// workouts and weigh-ins to /api/ingest. Creating a token happens on the
// server (only its hash is stored); listing and revoking are plain queries
// (row-level security limits them to your own tokens).

// The live site's address. The dev server can't run the endpoints, so in
// development the app talks to the live site (which allows that origin).
export const SITE = import.meta.env.DEV ? 'https://rise.zachpoettker.com' : window.location.origin
export const INGEST_URL = `${SITE}/api/ingest`

export async function listTokens() {
  const { data, error } = await supabase
    .from('api_tokens')
    .select('id, name, created_at, last_used_at')
    .order('created_at')
  if (error) throw new Error('Could not load your connected devices.')
  return data
}

// Creates a token and returns { token, id, name, created_at }; the token is
// only ever available here
export async function createToken(name = 'iPhone') {
  const { data } = await supabase.auth.getSession()
  const session = data.session?.access_token
  if (!session) throw new Error('Sign in again.')
  let reply
  try {
    const response = await fetch(`${SITE}/api/token`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${session}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    })
    reply = await response.json()
  } catch {
    throw new Error("Couldn't reach Rise's server. Check your connection and try again.")
  }
  if (!reply.ok) throw new Error(reply.error || 'Could not create the token.')
  return reply
}

export async function revokeToken(id) {
  const { error } = await supabase.from('api_tokens').delete().eq('id', id)
  if (error) throw new Error('Could not revoke that device.')
}
