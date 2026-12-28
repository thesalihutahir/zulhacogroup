"use client";
import { useRef, useState } from "react";
import { useRouter } from "@/lib/navigation";
import { Avatar, Button } from "@/components/ui/core";
import { useToast } from "@/components/ui/feedback";

const SIZE = 256;

/** Crop the chosen photo to a centred square and shrink it to 256 x 256 (WebP, or JPEG where WebP is unavailable). */
async function shrink(file) {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) throw new Error("That file is not a picture this device can read.");
  const side = Math.min(bmp.width, bmp.height),
    c = document.createElement("canvas");
  c.width = c.height = SIZE;
  c.getContext("2d").drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  const blob = (t, q) => new Promise((r) => c.toBlob(r, t, q));
  const out = (await blob("image/webp", 0.85)) || (await blob("image/jpeg", 0.85));
  if (!out || (out.type !== "image/webp" && out.type !== "image/jpeg")) return blob("image/jpeg", 0.85);
  return out;
}

/** Shows your picture with Change and Remove. `uploaded` is true when the current picture is your own upload. */
export default function AvatarPicker({ name, src, uploaded = false, size = 72 }) {
  const input = useRef(null),
    router = useRouter(),
    toast = useToast();
  const [busy, setBusy] = useState(false),
    [cur, setCur] = useState(src),
    [own, setOwn] = useState(uploaded);

  async function pick(e) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setBusy(true);
    try {
      const body = await shrink(f);
      const r = await fetch("/api/me/avatar", { method: "POST", body, headers: { "Content-Type": body.type } });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Upload failed. Try again.");
      setCur(j.photo);
      setOwn(true);
      toast.success("Profile picture updated.");
      router.refresh();
    } catch (x) {
      toast.error(x.message);
    }
    setBusy(false);
  }
  async function remove() {
    setBusy(true);
    const r = await fetch("/api/me/avatar", { method: "DELETE" });
    setBusy(false);
    if (!r.ok) return toast.error("Could not remove it. Try again.");
    setCur(null);
    setOwn(false);
    toast.success("Picture removed.");
    router.refresh();
  }
  return (
    <div className="flex items-center gap-4">
      <Avatar name={name} src={cur} size={size} />
      <div className="flex flex-wrap gap-2">
        <input ref={input} type="file" accept="image/*" className="hidden" onChange={pick} />
        <Button size="sm" variant="soft" icon="image" loading={busy} onClick={() => input.current?.click()}>
          {cur ? "Change photo" : "Add photo"}
        </Button>
        {own && (
          <Button size="sm" variant="ghost" disabled={busy} onClick={remove}>
            Remove
          </Button>
        )}
      </div>
    </div>
  );
}
