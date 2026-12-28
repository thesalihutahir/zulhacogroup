import { db, snap } from "@/lib/firebase-admin";
import { loadClientJob } from "@/lib/client-job";
import { fmtWhen } from "@/lib/format";
import PageHead from "@/components/shell/PageHead";
import { WriteToUs } from "@/components/client/JobButtons";
import { NotYours, Screen } from "@/components/client/parts";
import { EmptyState } from "@/components/ui/core";

export const metadata = { title: "Messages", robots: { index: false, follow: false } };

/** The conversation about one job. */
export default async function Messages({ params }) {
  const d = await loadClientJob((await params).ref, "/messages");
  if (!d) return <NotYours />;
  const all = (await db().collection("requests").doc(d.r.id).collection("messages").get()).docs
    .map(snap)
    .filter((m) => m.visibility === "customer")
    .sort((a, b) => a.at - b.at);
  return (
    <Screen world={d.r.division}>
      <PageHead title="Message us" sub={d.job.title} back={`/account/jobs/${encodeURIComponent(d.r.ref)}`} />
      {all.length ? (
        <ul className="space-y-2.5" aria-label="Messages">
          {all.map((m) => {
            const mine = m.from === "customer";
            return (
              <li key={m.id} className={`flex ${mine ? "justify-end" : ""}`}>
                <div
                  className={`max-w-[85%] rounded-[20px] px-4 py-2.5 ${mine ? "bg-primary text-on-primary" : "bg-card shadow-sm"}`}
                >
                  <p className="whitespace-pre-wrap break-words leading-snug">{m.body}</p>
                  <p className={`mt-1 text-xs ${mine ? "text-on-primary/90" : "text-muted"}`}>
                    {mine ? "You" : m.authorName || "Zulhaco"}, {fmtWhen(m.at)}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState icon="mail" title="Ask us anything about this job">
          We usually reply the same day.
        </EmptyState>
      )}
      <WriteToUs refCode={d.r.ref} />
    </Screen>
  );
}
