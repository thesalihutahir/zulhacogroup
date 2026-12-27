"use client";
import { useEffect, useState } from "react";
import { Button, Spinner } from "@/components/ui/core";
import { useShell } from "./shell-context";
import { InboxList, readAll } from "./NotificationBell";
import PageHead from "./PageHead";

/** Notifications as a page (Settings, and the bell on the front desk's Home). */
export default function Inbox() {
  const { inbox } = useShell(),
    { load, data } = inbox;
  const [ready, setReady] = useState(false);
  useEffect(() => {
    load().finally(() => setReady(true));
  }, [load]);
  return (
    <div>
      <PageHead title="Notifications" />
      <div className="max-w-3xl rounded-card bg-card p-1.5 shadow-sm">
        {ready ? (
          <InboxList inbox={inbox} />
        ) : (
          <p className="grid place-items-center py-10 text-muted">
            <Spinner />
          </p>
        )}
      </div>
      {data.unread > 0 && (
        <Button size="sm" variant="ghost" className="mt-3" onClick={() => readAll(inbox)}>
          Mark all as read
        </Button>
      )}
    </div>
  );
}
