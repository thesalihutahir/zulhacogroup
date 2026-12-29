"use client";
import { useState } from "react";
import { Button } from "@/components/ui/core";
import { DatePicker, Field, TimePicker } from "@/components/ui/forms";
import { Modal, Popover } from "@/components/ui/overlay";
import { laterTimes } from "./parts";

/** A button that asks when: tomorrow, Monday, or a chosen day and time. `onPick(ms)`. */
export default function LaterMenu({ trigger, title, confirm, onPick, align = "start" }) {
  const [own, setOwn] = useState(false),
    [date, setDate] = useState(""),
    [time, setTime] = useState("08:00");
  const at = date && time ? new Date(`${date}T${time}`).getTime() : 0,
    today = new Date().toLocaleDateString("en-CA");
  return (
    <>
      <Popover trigger={trigger} align={align} sheetOnPhone sheetTitle={title} className="w-[270px] p-1.5">
        {({ close }) => (
          <div className="grid gap-0.5">
            {laterTimes().map((t) => (
              <button
                key={t.label}
                type="button"
                className="flex min-h-[44px] items-center justify-between gap-4 rounded-[13px] px-3.5 text-left text-[15px] hover:bg-tint"
                onClick={() => {
                  close();
                  onPick(t.at);
                }}
              >
                <span className="font-medium">{t.label}</span>
                <span className="text-muted">{t.say}</span>
              </button>
            ))}
            <button
              type="button"
              className="flex min-h-[44px] items-center rounded-[13px] px-3.5 text-left text-[15px] font-medium hover:bg-tint"
              onClick={() => {
                close();
                setOwn(true);
              }}
            >
              Choose a time
            </button>
          </div>
        )}
      </Popover>
      <Modal
        open={own}
        onClose={() => setOwn(false)}
        title={title}
        size="sm"
        footer={
          <Button
            size="sm"
            disabled={!(at > Date.now())}
            onClick={() => {
              setOwn(false);
              onPick(at);
            }}
          >
            {confirm}
          </Button>
        }
      >
        <div className="grid gap-4">
          <Field label="Day">{(a) => <DatePicker {...a} value={date} onChange={setDate} min={today} />}</Field>
          <Field label="Time">{(a) => <TimePicker {...a} value={time} onChange={setTime} />}</Field>
        </div>
      </Modal>
    </>
  );
}
