import Link from "next/link";
import { Button } from "@/components/ui/core";
import WorldLogo from "@/components/shell/WorldLogo";

export const metadata = { title: "Page not found" };
export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center px-5 py-16 text-center">
      <div className="max-w-md">
        <WorldLogo shape="stacked" className="mx-auto mb-10 h-[120px]" />
        <p className="mb-1 text-sm text-muted">Error 404</p>
        <h1 className="mb-3 !text-[clamp(1.625rem,5.5vw,2.75rem)]">We can’t find that page.</h1>
        <p className="mb-8 text-muted">The link may be old or mistyped. Try one of these instead.</p>
        <div className="flex flex-col justify-center gap-3 sm:flex-row">
          <Button href="/" icon="home">
            Go home
          </Button>
          <Button href="/services" variant="outline">
            Our services
          </Button>
          <Button href="/contact" variant="outline">
            Contact us
          </Button>
        </div>
        <p className="mt-8 text-sm text-muted">
          Looking for a request?{" "}
          <Link href="/account/jobs" className="underline">
            See your jobs
          </Link>
          .
        </p>
      </div>
    </main>
  );
}
