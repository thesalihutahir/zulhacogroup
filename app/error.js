"use client";
import { useEffect } from "react";
import { Button } from "@/components/ui/core";

export default function Error({ error, reset }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="grid min-h-screen place-items-center px-5 py-16 text-center">
      <div className="max-w-md">
        <p className="mb-1 text-sm text-muted">Something went wrong</p>
        <h1 className="mb-3 !text-[clamp(1.625rem,5.5vw,2.75rem)]">That didn’t work.</h1>
        <p className="mb-8 text-muted">
          We hit an unexpected problem. Please try again. If it keeps happening, contact us.
        </p>
        <div className="flex flex-col justify-center gap-3 sm:flex-row">
          <Button onClick={() => reset()}>Try again</Button>
          <Button href="/" variant="outline">
            Go home
          </Button>
        </div>
      </div>
    </main>
  );
}
