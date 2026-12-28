import { getCustomer } from "@/lib/session";
import { collectCustomerData } from "@/lib/privacy";
import { bad } from "@/lib/api";

// A signed-in customer downloads everything we hold about them.
export async function GET() {
  const s = await getCustomer();
  if (!s || s.staff === true || !s.email) return bad("Not signed in", 401);
  const data = await collectCustomerData(s.email, { forCustomer: true });
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="my-zulhaco-data.json"',
      "Cache-Control": "no-store",
    },
  });
}
