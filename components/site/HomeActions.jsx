"use client";
import { useState } from "react";
import { QuickActions } from "@/components/ui/app";
import { Modal } from "@/components/ui/overlay";
import CallbackForm from "@/components/site/CallbackForm";

/** Home quick actions. "Call me back" opens the short call-back form in a sheet (no account needed). */
export default function HomeActions({
  whatsapp,
  division = "group",
  quoteHref = "/request-quote",
  trackHref = "/track",
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <QuickActions
        items={[
          { icon: "plus", label: "Request", href: quoteHref },
          { icon: "truck", label: "Track", href: trackHref },
          { icon: "phone", label: "Call me back", onClick: () => setOpen(true) },
          { icon: "whatsapp", label: "WhatsApp", href: whatsapp, external: true },
        ]}
      />
      <Modal open={open} onClose={() => setOpen(false)} title="Ask for a call back" size="sm">
        <CallbackForm division={division} className="!p-0 !shadow-none" />
      </Modal>
    </>
  );
}
