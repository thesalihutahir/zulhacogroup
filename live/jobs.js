// The website's regular jobs. Cloudflare starts them at the times in wrangler.jsonc ("triggers"), which are in UTC;
// Lagos is one hour ahead. Each job is an address on the website that only answers to CRON_SECRET.
export const JOBS = {
  "*/5 * * * *": ["sla", "scan", "mail"], // late replies, unreported payments, files to scan, emails to send later or bring back
  "0 6 * * *": ["reminders"], // 07:00 Lagos: deadlines, expiring papers, tidying
  "15 22 * * *": ["books"], // 23:15 Lagos: the month's books, on its last day
};

/** Run the jobs due at `cron`. One failing does not stop the next; any failure is thrown at the end so Cloudflare shows it. */
export async function runJobs(cron, secret, call) {
  const failed = [];
  for (const job of JOBS[cron] || []) {
    try {
      const r = await call(
        new Request(`https://zulhacogroup.com/api/cron/${job}`, { headers: { Authorization: `Bearer ${secret}` } })
      );
      const said = await r.text();
      console.log(`job ${job}: ${r.status} ${said.slice(0, 300)}`);
      if (!r.ok) failed.push(`${job} (${r.status})`);
    } catch (e) {
      failed.push(`${job} (${e.message})`);
    }
  }
  if (!JOBS[cron]) failed.push(`nothing is planned for "${cron}"`);
  if (failed.length) throw new Error(`Regular jobs failed: ${failed.join(", ")}`);
}
