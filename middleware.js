import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const SUPER_ADMIN_EMAIL = 'verymystery18@gmail.com';

// BASIC MODE: set in admin Settings (app_settings key basic_mode). Cached for 30 seconds per server instance.
// If the setting cannot be read, the site behaves normally.
let basicCache = { at: 0, on: false };
async function isBasicMode() {
  if (Date.now() - basicCache.at < 30000) return basicCache.on;
  let on = false;
  try {
    const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
    const { data } = await sb.from('app_settings').select('value').eq('key', 'basic_mode').maybeSingle();
    on = !!data && data.value === 'true';
  } catch (e) {
    on = false;
  }
  basicCache = { at: Date.now(), on };
  return on;
}
const basicAllowed = (p) => p === '/simulator' || p.startsWith('/simulator/') || p === '/quiz' || p.startsWith('/quiz/') || p.startsWith('/signup') || p.startsWith('/auth');

export async function middleware(req) {
  const res = NextResponse.next();
  const { pathname } = req.nextUrl;

  // 1. Static files & internal assets always pass
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    pathname.startsWith('/favicon.ico') ||
    pathname === '/icon.svg' ||
    pathname === '/apple-icon.png' ||
    /\.(png|jpe?g|svg|webp|gif|ico)$/.test(pathname) ||
    pathname.startsWith('/opengraph-image') ||
    pathname.startsWith('/twitter-image') ||
    pathname === '/sitemap.xml' ||
    pathname === '/terms' ||
    pathname === '/privacy' ||
    pathname === '/robots.txt' ||
    pathname === '/manifest.webmanifest' ||
    pathname === '/sw.js'
  ) {
    return res;
  }

  // 2. Open public pages
  const isAlwaysAllowedPage =
    pathname === '/' ||
    pathname.startsWith('/pricing') ||
    pathname.startsWith('/signup') ||
    pathname.startsWith('/auth') ||
    pathname.startsWith('/school/register');

  // 3. Extract the auth token from cookies
  const allCookies = req.cookies.getAll();
  const authCookie = allCookies.find((c) =>
    c.name.includes('-auth-token') || c.name.startsWith('sb-')
  );

  let user = null;
  let accessToken = null;

  if (authCookie) {
    try {
      let rawVal = authCookie.value;
      if (rawVal.startsWith('base64-')) {
        rawVal = Buffer.from(rawVal.replace('base64-', ''), 'base64').toString('utf-8');
      }
      const parsed = JSON.parse(rawVal);
      accessToken = Array.isArray(parsed) ? parsed[0] : parsed?.access_token || parsed;

      if (accessToken && typeof accessToken === 'string') {
        const supabaseAuth = createClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL,
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
        );
        const { data } = await supabaseAuth.auth.getUser(accessToken);
        user = data?.user || null;
      }
    } catch {
      user = null;
    }
  }

  const basicOn = await isBasicMode();

  // NOT LOGGED IN
  if (!user) {
    if (basicOn && !basicAllowed(pathname)) {
      const bu = req.nextUrl.clone();
      bu.pathname = '/simulator';
      bu.search = '';
      return NextResponse.redirect(bu);
    }
    if (isAlwaysAllowedPage) return res;
    const loginUrl = req.nextUrl.clone();
    loginUrl.pathname = '/signup';
    loginUrl.searchParams.set('mode', 'login');
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  // SUPER ADMIN IMMUNITY
  if (user.email === SUPER_ADMIN_EMAIL) {
    return res;
  }

  // QUERY PROFILE WITH USER'S AUTH HEADER (Bypasses RLS blocks)
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      global: {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      },
    }
  );

  const { data: profile } = await supabase
    .from('profiles')
    .select('is_frozen, is_premium, access_expires_at, created_at, role')
    .eq('id', user.id)
    .maybeSingle();

  if (profile) {
    if (profile.role === 'admin') return res;

    // School admins and teachers supervise students. They do not play.
    if (profile.role === 'school_admin' || profile.role === 'teacher') {
      const blocked = ['/simulator', '/quiz', '/leaderboard', '/modules', '/arena'].some((p) => pathname.startsWith(p));
      if (blocked) {
        const dash = req.nextUrl.clone();
        dash.pathname = '/school';
        dash.search = '';
        return NextResponse.redirect(dash);
      }
    }

    let expiryMs;
    if (profile.access_expires_at) {
      expiryMs = new Date(profile.access_expires_at).getTime();
    } else {
      const createdAtMs = profile.created_at ? new Date(profile.created_at).getTime() : Date.now();
      expiryMs = createdAtMs + 7 * 24 * 60 * 60 * 1000;
    }

    const hasPremium = Boolean(profile.is_premium);
    const isTrialExpired = Date.now() >= expiryMs && !hasPremium;

    // HARD ENFORCEMENT: If is_frozen is TRUE in Supabase, BLOCK IMMEDIATELY
    const isFrozen = Boolean(profile.is_frozen) || isTrialExpired;

    if (isFrozen) {
      // Frozen users can still open the home page, pricing, and their profile (so they can sign out).
      const isAllowedForFrozenUser =
        pathname === '/' ||
        pathname.startsWith('/pricing') ||
        pathname.startsWith('/profile');
      if (!isAllowedForFrozenUser) {
        const pricingUrl = req.nextUrl.clone();
        pricingUrl.pathname = '/pricing';
        return NextResponse.redirect(pricingUrl);
      }
    }

    // BASIC MODE: students only get the simulator and the daily quiz.
    // Frozen accounts and school staff keep their normal rules, so nobody is sent in a loop.
    if (basicOn && !isFrozen && profile.role !== 'school_admin' && profile.role !== 'teacher' && !basicAllowed(pathname)) {
      const bu = req.nextUrl.clone();
      bu.pathname = '/simulator';
      bu.search = '';
      return NextResponse.redirect(bu);
    }
  }

  // NO PROFILE: a deleted or half-deleted account must not get in
  if (!profile) {
    const okNoProfile = pathname === '/' || pathname.startsWith('/pricing') || pathname.startsWith('/profile');
    if (!okNoProfile) {
      const url = req.nextUrl.clone();
      url.pathname = '/pricing';
      url.search = '';
      return NextResponse.redirect(url);
    }
  }

  return res;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
