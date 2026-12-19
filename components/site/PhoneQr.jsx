import { qrSvg } from "@/lib/qr";

/** A QR code for carrying a page over to a phone. Desktop only: on a phone it would point at itself. */
export default async function PhoneQr({ url, title = "Continue on your phone", note, className = "" }) {
  const svg = await qrSvg(url);
  return (
    <div className={`hidden items-center gap-4 rounded-card bg-card p-4 shadow-sm lg:flex ${className}`}>
      <div className="w-24 shrink-0 rounded-lg bg-white p-1.5" dangerouslySetInnerHTML={{ __html: svg }} />
      <div className="min-w-0 text-sm">
        <p className="font-semibold">{title}</p>
        {note && <p className="mt-1 text-muted">{note}</p>}
      </div>
    </div>
  );
}
