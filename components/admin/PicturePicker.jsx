"use client";
import { useRef, useState } from "react";
import { uploadTo } from "@/lib/firebase-client";
import { shrinkPicture } from "@/lib/shrink-picture";
import { Icon, Spinner } from "@/components/ui/core";
import { useToast } from "@/components/ui/feedback";

export const PICTURE_TYPES = "image/png,image/jpeg,image/webp,image/avif";

/** Sends one picture to the website's public folder, made small first. Returns its address, or null after telling them. */
export async function sendPicture(file, folder, toast) {
  if (!PICTURE_TYPES.split(",").includes(file.type) || file.size > 25 * 1024 * 1024) {
    toast.error(`${file.name}: use a PNG, JPG or WebP picture.`);
    return null;
  }
  try {
    return (await uploadTo(`public/${folder}`, await shrinkPicture(file))).url;
  } catch {
    toast.error("The picture did not upload. Check your network and try again.");
    return null;
  }
}

/** Pictures in a row of squares, with one square to add more. The first is the main one; tap another to make it first.
 *  cover: a word to put on the first one, such as "Cover". */
export default function PicturePicker({ label, hint, folder, max = 4, cover, value, onChange, onBusy = () => {} }) {
  const toast = useToast(),
    input = useRef(null),
    latest = useRef(value);
  latest.current = value;
  const [sending, setSending] = useState(0);

  async function add(files) {
    const list = [...files].slice(0, max - value.length);
    if (!list.length) return;
    setSending(list.length);
    onBusy(true);
    for (const file of list) {
      const url = await sendPicture(file, folder, toast);
      if (url) onChange((latest.current = [...latest.current, url].slice(0, max)));
      setSending((n) => n - 1);
    }
    onBusy(false);
  }
  return (
    <div>
      <p className="field-label !mb-0">{label}</p>
      {hint && <p className="text-[13px] text-muted">{hint}</p>}
      <ul className="mt-3 grid grid-cols-4 gap-2.5 sm:gap-3">
        {value.map((u, i) => (
          <li key={u} className="relative aspect-square">
            <button
              type="button"
              disabled={i === 0}
              aria-label={i ? `Make picture ${i + 1} the first` : "First picture"}
              onClick={() => onChange([u, ...value.filter((x) => x !== u)])}
              className="press block h-full w-full overflow-hidden rounded-2xl bg-panel ring-1 ring-line"
            >
              <img src={u} alt="" className="h-full w-full object-cover" />
            </button>
            {cover && i === 0 && (
              <span className="pointer-events-none absolute bottom-1.5 left-1.5 rounded-full bg-band px-2 py-0.5 text-[12px] font-semibold text-on-band">
                {cover}
              </span>
            )}
            <button
              type="button"
              aria-label={`Remove picture ${i + 1}`}
              onClick={() => onChange(value.filter((x) => x !== u))}
              className="absolute -right-2.5 -top-2.5 grid h-11 w-11 place-items-center"
            >
              <span className="grid h-7 w-7 place-items-center rounded-full bg-fg text-page">
                <Icon name="close" size={14} />
              </span>
            </button>
          </li>
        ))}
        {Array.from({ length: sending }, (_, i) => (
          <li key={`s${i}`} className="grid aspect-square place-items-center rounded-2xl bg-panel" role="status">
            <Spinner size={20} />
            <span className="sr-only">Sending the picture</span>
          </li>
        ))}
        {value.length + sending < max && (
          <li className="aspect-square">
            <button
              type="button"
              onClick={() => input.current.click()}
              className="press grid h-full w-full place-content-center justify-items-center gap-1 rounded-2xl border border-dashed border-line text-[13px] font-medium hover:bg-panel/60"
            >
              <Icon name="image" size={22} className="text-link" />
              Add
            </button>
          </li>
        )}
      </ul>
      <input
        ref={input}
        type="file"
        className="sr-only"
        tabIndex={-1}
        aria-label={label}
        accept={PICTURE_TYPES}
        multiple={max > 1}
        onChange={(e) => {
          add(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}
