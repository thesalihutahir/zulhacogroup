import { loadChat } from "@/lib/chat";
import { loadClientJob } from "@/lib/client-job";
import Chat from "@/components/chat/Chat";
import PageHead from "@/components/shell/PageHead";
import { NotYours, Screen } from "@/components/client/parts";
import { privateMeta } from "@/lib/seo";

export const metadata = privateMeta("job", "Messages");

/** The conversation about one job. */
export default async function Messages({ params }) {
  const d = await loadClientJob((await params).ref, "/messages");
  if (!d) return <NotYours />;
  return (
    <Screen world={d.r.division}>
      <PageHead title="Message us" sub={d.job.title} back={`/account/jobs/${encodeURIComponent(d.r.ref)}`} />
      <div className="rounded-card bg-card p-3 shadow-sm">
        <Chat job={{ ref: d.r.ref }} initial={await loadChat(d.r.id, "customer")} height="h-[calc(100dvh-230px)]" />
      </div>
    </Screen>
  );
}
