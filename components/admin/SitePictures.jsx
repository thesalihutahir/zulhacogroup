"use client";
import { useRef, useState } from "react";
import { post } from "@/lib/api-client";
import { Button, Spinner } from "@/components/ui/core";
import { useToast } from "@/components/ui/feedback";
import { PICTURE_TYPES, sendPicture } from "./PicturePicker";
import { useAct } from "./useAct";

/** Every home page picture as a tile, in the order they show on the page. The first of each page is the large one. */
export default function SitePictures({ pages }) {
  const toast = useToast(),
    { run } = useAct();
  const input = useRef(null),
    pick = useRef("");
  const [sending, setSending] = useState("");
  const save = (id, url) => run(() => post("/api/admin/site-pictures", { id, url }), "The website shows it now.");
  async function replace(file) {
    const id = pick.current;
    setSending(id);
    const url = await sendPicture(file, "site", toast);
    if (url) await save(id, url);
    setSending("");
  }
  return (
    <div className="space-y-8">
      {pages.map((p) => (
        <section key={p.page}>
          <h2 className="mb-3 !text-[17px] !font-semibold">{p.title}</h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {p.pictures.map((x, i) => (
              <li key={x.id} className="flex flex-col gap-2 rounded-card bg-card p-2.5 shadow-sm">
                <button
                  type="button"
                  disabled={!!sending}
                  aria-label={`Replace picture ${i + 1}: ${x.alt}`}
                  onClick={() => {
                    pick.current = x.id;
                    input.current.click();
                  }}
                  className="press relative block aspect-[4/3] w-full overflow-hidden rounded-2xl bg-panel"
                >
                  <img src={x.src} alt="" loading="lazy" className="h-full w-full object-cover" />
                  {sending === x.id && (
                    <span className="absolute inset-0 grid place-items-center bg-page/70 text-fg">
                      <Spinner size={24} />
                    </span>
                  )}
                </button>
                <p className="px-1 text-[13px] text-muted">{i ? `Picture ${i + 1}` : "Picture 1, the large one"}</p>
                {x.own && (
                  <Button size="sm" variant="ghost" disabled={!!sending} onClick={() => save(x.id, null)}>
                    Put the first one back
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <input
        ref={input}
        type="file"
        className="sr-only"
        tabIndex={-1}
        aria-label="New picture"
        accept={PICTURE_TYPES}
        onChange={(e) => {
          if (e.target.files[0]) replace(e.target.files[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}
