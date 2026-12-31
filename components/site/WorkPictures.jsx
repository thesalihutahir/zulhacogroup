"use client";
import { useState } from "react";
import Lightbox from "./Lightbox";

/** Every picture of a piece of work. A phone swipes through them; a wider screen shows the cover large and the others
 *  in pairs below it. Tap one to see it whole. */
export default function WorkPictures({ title, images }) {
  const [open, setOpen] = useState(null),
    [at, setAt] = useState(0);
  const many = images.length > 1,
    alt = (i) => (many ? `${title}, picture ${i + 1} of ${images.length}` : title);
  // With an even number, the last of the pairs would stand alone, so it takes the whole row.
  const wide = (i) => i === 0 || (images.length % 2 === 0 && i === images.length - 1);
  return (
    <div className="relative">
      <ul
        onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto rounded-[20px] bg-panel sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:rounded-none sm:bg-transparent"
      >
        {images.map((u, i) => (
          <li
            key={u}
            className={`w-full shrink-0 snap-center overflow-hidden sm:rounded-[20px] sm:bg-panel ${wide(i) ? "sm:col-span-2" : ""}`}
          >
            <button
              type="button"
              onClick={() => setOpen(i)}
              aria-label={`Open picture ${i + 1}`}
              className="block w-full cursor-zoom-in"
            >
              <img
                src={u}
                alt={alt(i)}
                loading={i ? "lazy" : undefined}
                decoding="async"
                className={`aspect-square w-full object-cover ${wide(i) ? "sm:aspect-[4/3]" : ""}`}
              />
            </button>
          </li>
        ))}
      </ul>
      {many && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-3 right-3 rounded-full bg-band/90 px-3 py-1 text-[13px] font-semibold tabular-nums text-on-band sm:hidden"
        >
          {Math.min(at + 1, images.length)} / {images.length}
        </span>
      )}
      <Lightbox
        items={images.map((src, i) => ({ src, alt: alt(i), caption: title }))}
        index={open}
        onClose={() => setOpen(null)}
        onIndex={setOpen}
      />
    </div>
  );
}
