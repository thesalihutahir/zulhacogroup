"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { post } from "@/lib/api-client";
import { Button, Icon } from "@/components/ui/core";
import { Field, Textarea, Checkbox } from "@/components/ui/forms";
import { useToast } from "@/components/ui/feedback";

export default function FeedbackForm({ refCode, k }) {
  const router = useRouter(),
    toast = useToast();
  const [rating, setRating] = useState(0),
    [text, setText] = useState(""),
    [showName, setShowName] = useState(false),
    [busy, setBusy] = useState(false);
  async function send() {
    if (!rating) return toast.info("Choose a star rating first.");
    setBusy(true);
    try {
      await post("/api/public/feedback", { ref: refCode, k, rating, text, showName });
      toast.success("Thank you for your feedback.");
      router.refresh();
    } catch (e) {
      toast.error(e.message);
    }
    setBusy(false);
  }
  return (
    <div className="space-y-4 rounded-card bg-card p-6 shadow-sm">
      <div>
        <h2 className="!text-xl">How did we do?</h2>
        <p className="text-sm text-muted">
          Your feedback helps us improve. It may be shown on our website after we review it.
        </p>
      </div>
      <div className="flex gap-1" role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={rating === n}
            aria-label={`${n} star${n > 1 ? "s" : ""}`}
            onClick={() => setRating(n)}
            className={`grid h-11 w-11 place-items-center rounded-full transition hover:bg-panel ${n <= rating ? "text-primary" : "text-line"}`}
          >
            <Icon name="star" size={28} className={n <= rating ? "fill-current" : ""} />
          </button>
        ))}
      </div>
      <Field label="Your comments" hint="A few words are enough">
        {(p) => <Textarea {...p} rows={4} value={text} onChange={(e) => setText(e.target.value)} />}
      </Field>
      <div className="flex flex-col items-start gap-5">
        <Checkbox checked={showName} onChange={setShowName} label="You may show my first name with my feedback" />
        <Button loading={busy} onClick={send} disabled={text.trim().length < 10}>
          Send feedback
        </Button>
      </div>
    </div>
  );
}
