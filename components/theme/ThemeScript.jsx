// Runs before first paint so there is no flash of the wrong theme.
const code = `(function(){try{var p=localStorage.getItem('zg-theme')||'system';var d=p==='dark'||(p==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);var r=document.documentElement;r.setAttribute('data-theme',d?'dark':'light');r.setAttribute('data-theme-pref',p);}catch(e){}})();`;
export default function ThemeScript() { return <script dangerouslySetInnerHTML={{ __html: code }} />; }
