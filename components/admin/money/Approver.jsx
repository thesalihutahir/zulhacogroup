import { Avatar } from "@/components/ui/core";

const first = (n) => String(n).split(/[\s@]/)[0];

/** "Salihu will approve it": who gives the second yes, or what to do when nobody can. */
export default function Approver({ names, note, nobody }) {
  if (!names.length)
    return (
      <p className="mt-3 rounded-card bg-warning-bg p-4 text-warning-fg">
        {nobody} Give a second person that switch under Settings, Staff and positions.
      </p>
    );
  return (
    <div className="mt-3 flex items-center gap-3 rounded-card bg-card p-4 shadow-sm">
      <Avatar name={names[0]} size={42} />
      <span>
        <span className="block text-[15px] font-semibold">{names.map(first).join(" or ")} will approve it</span>
        <span className="block text-[13px] text-muted">{note}</span>
      </span>
    </div>
  );
}
