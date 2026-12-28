import LiveUpdates from "@/components/live/LiveUpdates";

/** The signed-in customer area: every page here updates by itself while it is open. */
export default function AccountLayout({ children }) {
  return (
    <>
      <LiveUpdates side="customer" />
      {children}
    </>
  );
}
