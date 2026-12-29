import { loadClientJob, PICTURE } from "@/lib/client-job";
import { fmtWhen } from "@/lib/format";
import PageHead from "@/components/shell/PageHead";
import { ProofButtons } from "@/components/client/JobButtons";
import ProofPictures from "@/components/client/ProofPictures";
import { NotYours, Screen } from "@/components/client/parts";
import { Button, EmptyState } from "@/components/ui/core";
import { Hint } from "@/components/admin/jobs/parts";
import { privateMeta } from "@/lib/seo";

export const metadata = privateMeta("job", "Check your proof");

/** The proof as a picture, with Approve under it (approved 27 Dec 2026). */
export default async function ProofPage({ params }) {
  const ref = (await params).ref,
    d = await loadClientJob(ref, "/proof");
  if (!d) return <NotYours />;
  const back = `/account/jobs/${encodeURIComponent(d.r.ref)}`,
    { proof, job } = d;
  return (
    <Screen world={d.r.division}>
      <PageHead
        title={job.proof ? "Check your proof" : "Your proof"}
        sub={proof ? `Proof ${proof.n}${proof.sentAt ? `, sent ${fmtWhen(proof.sentAt)}` : ""}` : job.title}
        back={back}
      />
      {proof ? (
        <div className={job.proof ? "pb-24 sm:pb-0" : ""}>
          <ProofPictures files={proof.files.map((f) => ({ id: f.id, name: f.name, picture: PICTURE.test(f.name) }))} />
          {job.proof ? (
            <ProofButtons refCode={d.r.ref} back={back} />
          ) : (
            <Hint icon={job.step === "design" ? "clock" : "check"} className="mt-4 justify-center">
              {job.step === "design" ? "We are changing it. You will get a new proof." : "You approved this proof."}
            </Hint>
          )}
        </div>
      ) : (
        <EmptyState icon="image" title="No proof yet" action={<Button href={back}>Back to the job</Button>}>
          We send you a picture to check before we produce anything.
        </EmptyState>
      )}
    </Screen>
  );
}
