import { Section } from "@/components/ui";

export const metadata = { title: "Thank you", robots: { index: false } };
export default function Thanks() {
  return (<Section division="aid"><h1 className="mb-4">Thank you.</h1><p className="max-w-xl text-slate">If your payment went through, Paystack will email you a receipt. May Allah reward your generosity.</p></Section>);
}
