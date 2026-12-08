import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/page-hero";

export const metadata: Metadata = {
  title: "Privacy — LIFE OS",
  description: "How LIFE OS stores, protects and deletes your data.",
};

const SECTIONS = [
  {
    title: "What is stored",
    body: "Only what you enter: your profile and targets, and the records you add in each module (accounts, income, spending, bills, debts, family, fitness, career, home, travel and goals). There is no sample data, no analytics and no third-party tracking script anywhere in the product.",
  },
  {
    title: "Who can read it",
    body: "Only you. Every table has row-level security enforced by the database, so a query cannot return another person's rows even if the application asked for it. Uploaded files are held in private storage with owner-only paths and are never served from a public address.",
  },
  {
    title: "Where it is stored",
    body: "In a Supabase project in the EU (London region) and on Vercel's servers in the same region. The application server holds the session; the database holds the rows. Nothing is sold, shared or used for advertising.",
  },
  {
    title: "Backups",
    body: "Every night a copy of every row in your account is written to private storage and the last fortnight is kept. Those copies are readable only by the application server, never from a browser.",
  },
  {
    title: "Export and deletion",
    body: "Export everything as JSON at any time from Settings. Deleting the account removes the account, every row in every module and every uploaded file, and it cannot be undone.",
  },
  {
    title: "Cookies",
    body: "Only the session cookie that keeps you signed in. It is marked secure, so it is not sent over an unencrypted connection, and it is cleared when you sign out.",
  },
];

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10 sm:px-6">
      <PageHero
        eyebrow="Policy"
        title="Privacy"
        subtitle="How LIFE OS stores, protects and deletes your data. Written plainly, because this is the most personal data most people will ever put in one place."
      />

      <div className="space-y-4">
        {SECTIONS.map((s) => (
          <section key={s.title} className="card p-5">
            <h2 className="text-sm font-semibold">{s.title}</h2>
            <p className="mt-2 text-sm leading-relaxed muted">{s.body}</p>
          </section>
        ))}
      </div>

      <p className="text-xs muted">
        Last reviewed December 2026.{" "}
        <Link href="/" className="underline">
          Back to the front page
        </Link>
      </p>
    </div>
  );
}
