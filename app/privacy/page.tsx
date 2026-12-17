import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "Privacy · Not Rude Training" };

const OPERATOR = "Chad Newcombe";
const CONTACT = <a className="underline underline-offset-4" href="mailto:chadn103@gmail.com">chadn103@gmail.com</a>;
const EFFECTIVE = "December 17, 2026";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t border-[var(--app-line)] pt-5">
      <h2 className="text-lg font-semibold text-[var(--app-text)]">{title}</h2>
      {children}
    </section>
  );
}

const List = ({ items }: { items: ReactNode[] }) => <ul className="flex list-disc flex-col gap-2 pl-5">{items.map((item, i) => <li key={i}>{item}</li>)}</ul>;

/** Public, so App Store review and people without an account can read it. Keep it true to the code: health reads, coach context, deletion. */
export default function PrivacyPage() {
  return (
    <main className="flex flex-col gap-6 px-5 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] text-base leading-relaxed text-[var(--app-text-2)]">
      <Link href="/" className="self-start py-2 text-sm font-semibold text-[var(--app-text)] underline underline-offset-4">Not Rude Training</Link>
      <header className="flex flex-col gap-3">
        <h1 className="te-title">Privacy policy</h1>
        <p className="text-sm text-[var(--app-muted)]">Effective {EFFECTIVE}</p>
        <p>Not Rude Training is run by {OPERATOR}. This page covers the iPhone app and the website: what we collect, why, who handles it, and how to delete it.</p>
      </header>

      <Section title="The short version">
        <List items={[
          "We read your runs and recovery data to plan your training. We never write to Apple Health.",
          "We don’t sell your data, show ads, or use your health data for advertising or marketing.",
          "When you talk to your coach, your message and training details go to Anthropic, the company whose AI writes the reply.",
          "You can delete your account and everything saved with it in the app, any time.",
        ]} />
      </Section>

      <Section title="What we collect">
        <p><strong className="text-[var(--app-text)]">Apple Health, if you allow it.</strong> Workouts (type, date, length, distance and the app or device that recorded them), heart rate, steps, resting heart rate, heart rate variability, VO2 max, sleep and weight. You choose which of these to share on Apple’s permission screen. We don’t read your route or location.</p>
        <p><strong className="text-[var(--app-text)]">What you tell us.</strong> Your goal and race, check-ins about how you feel (including soreness, pain and where it is), runs you log, coach chats, and preferences your coach remembers.</p>
        <p><strong className="text-[var(--app-text)]">Your account.</strong> Your name, email and a scrambled (hashed) copy of your password. If you sign in with Apple or Google, they send us your basic profile instead of a password.</p>
        <p><strong className="text-[var(--app-text)]">Technical records.</strong> Sign-in sessions, including IP address and browser type, a daily count of coach requests, and short-lived server logs used to fix problems. We use cookies to keep you signed in. We don’t use analytics or tracking cookies.</p>
      </Section>

      <Section title="How we use it">
        <List items={[
          "Build your week, spot patterns in your running, and adjust your plan.",
          "Answer you when you talk to your coach.",
          "Keep your training the same on every device you sign in to.",
          "Send your first read, weekly catch-up and notes by email. Turn the weekly catch-up and notes off in Settings.",
          "Keep the service secure and working.",
        ]} />
        <p>Not Rude Training gives running guidance. It isn’t medical advice and doesn’t diagnose anything.</p>
      </Section>

      <Section title="Who handles it for us">
        <p>These companies process data so the app can work. We don’t allow anyone to use it for their own advertising.</p>
        <List items={[
          <><strong className="text-[var(--app-text)]">Anthropic</strong> writes coach replies and plan changes. It receives your messages, goal, plan, recent logs, coach notes and a summary of your Apple Health data, such as weekly miles, sleep, resting heart rate and weight. We don’t attach your name or email, but anything you type in a chat is sent. Its <a className="underline underline-offset-4" href="https://www.anthropic.com/legal/commercial-terms">commercial terms</a> say it may not train its models on this content. It normally deletes it within 30 days, and keeps it longer when the law or its safety rules require.</>,
          <><strong className="text-[var(--app-text)]">Supabase</strong> hosts our database, and <strong className="text-[var(--app-text)]">Vercel</strong> hosts the app.</>,
          <><strong className="text-[var(--app-text)]">Resend</strong> delivers our emails, which include your running summary.</>,
          <><strong className="text-[var(--app-text)]">Apple and Google</strong> confirm who you are if you sign in with them.</>,
        ]} />
        <p>We may also share data if the law requires it, or to protect someone’s safety. If the business is ever sold, we’ll tell you before your data moves to a new owner.</p>
      </Section>

      <Section title="How long we keep it">
        <p>Without an account, your data stays on your device until you delete the app or clear the site’s data. With an account, we keep it until you delete it. Deleting your account removes it from our live database right away. Copies in our hosting companies’ backups, if any, expire on their schedule.</p>
      </Section>

      <Section title="Your choices">
        <List items={[
          <>Stop sharing Apple Health: on your iPhone, open Health, then Sharing, then Apps. This stops new data. Runs already saved stay until you delete them.</>,
          <>Delete your account: go to <Link className="underline underline-offset-4" href="/account">Your account</Link>, then Delete account.</>,
          "Remove something your coach remembers: go to Settings.",
          <>Ask for a copy of your data, a correction, or help deleting it: email {CONTACT}. Depending on where you live, the law may give you more rights, and you can use them the same way.</>,
        ]} />
      </Section>

      <Section title="Children">
        <p>Not Rude Training isn’t for children under 13, and we don’t knowingly collect their data. If you think a child has an account, email us and we’ll delete it.</p>
      </Section>

      <Section title="Where data is processed">
        <p>We and the companies above may process your data in the United States and other countries. Data is encrypted while it travels between your device and our servers. No system is perfectly secure, and we’ll tell you about a breach when the law requires it.</p>
      </Section>

      <Section title="Changes and contact">
        <p>If we change this policy, we’ll update the date above. If the change affects how we use your health data, we’ll ask you in the app first. Questions: {CONTACT}.</p>
      </Section>
    </main>
  );
}
