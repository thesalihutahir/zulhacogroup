import { WORLD_FROM_URL_JS } from "@/lib/world";

// Runs before first paint: sets light/dark and, on division pages, the division's colour world for the whole page.
const code = `(function(){try{var m=/(?:^|; )zg-theme=(\\w+)/.exec(document.cookie);var p=(m&&m[1])||localStorage.getItem('zg-theme')||'system';var d=p==='dark'||(p==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);var r=document.documentElement;r.setAttribute('data-theme',d?'dark':'light');r.setAttribute('data-theme-pref',p);}catch(e){}try{var w=(${WORLD_FROM_URL_JS})(location.pathname,location.search);if(w&&location.pathname.indexOf('/admin')!==0)document.documentElement.setAttribute('data-world',w);}catch(e){}})();`;
export default function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: code }} />;
}
