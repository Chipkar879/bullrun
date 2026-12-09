'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { avatarById } from '@/lib/gamification';
import OnboardingTour from '@/components/OnboardingTour';
import BrandMark from '@/components/BrandMark';
import { useBasicMode } from '@/lib/basicMode';

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [initials, setInitials] = useState('');
  const [avatar, setAvatar] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [schoolRole, setSchoolRole] = useState(null);
  const [classTabs, setClassTabs] = useState([]);
  const basic = useBasicMode();

  useEffect(() => {
    const getSessionAndProfile = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user) {
          setUser(session.user);
          
          const { data: profile } = await supabase
            .from('profiles')
            .select('name, role, verification_status, avatar')
            .eq('id', session.user.id)
            .maybeSingle();

          const role = profile?.role || null;
          const isStaff = role === 'school_admin' || role === 'teacher';
          setSchoolRole(isStaff ? role : null);
          setAvatar(isStaff ? null : (profile?.avatar || 'calf'));
          if (role === 'teacher') {
            const { data: cls } = await supabase
              .from('school_classes')
              .select('id, class_name')
              .eq('assigned_teacher_id', session.user.id);
            setClassTabs(
              (cls || [])
                .filter((c) => !/^unassigned/i.test(c.class_name))
                .sort((a, b) => String(a.class_name).localeCompare(String(b.class_name), undefined, { numeric: true }))
            );
          } else {
            setClassTabs([]);
          }

          if (profile?.name) {
            const nameParts = profile.name.trim().split(/\s+/);
            const userInitials = nameParts.length > 1 
              ? (nameParts[0][0] + nameParts[nameParts.length - 1][0]).toUpperCase()
              : nameParts[0].substring(0, 2).toUpperCase();
            setInitials(userInitials);
          } else {
            setInitials(session.user.email.substring(0, 2).toUpperCase());
          }
        }
      } catch (err) {
        console.error("Navbar sync error:", err);
      } finally {
        setLoading(false);
      }
    };

    getSessionAndProfile();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setUser(session.user);
        getSessionAndProfile();
      } else {
        setUser(null);
        setInitials('');
        setAvatar(null);
        setSchoolRole(null);
        setClassTabs([]);
      }
    });

    // The profile page announces avatar changes so the header switches instantly
    const onAvatar = (e) => { if (e.detail) setAvatar(e.detail); };
    window.addEventListener('bullrun-avatar', onAvatar);

    return () => {
      subscription.unsubscribe();
      window.removeEventListener('bullrun-avatar', onAvatar);
    };
  }, []);

  const closeMenu = () => setIsMobileMenuOpen(false);
  const signOutBasic = async () => {
    try { await supabase.auth.signOut(); } catch (e) { /* ignore */ }
    window.location.href = '/signup?mode=login';
  };
  useEffect(() => { setIsMobileMenuOpen(false); }, [pathname]);

  // Teachers and school admins are staff, not paying students: keep them out of the student pages.
  const STUDENT_ONLY = ['/modules', '/simulator', '/arena', '/quiz', '/leaderboard', '/pricing'];
  useEffect(() => {
    if (!schoolRole) return;
    if (STUDENT_ONLY.some((p) => pathname === p || pathname.startsWith(p + '/'))) router.replace('/school');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schoolRole, pathname, router]);

  const schoolLinks =
    schoolRole === 'school_admin'
      ? [{ href: '/', label: 'Home' }, { href: '/school', label: 'School' }]
      : [{ href: '/', label: 'Home' }, ...classTabs.map((c) => ({ href: '/school/class/' + c.id, label: classTabs.length === 1 ? 'Class' : (/^\d+$/.test(String(c.class_name).trim()) ? 'Grade ' + String(c.class_name).trim() : c.class_name) }))];
  const isActiveLink = (href) =>
    href === '/'
      ? pathname === '/'
      : href === '/school'
        ? pathname === href || pathname.startsWith('/school/')
        : pathname === href || pathname.startsWith(href + '/');

  const av = avatar ? avatarById(avatar) : null;

  return (
    <>
      <header className="fixed top-0 left-0 right-0 h-16 w-full z-50 bg-bull-surface border-b border-bull-line px-4 sm:px-6 shadow-2xl">
        <div className="max-w-7xl mx-auto h-full flex items-center justify-between">
          
          {/* Brand Logo */}
          <Link href={basic && !schoolRole ? '/simulator' : '/'} aria-label="Bull Run home" className="flex items-center gap-2.5 group select-none outline-none" onClick={closeMenu}>
            <BrandMark className="h-8 w-8 shrink-0 rounded-lg ring-1 ring-bull-line transition-transform duration-300 group-hover:-rotate-6 group-focus-visible:-rotate-6" />
            <span className="hidden min-[420px]:flex items-center gap-1.5">
              <span className="text-xl font-black tracking-tight text-white transition-colors">Bull</span>
              <span className="text-xl font-black tracking-tight text-bull-lime transition-colors">Run</span>
            </span>
          </Link>

          {/* Navigation Items */}
          {basic && !schoolRole ? (
            <nav style={loading ? { visibility: 'hidden' } : undefined} className="hidden md:flex items-center gap-8 text-sm font-bold text-slate-400">
              {[['/simulator', 'Simulator'], ['/quiz', 'Daily Quiz']].map(([href, label]) => (
                <Link key={href} href={href} className={'pb-0.5 transition-all ' + (pathname === href ? 'text-bull-lime border-b-2 border-bull-lime' : 'hover:text-white')}>{label}</Link>
              ))}
            </nav>
          ) : schoolRole ? (
            <nav className="hidden md:flex items-center gap-8 text-sm font-bold text-slate-400">
              {schoolLinks.map((l) => (
                <Link key={l.href} href={l.href} className={`pb-0.5 transition-all ${isActiveLink(l.href) ? 'text-bull-lime border-b-2 border-bull-lime' : 'hover:text-white'}`}>{l.label}</Link>
              ))}
            </nav>
          ) : (
          <nav style={loading ? { visibility: 'hidden' } : undefined} className="hidden md:flex items-center gap-8 text-xs font-bold text-slate-400">
            <Link href="/" className={`pb-0.5 transition-all ${pathname === '/' ? 'text-bull-lime border-b-2 border-bull-lime' : 'hover:text-white'}`}>Home</Link>
            <Link href="/modules" className={`pb-0.5 transition-all ${pathname === '/modules' ? 'text-bull-lime border-b-2 border-bull-lime' : 'hover:text-white'}`}>Modules</Link>
            <Link href="/simulator" className={`pb-0.5 transition-all ${pathname === '/simulator' ? 'text-bull-lime border-b-2 border-bull-lime' : 'hover:text-white'}`}>Simulator</Link>
            <Link href="/arena" className={`pb-0.5 transition-all ${pathname === '/arena' ? 'text-bull-lime border-b-2 border-bull-lime' : 'hover:text-white'}`}>Arena</Link>
            
            {/* Daily Quiz Link + NEW Tag */}
            <Link href="/quiz" className={`pb-0.5 transition-all flex items-center gap-1 ${pathname === '/quiz' ? 'text-bull-lime border-b-2 border-bull-lime' : 'hover:text-white'}`}>
              Daily Quiz
              <span className="text-xs bg-bull-coral text-bull-ink font-black px-1 rounded font-mono">NEW</span>
            </Link>

            {/* Leaderboard Link + NEW Tag */}
            <Link href="/leaderboard" className={`pb-0.5 transition-all flex items-center gap-1 ${pathname === '/leaderboard' ? 'text-bull-lime border-b-2 border-bull-lime' : 'hover:text-white'}`}>
              Leaderboard
              <span className="text-xs bg-bull-coral text-bull-ink font-black px-1 rounded font-mono">NEW</span>
            </Link>

            <Link href="/pricing" className={`pb-0.5 transition-all ${pathname === '/pricing' ? 'text-bull-lime border-b-2 border-bull-lime' : 'hover:text-white'}`}>Pricing</Link>
          </nav>
          )}

          {/* Right Side Actions */}
          <div className="flex items-center gap-3">
            {loading ? (
              <div className="h-8 w-8 bg-bull-raised border border-bull-line rounded-xl animate-pulse" />
            ) : !user ? (
              <Link 
                href="/signup?mode=login" 
                className="text-xs font-black text-bull-lime border border-bull-lime/50 hover:bg-bull-lime/20 px-3.5 py-1.5 rounded-xl transition-all shadow-sm"
                onClick={closeMenu}
              >
                Sign In
              </Link>
            ) : basic && !schoolRole ? (
              <button type="button" onClick={signOutBasic} className="text-xs font-black text-slate-300 border border-bull-line hover:border-bull-lime/50 px-3.5 py-1.5 rounded-xl transition-all cursor-pointer">
                Sign out
              </button>
            ) : av ? (
              <Link
                href="/profile"
                aria-label="Your profile"
                className="h-9 w-9 rounded-xl grid place-items-center text-xl shadow-sm ring-1 ring-white/20 transition-all duration-200 hover:scale-105 active:scale-95 select-none outline-none"
                style={{ background: 'linear-gradient(135deg, ' + av.from + ', ' + av.to + ')' }}
                onClick={closeMenu}
              >
                <span aria-hidden="true">{av.emoji}</span>
              </Link>
            ) : (
              <Link
                href="/profile"
                aria-label="Your profile"
                className="h-8 w-8 rounded-xl bg-gradient-to-tr from-bull-lime to-bull-teal p-[1px] shadow-sm transition-all duration-200 hover:scale-105 active:scale-95 flex items-center justify-center select-none outline-none"
                onClick={closeMenu}
              >
                <div className="h-full w-full bg-bull-raised border border-bull-line rounded-[11px] flex items-center justify-center">
                  <span className="text-xs font-black tracking-wider text-bull-lime select-none">
                    {initials}
                  </span>
                </div>
              </Link>
            )}

            {/* Mobile Menu Toggle */}
            <button 
              className="flex flex-col items-center justify-center gap-1.5 md:hidden h-11 w-11 text-slate-300 focus:outline-none z-50"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              aria-label="Toggle Navigation"
            >
              <span className={`h-0.5 w-5 bg-white rounded-full transition-all duration-300 ${isMobileMenuOpen ? 'rotate-45 translate-y-2 bg-bull-lime' : ''}`} />
              <span className={`h-0.5 w-5 bg-white rounded-full transition-all duration-300 ${isMobileMenuOpen ? 'opacity-0' : ''}`} />
              <span className={`h-0.5 w-5 bg-white rounded-full transition-all duration-300 ${isMobileMenuOpen ? '-rotate-45 -translate-y-2 bg-bull-lime' : ''}`} />
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        <div className={`absolute top-full left-0 right-0 w-full bg-bull-surface border-b border-bull-line shadow-2xl p-4 flex flex-col gap-1.5 text-sm font-bold text-slate-300 md:hidden max-h-[calc(100dvh-4rem)] overflow-y-auto [&>a]:min-h-11 [&>a]:flex [&>a]:items-center transition-all duration-300 origin-top ${isMobileMenuOpen ? 'scale-y-100 opacity-100 visible' : 'scale-y-0 opacity-0 invisible'}`}>
          {basic && !schoolRole ? (
            <>
              {[['/simulator', 'Simulator'], ['/quiz', 'Daily Quiz']].map(([href, label]) => (
                <Link key={href} href={href} onClick={closeMenu} className={'p-2.5 rounded-xl transition-colors ' + (pathname === href ? 'bg-bull-raised text-bull-lime border border-bull-line' : 'hover:bg-bull-raised')}>{label}</Link>
              ))}
            </>
          ) : schoolRole ? (
            <>
              {schoolLinks.map((l) => (
                <Link key={l.href} href={l.href} onClick={closeMenu} className={`p-2.5 rounded-xl transition-colors ${isActiveLink(l.href) ? 'bg-bull-raised text-bull-lime border border-bull-line' : 'hover:bg-bull-raised'}`}>{l.label}</Link>
              ))}
            </>
          ) : (
          <>
          <Link href="/" onClick={closeMenu} className={`p-2.5 rounded-xl transition-colors ${pathname === '/' ? 'bg-bull-raised text-bull-lime border border-bull-line' : 'hover:bg-bull-raised'}`}>Home</Link>
          <Link href="/modules" onClick={closeMenu} className={`p-2.5 rounded-xl transition-colors ${pathname === '/modules' ? 'bg-bull-raised text-bull-lime border border-bull-line' : 'hover:bg-bull-raised'}`}>Modules</Link>
          <Link href="/simulator" onClick={closeMenu} className={`p-2.5 rounded-xl transition-colors ${pathname === '/simulator' ? 'bg-bull-raised text-bull-lime border border-bull-line' : 'hover:bg-bull-raised'}`}>Simulator</Link>
          <Link href="/arena" onClick={closeMenu} className={`p-2.5 rounded-xl transition-colors ${pathname === '/arena' ? 'bg-bull-raised text-bull-lime border border-bull-line' : 'hover:bg-bull-raised'}`}>Arena</Link>
          <Link href="/quiz" onClick={closeMenu} className={`p-2.5 rounded-xl transition-colors ${pathname === '/quiz' ? 'bg-bull-raised text-bull-lime border border-bull-line' : 'hover:bg-bull-raised'}`}>Daily Quiz <span className="text-xs bg-bull-coral text-bull-ink font-black px-1 rounded ml-1 font-mono">NEW</span></Link>
          <Link href="/leaderboard" onClick={closeMenu} className={`p-2.5 rounded-xl transition-colors ${pathname === '/leaderboard' ? 'bg-bull-raised text-bull-lime border border-bull-line' : 'hover:bg-bull-raised'}`}>Leaderboard <span className="text-xs bg-bull-coral text-bull-ink font-black px-1 rounded ml-1 font-mono">NEW</span></Link>
          <Link href="/pricing" onClick={closeMenu} className={`p-2.5 rounded-xl transition-colors ${pathname === '/pricing' ? 'bg-bull-raised text-bull-lime border border-bull-line' : 'hover:bg-bull-raised'}`}>Pricing</Link>
        </>)}
        </div>
      </header>

      {/* Automatically mounted onboarding tour (runs only for authenticated users) */}
      {!basic && <OnboardingTour />}
    </>
  );
}