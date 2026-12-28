/** What we have on file, to read: label on the left, answer on the right. rows: [[label, value]]. */
export const Facts = ({ rows }) => (
  <dl className="divide-y divide-line/60 text-[15px]">
    {rows.map(([k, v], i) => (
      <div key={`${k}-${i}`} className="flex justify-between gap-5 py-3.5 first:pt-0 last:pb-0">
        <dt className="shrink-0 text-muted">{k}</dt>
        <dd className={`min-w-0 break-words text-right ${v ? "font-medium" : "text-muted"}`}>{v || "Not added"}</dd>
      </div>
    ))}
  </dl>
);
