"use client";
import { DAYS, WEEK, hoursRows } from "@/lib/core/hours-view.js";
import { Field, Textarea, TimePicker, Switch } from "@/components/ui/forms";
import { Part, Text } from "./parts";

const lines = (t) =>
  t
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);
const toT = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const fromT = (t) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};

/** Settings > Company details: how customers reach the company, and when it is open. */
export default function CompanyDetails({ settings: s }) {
  return (
    <div className="max-w-2xl">
      <Part
        first
        title="Contacts"
        rows={[
          ["Phone", (s.phones || []).join(", ")],
          ["WhatsApp", s.whatsapp],
          ["Email", s.email],
          ["Address", s.address],
        ]}
        start={() => ({
          phones: (s.phones || []).join("\n"),
          whatsapp: s.whatsapp || "",
          email: s.email,
          address: s.address,
        })}
        body={(f) => ({ ...f, phones: lines(f.phones) })}
      >
        {(f, set) => (
          <>
            <Field label="Phone numbers (one per line)">
              {(p) => <Textarea {...p} rows={2} value={f.phones} onChange={(e) => set("phones", e.target.value)} />}
            </Field>
            <Text f={f} set={set} k="whatsapp" label="WhatsApp" type="tel" />
            <Text f={f} set={set} k="email" label="Email" type="email" />
            <Text f={f} set={set} k="address" label="Address" />
          </>
        )}
      </Part>
      <Part
        title="Opening hours"
        rows={hoursRows(s.schedule)}
        start={() => ({ schedule: s.schedule || {}, hoursText: (s.hoursText || []).join("\n") })}
        body={(f) => ({
          schedule: Object.fromEntries(DAYS.map((_, i) => [i, f.schedule[i] || null])),
          hoursText: lines(f.hoursText),
        })}
      >
        {(f, set) => {
          const day = (i, v) => set("schedule", { ...f.schedule, [i]: v });
          return (
            <>
              <div className="divide-y divide-line/60">
                {WEEK.map((i) => {
                  const w = f.schedule[i];
                  return (
                    <div key={i} className="py-3 first:pt-0">
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-medium">{DAYS[i]}</span>
                        <Switch
                          ariaLabel={`${DAYS[i]} open`}
                          checked={!!w}
                          onChange={(on) => day(i, on ? [540, 1020] : null)}
                        />
                      </div>
                      {w && (
                        <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                          <TimePicker
                            placeholder="Opens"
                            value={toT(w[0])}
                            onChange={(t) => day(i, [fromT(t), w[1]])}
                          />
                          <TimePicker
                            placeholder="Closes"
                            value={toT(w[1])}
                            onChange={(t) => day(i, [w[0], fromT(t)])}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <Field label="Words shown on the website (one line each)">
                {(p) => (
                  <Textarea {...p} rows={2} value={f.hoursText} onChange={(e) => set("hoursText", e.target.value)} />
                )}
              </Field>
            </>
          );
        }}
      </Part>
    </div>
  );
}
