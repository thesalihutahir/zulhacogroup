import { Button } from "@/components/ui/core";

export const metadata = { title: "You are offline", robots: { index: false } };
export default function Offline() {
  return (
    <div className="wrap section grid min-h-[60vh] place-items-center text-center">
      <div className="max-w-md">
        <h1 className="mb-3 !text-[clamp(1.625rem,5.5vw,2.75rem)]">No connection.</h1>
        <p className="mb-8 text-muted">
          Check your internet connection and try again. Pages you have already opened may still work.
        </p>
        <Button href="/" icon="home">
          Try again
        </Button>
      </div>
    </div>
  );
}
