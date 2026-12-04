import crypto from 'crypto';
import { admin } from '@/lib/supabaseAdmin';
import { limited } from '@/lib/rateLimit';

export const dynamic = 'force-dynamic';

const MAX_BYTES = 4 * 1024 * 1024; // Vercel rejects request bodies above about 4.5 MB

function kind(buf) {
  if (buf.length < 12) return null;
  if (buf.slice(0, 4).toString('latin1') === '%PDF') return { ext: 'pdf', type: 'application/pdf' };
  if (buf[0] === 0x89 && buf.slice(1, 4).toString('latin1') === 'PNG') return { ext: 'png', type: 'image/png' };
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: 'jpg', type: 'image/jpeg' };
  if (buf.slice(0, 4).toString('latin1') === 'RIFF' && buf.slice(8, 12).toString('latin1') === 'WEBP') return { ext: 'webp', type: 'image/webp' };
  return null;
}

export async function POST(req) {
  try {
    const ip = (req.headers.get('x-forwarded-for') || 'x').split(',')[0].trim();
    if (limited('proof:' + ip, 5, 10 * 60000)) return Response.json({ error: 'Too many uploads. Try again later.' }, { status: 429 });

    const form = await req.formData();
    const file = form.get('file');
    if (!file || typeof file.arrayBuffer !== 'function') return Response.json({ error: 'No file received.' }, { status: 400 });
    if (file.size > MAX_BYTES) return Response.json({ error: 'File is too large. Maximum is 4 MB.' }, { status: 400 });

    const buf = Buffer.from(await file.arrayBuffer());
    const k = kind(buf);
    if (k == null) return Response.json({ error: 'Please upload a PDF, JPG, PNG or WebP file.' }, { status: 400 });

    const name = crypto.randomUUID() + '.' + k.ext;
    const { error } = await admin.storage.from('teacher-proofs').upload(name, buf, { contentType: k.type, upsert: false });
    if (error) {
      console.error('teacher-proof upload failed', error);
      return Response.json({ error: 'Upload failed. Please try again.' }, { status: 500 });
    }
    const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
    return Response.json({ url: base + '/storage/v1/object/public/teacher-proofs/' + name });
  } catch (e) {
    console.error('teacher-proof error', e);
    return Response.json({ error: 'Upload failed. Please try again.' }, { status: 500 });
  }
}
