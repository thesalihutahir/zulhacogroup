import { Block } from "@/components/site/parts";
import { groupMeta } from "@/lib/seo";

export const metadata = groupMeta("/cookies", {
  title: "Cookie Notice | Zulhaco Group",
  description: "The cookies the Zulhaco Group website uses and what each one is for.",
});
export default function Page() {
  return (
    <Block>
      <article className="max-w-2xl space-y-8 text-[16px] leading-relaxed">
        <header>
          <h1 className="mb-4 !text-[clamp(2.25rem,6vw,3.5rem)] !font-bold !leading-[1.03] !tracking-[-0.04em]">
            Cookie Notice
          </h1>
          <p className="rounded-row bg-warning-bg p-3 text-sm text-warning-fg">
            Draft text. To be reviewed by legal counsel before launch.
          </p>
        </header>
        <section>
          <h2 className="mb-2 !text-[19px] !font-bold !tracking-[-0.02em]">Essential cookies only</h2>
          <p className="text-muted">
            This website uses cookies that are necessary for it to work, for example to keep you signed in to your
            account or to remember your light or dark theme choice.
          </p>
        </section>
        <section>
          <h2 className="mb-2 !text-[19px] !font-bold !tracking-[-0.02em]">What we do not do</h2>
          <p className="text-muted">We do not use advertising or tracking cookies.</p>
        </section>
        <section>
          <h2 className="mb-2 !text-[19px] !font-bold !tracking-[-0.02em]">Changes</h2>
          <p className="text-muted">
            If we add analytics in future, we will update this notice and ask where required.
          </p>
        </section>
      </article>
    </Block>
  );
}
