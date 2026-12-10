// Daily check-in with the team cloud (Vercel Cron, see vercel.json).
// Supabase's free plan pauses a project after 7 days with no activity, and a
// paused project stops every device from syncing. One small read a day keeps
// it awake through holidays and quiet weeks.
//
// The address and publishable key are the same ones the app ships with
// (plumb/.env): they are meant to be public and only allow what the app does.

const URL = process.env.VITE_SUPABASE_URL || 'https://mdomcoyljjkctuaglpiw.supabase.co'
const KEY = process.env.VITE_SUPABASE_KEY || 'sb_publishable_G9sQPyKRSqttcI66q21znQ_wnm0ls4e'

export async function GET() {
  const res = await fetch(`${URL}/rest/v1/surveys?select=id&limit=1`, {
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}` },
  })
  return Response.json({ ok: res.ok, status: res.status, at: new Date().toISOString() }, { status: res.ok ? 200 : 502 })
}
