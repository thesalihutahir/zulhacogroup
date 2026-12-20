// My pay: shared by the website page and /api/app/me/pay. Amounts are kobo, as stored on payslips.

/** Net paid this year, net paid in total, and the number of payslips. */
export function payTotals(slips, year = new Date().getFullYear()) {
  const paid = slips.filter((s) => s.status === "paid");
  return {
    ytd: paid.filter((s) => s.month.startsWith(String(year))).reduce((a, s) => a + s.net, 0),
    total: paid.reduce((a, s) => a + s.net, 0),
    count: slips.length,
  };
}

/** The status badge on a payslip row. */
export const payslipStatus = (s) =>
  s.status === "paid"
    ? { tone: "success", text: `Paid${s.paidOn ? ` ${s.paidOn}` : ""}` }
    : { tone: "info", text: "Approved, awaiting payment" };
