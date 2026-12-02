import Link from 'next/link';
import Navbar from '@/components/Navbar';

export const metadata = { title: 'Privacy Policy | Bull Run' };

function Section({ title, children }) {
  return (
    <section className="space-y-2">
      <h2 className="text-lg sm:text-xl font-black text-white">{title}</h2>
      <div className="space-y-2 text-sm sm:text-base leading-relaxed text-slate-300">{children}</div>
    </section>
  );
}

function List({ items }) {
  return (
    <ul className="list-disc pl-5 space-y-1.5">
      {items.map((t) => <li key={t}>{t}</li>)}
    </ul>
  );
}

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-bull-bg text-slate-100 antialiased font-sans pt-28 pb-16">
      <Navbar />
      <article className="max-w-3xl mx-auto px-5 sm:px-6 space-y-8">
        <header className="space-y-2">
          <h1 className="text-3xl sm:text-4xl font-black text-white">Privacy Policy</h1>
          <p className="text-sm text-slate-400">Last updated: 2 December 2026</p>
          <p className="text-sm sm:text-base leading-relaxed text-slate-300">
            This page explains what information Bull Run collects, why we collect it and who can see it. Bull Run is run by Bull Run Academy in India. Our students are aged 13 to 18, so we keep what we collect to what the app needs.
          </p>
        </header>

        <Section title="1. What we collect">
          <List items={[
            "Account details: your name, email address and password. Your password is protected by our login provider and we cannot read it.",
            "School details: your school code and class if you join through a school. School admins also upload an appointment letter so we can check who they are.",
            "Learning and practice activity: lessons passed, quiz scores, practice trades, holdings and orders, practice cash, XP, Bazaar Bucks, badges and your chosen avatar.",
            "Usage details: the days you were active and roughly how much time you spent in the app.",
            "Payment details: for school plans, a payment reference number and, if the school uploads one, a screenshot of the payment. We do not keep card numbers or bank passwords in our own database. Payments for personal plans are handled by our payment provider.",
            "Emails we send you, such as password resets, and a record that they were sent.",
          ]} />
        </Section>

        <Section title="2. Why we use it">
          <List items={[
            "to run your account, save your progress and keep your practice portfolio the same on every device;",
            "to show leaderboards, ranks and badges;",
            "to let teachers and school admins see how their students are doing;",
            "to send password reset emails and important notices about your account or school plan;",
            "to keep Bull Run fair and safe, for example spotting cheating or abuse, and to fix problems.",
          ]} />
          <p>We do not sell your personal data.</p>
        </Section>

        <Section title="3. Who can see it">
          <List items={[
            "Other users: leaderboards show your display name, avatar, rank, XP and practice net worth. Use a first name or a nickname if you prefer.",
            "Your school: teachers and admins of your school can see your progress, your quiz and trade activity, and reports for their students.",
            "Bull Run staff: only as needed to run, support and protect the service.",
            "Companies that help us run Bull Run: Supabase (database and login), Vercel (website hosting), Resend (emails) and Google (Gemini, which writes the daily quiz questions and the Explain again feature). Only lesson and topic text is sent to the AI service. Your name, email and school are never sent to it.",
            "Authorities, if the law requires it.",
          ]} />
        </Section>

        <Section title="4. Where it is stored">
          <p>Our service providers may store information on servers outside India.</p>
        </Section>

        <Section title="5. How long we keep it">
          <p>We keep your information while your account is active. If you ask us to delete your account, we delete your personal information. Some payment records may be kept for as long as the law or accounting rules require.</p>
        </Section>

        <Section title="6. Parents and guardians">
          <p>If you are a parent or guardian, you can ask to see the information we hold about your child, ask us to correct it, or ask us to delete the account. Email us at the address below. We may ask a few questions to confirm who you are.</p>
        </Section>

        <Section title="7. Your choices">
          <List items={[
            "You can change your display name on your profile page.",
            "You can ask for a copy of your information, or for your account to be deleted, by email.",
          ]} />
        </Section>

        <Section title="8. Browser storage">
          <p>We use your browser storage, not advertising cookies, to keep you signed in and to remember things like your theme and lesson progress. We do not use advertising trackers.</p>
        </Section>

        <Section title="9. Security">
          <p>We protect your information with access controls and encrypted connections. No online service is completely risk-free. If something goes wrong that affects you, we will tell you as the law requires.</p>
        </Section>

        <Section title="10. Changes">
          <p>We may update this policy. When we do, we will change the date at the top, and for big changes we will tell you in the app.</p>
        </Section>

        <Section title="11. Contact">
          <p>Questions or requests: <a href="mailto:vikrant.chipkar@shikhaacademy.org" className="text-bull-lime font-bold hover:underline">vikrant.chipkar@shikhaacademy.org</a></p>
        </Section>

        <p className="text-sm text-slate-400 border-t border-bull-line pt-4">
          See also our <Link href="/terms" className="text-bull-lime font-bold hover:underline">Terms of Use</Link>.
        </p>
      </article>
    </main>
  );
}
