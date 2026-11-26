import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Pages that read Firestore are rendered per request (force-dynamic), so no incremental cache is configured.
export default defineCloudflareConfig();
