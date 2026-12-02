import Link from 'next/link';
import Navbar from '@/components/Navbar';

export const metadata = { title: 'Terms of Use | Bull Run' };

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

export default function TermsPage() {
  return (
    <main className="min-h-screen bg-bull-bg text-slate-100 antialiased font-sans pt-28 pb-16">
      <Navbar />
      <article className="max-w-3xl mx-auto px-5 sm:px-6 space-y-8">
        <header className="space-y-2">
          <h1 className="text-3xl sm:text-4xl font-black text-white">Terms of Use</h1>
          <p className="text-sm text-slate-400">Last updated: 2 December 2026</p>
          <p className="text-sm sm:text-base leading-relaxed text-slate-300">
            These terms explain the rules for using Bull Run, the learning and practice trading platform run by Bull Run Academy in India. By creating an account you agree to them. We have tried to keep them short and clear.
          </p>
        </header>

        <Section title="1. What Bull Run is">
          <List items={[
            "Bull Run is for learning about money and investing. Everything in the simulator uses practice money, fictional companies and simulated prices. Nothing here is real trading, and nothing here is investment advice.",
            "Practice cash, XP, Bazaar Bucks (BB), badges and ranks have no real-world value and cannot be exchanged for real money.",
          ]} />
        </Section>

        <Section title="2. Who can use it">
          <List items={[
            "Bull Run is made for students aged 13 to 18. If you are under 13, please do not create an account.",
            "If you are under 18, your parent or guardian must know about your use of Bull Run and agree to it. Ticking the box when you sign up tells us that this is the case.",
            "School accounts are created through a school that has registered with us. Teachers and school admins can also have accounts.",
          ]} />
        </Section>

        <Section title="3. Your account">
          <List items={[
            "Give true information and keep your password private. You are responsible for what happens on your account.",
            "One person, one account. Please do not share logins.",
            "Choose a sensible display name. Names that are rude, hateful or that pretend to be someone else may be changed.",
          ]} />
        </Section>

        <Section title="4. Playing fair">
          <p>Please do not:</p>
          <List items={[
            "use AI tools or other people to answer quizzes for you, or share quiz questions and answers;",
            "exploit bugs, make lots of tiny trades, or use several accounts to farm XP, cash or leaderboard places;",
            "try to break, overload or get into parts of Bull Run that are not meant for you;",
            "harass or insult other users.",
          ]} />
          <p>If we find unfair play, we may remove XP, cash or badges gained that way, reset a leaderboard place, or suspend the account.</p>
        </Section>

        <Section title="5. Plans and payments">
          <List items={[
            "Bull Run has a free trial and paid plans. Prices and what each plan includes are shown on the Pricing page.",
            "School plans are paid for by the school. Student access linked to a school plan depends on that plan being active, and ends if the plan ends.",
            "Prices may change for future payments. If you have a problem with a payment, write to us at the address below.",
          ]} />
        </Section>

        <Section title="6. Our content">
          <p>The lessons, quizzes, artwork, mascot and design of Bull Run belong to Bull Run Academy. You can use them for your own learning. Please do not copy, sell or republish them.</p>
        </Section>

        <Section title="7. Not financial advice">
          <p>Lessons and the simulator are for education only. Real investing carries real risk, including losing money. Talk to a qualified adviser, together with your parent or guardian, before using real money.</p>
        </Section>

        <Section title="8. Changes and availability">
          <List items={[
            "We may change, pause or remove features. We try to keep Bull Run running but cannot promise it will always be available or free of errors.",
            "We may update these terms. When we do, we will change the date at the top, and for big changes we will tell you in the app.",
          ]} />
        </Section>

        <Section title="9. Ending your account">
          <p>You can ask us to delete your account at any time by email. We may suspend or close accounts that break these terms.</p>
        </Section>

        <Section title="10. Responsibility">
          <p>Bull Run is provided as it is. As far as the law allows, we are not responsible for losses that come from using it, including decisions made with real money. Nothing in these terms takes away any right you have under Indian law that cannot be taken away.</p>
        </Section>

        <Section title="11. Governing law">
          <p>These terms are governed by the laws of India.</p>
        </Section>

        <Section title="12. Contact">
          <p>Questions or requests: <a href="mailto:vikrant.chipkar@shikhaacademy.org" className="text-bull-lime font-bold hover:underline">vikrant.chipkar@shikhaacademy.org</a></p>
        </Section>

        <p className="text-sm text-slate-400 border-t border-bull-line pt-4">
          See also our <Link href="/privacy" className="text-bull-lime font-bold hover:underline">Privacy Policy</Link>.
        </p>
      </article>
    </main>
  );
}
