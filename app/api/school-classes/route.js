import { limited } from '@/lib/rateLimit';
import { admin } from '@/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

// Public on purpose: the signup page needs the class list for a school code before the student has an account.
// It returns only class ids and names, never teacher names or emails.
export async function GET(req) {
  const ip = (req.headers.get('x-forwarded-for') || 'x').split(',')[0].trim();
  if (limited('classes:' + ip, 60, 60000)) return Response.json({ classes: [] }, { status: 429 });
  const code = (new URL(req.url).searchParams.get('code') || '').trim().toUpperCase();
  if (!/^[A-Z0-9_-]{2,40}$/.test(code)) return Response.json({ classes: [] });
  const { data, error } = await admin.from('school_classes').select('id, class_name').eq('school_code', code).order('class_name');
  if (error) return Response.json({ error: 'Could not load classes' }, { status: 500 });
  return Response.json({ classes: data || [] });
}
