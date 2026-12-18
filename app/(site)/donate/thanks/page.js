import { Block } from "@/components/site/parts";
import { Button, Icon } from "@/components/ui/core";

export const metadata = { title: "Thank you", robots: { index: false } };
export default function Thanks() {
  return (
    <div data-world="aid">
      <Block>
        <div className="mx-auto max-w-md animate-fade-up text-center">
          <span className="mx-auto mb-5 grid h-20 w-20 place-items-center rounded-full bg-tint text-link">
            <Icon name="heart" size={36} />
          </span>
          <h1 className="mb-3 !text-[clamp(2rem,6vw,3rem)]">Thank you.</h1>
          <p className="mb-8 text-muted">
            If your payment went through, Paystack will email you a receipt. May Allah reward your generosity.
          </p>
          <Button href="/" variant="outline">
            Back to home
          </Button>
        </div>
      </Block>
    </div>
  );
}
