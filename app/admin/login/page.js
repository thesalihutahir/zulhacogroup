import { AdminLogin } from "@/components/AdminForms";

export const metadata = { title: "Staff sign in", robots: { index: false, follow: false } };
export default function Login() {
  return (<main className="grid min-h-screen place-items-center bg-mist p-5"><div className="w-full max-w-sm"><img src="/brand/logo-group.svg" alt="Zulhaco Group" className="mx-auto mb-6 h-14 w-auto" /><AdminLogin /></div></main>);
}
