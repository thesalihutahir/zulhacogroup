"use client";
import { useState } from "react";
import { FullPage } from "@/components/ui/overlay";
import { Item, Items } from "@/components/ui/rows";

/** The pictures of one proof. Tap to see one full screen, tap again for its real size. A PDF opens as a file. */
export default function ProofPictures({ files }) {
  const [big, setBig] = useState(null),
    [real, setReal] = useState(false);
  const pics = files.filter((f) => f.picture),
    papers = files.filter((f) => !f.picture);
  const src = (f) => `/api/files/${f.id}?view=1`;
  return (
    <div>
      {pics.map((f) => (
        <button
          key={f.id}
          type="button"
          onClick={() => {
            setReal(false);
            setBig(f);
          }}
          className="mx-auto mb-3 block max-w-[88%] cursor-zoom-in overflow-hidden rounded-[18px] shadow-md sm:max-w-[460px]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- private file, served only to its owner */}
          <img src={src(f)} alt={`Proof: ${f.name}`} className="block max-h-[70dvh] w-full bg-card object-contain" />
        </button>
      ))}
      {papers.length > 0 && (
        <Items label="Proof files" className="mb-3">
          {papers.map((f) => (
            <Item key={f.id} file={`/api/files/${f.id}`} icon="file" title={f.name} sub="Open it to check your proof" />
          ))}
        </Items>
      )}
      <p className="mx-auto max-w-[36ch] text-center text-sm text-muted">
        {pics.length ? "Tap to zoom. " : ""}Check names, phone numbers and spelling.
      </p>
      <FullPage open={!!big} onClose={() => setBig(null)} label="Proof">
        {big && (
          <button
            type="button"
            onClick={() => setReal(!real)}
            aria-label={real ? "Fit to the screen" : "Show the real size"}
            className={`mt-3 block w-full overflow-auto rounded-[18px] ${real ? "cursor-zoom-out" : "cursor-zoom-in"}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src(big)} alt={`Proof: ${big.name}`} className={real ? "max-w-none" : "w-full"} />
          </button>
        )}
      </FullPage>
    </div>
  );
}
