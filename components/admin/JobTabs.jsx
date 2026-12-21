"use client";
import { useState } from "react";
import { Tabs } from "@/components/ui/nav";

/** The job page's tabs. tabs: [{ id, label, badge?, body }] (bodies are drawn on the server). */
export default function JobTabs({ tabs, start }) {
  const [tab, setTab] = useState(start || tabs[0]?.id);
  const cur = tabs.find((t) => t.id === tab) || tabs[0];
  return (
    <div className="space-y-4">
      <Tabs tabs={tabs.map(({ id, label, badge }) => ({ id, label, badge }))} value={cur.id} onChange={setTab} />
      <div>{cur.body}</div>
    </div>
  );
}
