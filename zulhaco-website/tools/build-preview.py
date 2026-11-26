# Builds a single-file HTML preview of the home page from the real CSS + site.json (used for the Claude artifact preview).
import json, re, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
site = json.loads((root / "src/lib/site.json").read_text())
css = (root / "src/styles/globals.css").read_text()
css = re.sub(r'@font-face\s*\{[^}]*\}', '', css)
svg = (root / "public/brand/logo-group.svg").read_text()
inner = re.sub(r'^.*?<svg[^>]*>|</svg>\s*$', '', svg, flags=re.S).replace('fill-rule="evenodd"', '')
inner = re.sub(r'-?\d+\.\d+', lambda m: str(round(float(m.group(0)))), inner)
sym = f'<svg width="0" height="0" style="position:absolute"><symbol id="lg" viewBox="1200 1224 2616 2544" fill="currentColor" fill-rule="evenodd">{inner}</symbol></svg>'
def logo(h): return f'<svg style="height:{h}px;width:auto;aspect-ratio:2616/2544;color:inherit" role="img" aria-label="Zulhaco Group"><use href="#lg"/></svg>'
c = site["company"]; D = site["divisions"]; p = D[0]
cards = "".join(f'<a href="#divisions" class="card" data-division="{d["slug"]}"><h3>{d["name"]}</h3><p>{d["summary"]}</p><span class="go">View division →</span></a>' for d in D)
steps = "".join(f'<li><h3>{s["t"]}</h3><p class="muted">{s["d"]}</p></li>' for s in site["steps"])
svcs = "".join(f"<li>{s}</li>" for s in p["services"])
hours = "<br>".join(c["hours"])
dark = ':root{--bg:#00283A;--fg:#F2FEFF;--muted:#A9C9D2}@media (prefers-color-scheme:light){:root{--bg:#F2FEFF;--fg:#003B50;--muted:#4A5B63}}'
html = f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>Zulhaco Group: home preview</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Questrial&display=swap">
<style>{css}{dark}
:root{{box-sizing:border-box;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}}
.site-header{{top:env(safe-area-inset-top,0px)}}.site-header .brand{{color:var(--fg)}}.btn{{border-color:var(--fg);color:var(--fg)}}.btn-cta{{border-color:var(--cta);color:#003B50}}
.steps li::before{{background:var(--fg);color:var(--bg)}}.menu nav{{top:64px}}</style></head><body>{sym}
<header class="site-header"><div class="wrap"><a href="#" class="brand" aria-label="Zulhaco Group home">{logo(40)}</a>
<nav class="nav"><a href="#divisions">Divisions</a><a href="#about">About</a><a href="#contact">Contact</a><a href="#contact" class="btn btn-cta">Request a Quote</a></nav>
<details class="menu"><summary>Menu</summary><nav><a href="#divisions">Divisions</a><a href="#about">About</a><a href="#contact">Contact</a><a href="#contact" class="btn btn-cta">Request a Quote</a></nav></details></div></header>
<main><section class="hero"><div class="wrap"><p class="label">Zulhaco Group · Kaduna, Nigeria</p><h1>{c["tagline"]}</h1><p class="lead">Printing, multimedia, apparel and community support under one ethical standard.</p>
<div class="actions"><a href="#contact" class="btn btn-cta">Request a Quote</a><a href="#divisions" class="btn">Explore our divisions</a></div></div></section>
<section id="divisions"><div class="wrap"><p class="label">Our divisions</p><h2>Four divisions, one standard.</h2><div class="grid c4">{cards}</div></div></section>
<section data-division="prints"><div class="wrap"><p class="label">Zulhaco Prints</p><h2>{p["tagline"]}</h2><ul class="list">{svcs}</ul></div></section>
<section><div class="wrap"><p class="label">How it works</p><h2>From request to delivery.</h2><ol class="steps">{steps}</ol></div></section>
<section class="band" id="about"><div class="wrap"><p class="label">About</p><h2>Business grounded in Islamic principles.</h2><p class="muted" style="max-width:60ch">Honesty, fairness, transparent pricing and fulfilment of commitments guide how we deal with customers, staff, suppliers and partners. {c["legal"]} was incorporated on {c["incorporated"]} ({c["rc"]}).</p></div></section></main>
<footer class="site-footer" id="contact"><div class="wrap grid c2"><div><div style="margin-bottom:16px">{logo(56)}</div><p>{c["tagline"]}</p><p class="muted">{c["legal"]} · {c["rc"]} · Incorporated {c["incorporated"]} · SMEDAN-registered</p></div>
<div><p class="label" style="color:#A9C9D2">Contact</p><p>{c["address"]}</p><p>{" · ".join(c["phones"])}<br>{c["email"]}</p><p>{hours}</p></div></div><div class="wrap"><small>© 2026 {c["legal"]}. All rights reserved.</small></div></footer></body></html>'''
out = pathlib.Path("/mnt/user-data/outputs"); out.mkdir(parents=True, exist_ok=True)
(out / "zulhaco-home-preview.html").write_text(html)
print(len(html), "bytes")
