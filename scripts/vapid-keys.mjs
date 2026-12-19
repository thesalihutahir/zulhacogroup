// Make a VAPID key pair for push notifications. Put the two lines in the hosting settings (Vercel / Cloudflare).
import { newVapidKeys } from "../lib/core/webpush.js";
const k = await newVapidKeys();
console.log(`VAPID_PUBLIC_KEY=${k.publicKey}\nVAPID_PRIVATE_KEY=${k.privateKey}`);
