// Module loader for tests: lets the app's server code run in plain Node (no Next.js build needed).
import fs from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
const root = fileURLToPath(new URL("../../", import.meta.url));
const exts = ["", ".js", ".jsx", "/index.js"];
const find = (p) => {
  for (const e of exts) {
    const f = p + e;
    if (fs.existsSync(f) && fs.statSync(f).isFile()) return pathToFileURL(f).href;
  }
  return null;
};
export async function resolve(spec, ctx, next) {
  if (spec === "server-only") return { url: "data:text/javascript,export default 1", shortCircuit: true };
  if (spec === "react") return { url: "data:text/javascript,export const cache = (fn) => fn;", shortCircuit: true }; // per-request memo is not needed in tests
  if (spec === "next/headers")
    return {
      url: "data:text/javascript,export const headers = async () => new Headers(globalThis.__testHeaders || {}); export const cookies = async () => ({ get: (n) => { const v = globalThis.__cookies ? globalThis.__cookies[n] : globalThis.__cookie; return v ? { name: n, value: v } : undefined; }, set(n, v) { if (globalThis.__cookies) globalThis.__cookies[n] = v; }, delete(c) { const n = c.name || c; if (globalThis.__cookies) delete globalThis.__cookies[n]; } });",
      shortCircuit: true,
    };
  if (spec === "next/server")
    return {
      url: "data:text/javascript,export class NextResponse { static json(d, i) { return new Response(JSON.stringify(d), { status: (i && i.status) || 200, headers: { 'content-type': 'application/json' } }); } } export const after = (f) => f();",
      shortCircuit: true,
    };
  if (spec === "next/cache")
    return {
      url: "data:text/javascript,export const revalidatePath = () => {}; export const revalidateTag = () => {}; export const unstable_cache = (f) => f;",
      shortCircuit: true,
    };
  if (spec === "next/navigation")
    return {
      url: "data:text/javascript,export const redirect = (u) => { throw new Error('REDIRECT:' + u); }; export const notFound = () => { throw new Error('NOTFOUND'); };",
      shortCircuit: true,
    };
  if (spec.startsWith("@/")) {
    const u = find(root + spec.slice(2));
    if (u) return { url: u, shortCircuit: true };
  }
  if (
    (spec.startsWith("./") || spec.startsWith("../")) &&
    ctx.parentURL?.startsWith("file:") &&
    !/\.(m?js|json|cjs)$/.test(spec)
  ) {
    const u = find(fileURLToPath(new URL(spec, ctx.parentURL)));
    if (u) return { url: u, shortCircuit: true };
  }
  return next(spec, ctx);
}
export async function load(url, ctx, next) {
  if (url.endsWith(".json") && url.startsWith("file:"))
    return {
      format: "module",
      source: `export default ${fs.readFileSync(fileURLToPath(url), "utf8")}`,
      shortCircuit: true,
    };
  return next(url, ctx);
}
