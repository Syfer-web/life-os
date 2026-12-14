import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AskForm } from "@/components/ask-form";
import { AiAsk } from "@/components/ai-ask";
import { PageHero } from "@/components/page-hero";
import { SUGGESTED_QUESTIONS } from "@/lib/assistant";

export const dynamic = "force-dynamic";

/**
 * Assistant.
 *
 * A static route, so it wins over the generic [module] page. It answers
 * questions from the person's own rows; every reply names what it was based
 * on, and a question it cannot answer says so rather than guessing.
 */
export default async function AssistantPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: messages } = await supabase
    .from("assistant_messages")
    .select("id, role, content, context_snapshot, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(30);

  const rows = (messages ?? []) as Array<{
    id: string;
    role: string;
    content: string;
    context_snapshot: { basis?: string } | null;
    created_at: string;
  }>;

  // Pair each answer with the question above it in time.
  const exchanges: Array<{ question: string; answer: string; basis: string | null }> = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (row.role !== "assistant") continue;
    const previous = rows[i + 1];
    exchanges.push({
      question: previous?.role === "user" ? previous.content : "Question",
      answer: row.content,
      basis: row.context_snapshot?.basis ?? null,
    });
  }

  return (
    <div className="space-y-6">
      <PageHero
        eyebrow="Assistant"
        title="Ask your data"
        subtitle="Questions are answered by calculating from the rows in your account. Nothing is guessed, and every answer says what it was based on."
        stats={[
          { label: "Answers", value: String(exchanges.length), sub: "kept in this thread" },
          { label: "Questions", value: String(SUGGESTED_QUESTIONS.length), sub: "you can ask" },
        ]}
      />

      <section className="card-metric p-4 sm:p-5">
        <h2 className="mb-1 text-sm font-semibold">Ask the assistant</h2>
        <p className="text-xs muted">
          This one uses a language model. It reads a snapshot of your records and can look things
          up on the internet when a question needs it. It cannot change anything.
        </p>
        <AiAsk />
      </section>

      <section className="card-metric p-4 sm:p-5">
        <h2 className="mb-3 text-sm font-semibold">Ask a question</h2>
        <AskForm suggestions={SUGGESTED_QUESTIONS} />
      </section>

      {exchanges.length === 0 ? (
        <section className="card-insight p-5">
          <p className="text-sm muted">
            No questions yet. Pick one of the suggestions above, or type your own.
          </p>
        </section>
      ) : (
        <div className="space-y-3">
          {exchanges.map((e, i) => (
            <article key={i} className="card p-4">
              <p className="text-xs muted">{e.question}</p>
              <p className="mt-1.5 text-sm leading-relaxed">{e.answer}</p>
              {e.basis ? <p className="mt-2 text-xs muted">Based on: {e.basis}</p> : null}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
