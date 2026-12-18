# Claude Code Tools Inventory

Verified 2026-12-18 in a Claude Code cloud session · Claude Code 2.1.352 · Node 22.23.5 · FFmpeg 6.1.1

**Scope.** Every tool is installed at user (global) level. No project files, dependencies or design system in this repo were changed.

**Persistence.** Cloud session containers are reset between sessions, so a cloud install disappears with the container (this already happened once). To keep the tools:

- **Cloud sessions:** add `cloud-setup-script.sh` (below) as the project's cloud environment setup script, and allow the hosts `21st.dev` and `clerk.21st.dev` in that environment's network settings for the 21st MCP.
- **Windows PC:** not installed yet. Run `install-tools-windows.ps1` (below) in PowerShell.

## Status (cloud session)

| # | Tool | Type | Status | Installed as | Verified |
|---|------|------|--------|--------------|----------|
| 1 | Astryx | npm CLI | ✅ Installed | `@astryxdesign/cli` 0.7.28; also adds an `astryx` skill | `astryx --version` |
| 2 | Hallmark | Skill | ✅ Installed | `~/.claude/skills/hallmark` | Present in skills folder |
| 3 | 21st MCP | HTTP MCP, user scope | ⚠️ Registered, not connected | `21st` → `https://21st.dev/api/mcp` (OAuth) | Blocked: host not allowed by the cloud network policy |
| 4 | Hairline | Skills | ✅ Installed | `hairline-adopt`, `hairline-create` | Present in skills folder |
| 5 | Unslop | Plugin | ✅ Installed | `unslop@heydamir` | Enabled |
| 6 | Impeccable | Skill | ⏭️ Skipped, already installed | Synced from claude.ai | Discovered |
| 7 | Council / Claudex Loop | Plugin | ✅ Installed | `claudex-loop@claudex-loop` 3.0.0 | Enabled |
| 8 | Playwright MCP | stdio MCP, user scope | ✅ Installed | `npx @playwright/mcp@latest --headless` | Handshake OK, 25 tools |
| 9 | HyperFrames | Plugin | ✅ Installed | `hyperframes@hyperframes` 0.10.48 | Enabled; Node ≥ 22.19 and FFmpeg met |
| 10 | Last30Days | Plugin | ✅ Installed | `last30days@last30days-skill` 4.10.0 | Enabled |
| 11 | UI/UX Pro Max | Plugin | ✅ Installed | `ui-ux-pro-max@ui-ux-pro-max-skill` 2.15.0 | Enabled |

**Failed installs:** none. The 21st server is registered but cannot connect until its hosts are allowed.

## Deviations from the supplied commands

- **21st:** `npx @21st-dev/cli init --client claude` writes a project-level config. Registered at user scope instead: `claude mcp add -s user --transport http 21st https://21st.dev/api/mcp`. The repo's `21st` plugin was not also installed, as it would register the same server twice.
- **Playwright:** added `-s user` (otherwise it is folder-scoped) and `--headless` for cloud use. Leave `--headless` off on a desktop.
- **Impeccable:** `npx impeccable install` was not run, to avoid a second `/impeccable`. The synced copy is skill-only; the installer's design hook would need the synced copy removed first.
- **Astryx:** CLI only. No `@astryxdesign/core`, theme or StyleX packages were added.

## Outstanding actions for you

| Tool | What's needed |
|------|---------------|
| 21st MCP | Sign in: `/mcp` → `21st` → authenticate with a 21st.dev account. Fallback: a fresh API key from 21st.dev/mcp as an `x-api-key` header (old Magic keys were reset). |
| Council | Needs a second signed-in CLI: `codex` (OpenAI) or `agy` (Gemini/Antigravity). Neither is installed. |
| Last30Days | Works without keys for Reddit, HN, GitHub. Optional keys in `~/.config/last30days/.env` (`XAI_API_KEY`, `SCRAPECREATORS_API_KEY`). Installs a Stop hook that runs after each session. |
| HyperFrames | Cloud render/share needs `npx hyperframes auth login` (HeyGen account). Local render needs FFmpeg on the PC. |
| Impeccable | Optional telemetry; opt out with `npx impeccable telemetry off` or `DO_NOT_TRACK=1`. |

## Overlap notes

Plugin skills are namespaced, so there are no name collisions, but several trigger on the same requests:

- Design generation: Hallmark, Impeccable, UI/UX Pro Max, Astryx.
- Anti-slop review: Unslop, Impeccable (`npx impeccable detect`).
- Visual assets: Hairline (line illustrations), HyperFrames (video).

Name the tool in the prompt rather than relying on auto-triggering, and pick one primary design skill before any redesign. The plugins add roughly 3,000 tokens of always-on context; disable unused ones with `claude plugin disable <name>`.

**Astryx and this site:** Astryx components depend on StyleX, which needs a compiler plugin in the Next.js build. This site uses Tailwind (`tailwind.config.js`). Adding Astryx components would be a material build change; assess separately before adding any `@astryxdesign/*` package.

## Usage

```bash
claude plugin list            # plugins
claude mcp list               # MCP servers
/skills                       # inside Claude Code

/hallmark                     # page design; /hallmark redesign <path>
/hairline-create <idea>
/unslop:unslop
/impeccable                   # npx impeccable detect app/ components/
/claudex-loop:council
/hyperframes:hyperframes      # npx hyperframes init | preview | render
/last30days <topic>
/ui-ux-pro-max:ui-ux-pro-max
astryx --help

claude plugin marketplace update && claude plugin update <plugin>@<marketplace>
npx skills update -g
npm update -g @astryxdesign/cli
```

## cloud-setup-script.sh

```bash
#!/usr/bin/env bash
set -u
npm install -g @astryxdesign/cli || echo "astryx failed"
npx -y skills add nutlope/hallmark -g --agent claude-code -y || echo "hallmark failed"
npx -y skills add lucasmarkes/hairline -g --agent claude-code -y || echo "hairline failed"
claude mcp add -s user playwright -- npx @playwright/mcp@latest --headless || true
claude mcp add -s user --transport http 21st https://21st.dev/api/mcp || true
for pair in \
  "heydamir/unslop unslop@heydamir" \
  "chaseai-yt/council claudex-loop@claudex-loop" \
  "heygen-com/hyperframes hyperframes@hyperframes" \
  "mvanhorn/last30days-skill last30days@last30days-skill" \
  "nextlevelbuilder/ui-ux-pro-max-skill ui-ux-pro-max@ui-ux-pro-max-skill"; do
  set -- $pair
  claude plugin marketplace add "$1" && claude plugin install "$2" --scope user || echo "$2 failed"
done
exit 0
```

## install-tools-windows.ps1

```powershell
node --version; npm --version; claude --version
if (Get-Command ffmpeg -ErrorAction SilentlyContinue) { "FFmpeg found" } else { "FFmpeg missing: winget install Gyan.FFmpeg" }
npm install -g @astryxdesign/cli
npx -y skills add nutlope/hallmark -g --agent claude-code -y
npx -y skills add lucasmarkes/hairline -g --agent claude-code -y
claude mcp add -s user playwright -- npx @playwright/mcp@latest
claude mcp add -s user --transport http 21st https://21st.dev/api/mcp
$plugins = @(
  @("heydamir/unslop","unslop@heydamir"),
  @("chaseai-yt/council","claudex-loop@claudex-loop"),
  @("heygen-com/hyperframes","hyperframes@hyperframes"),
  @("mvanhorn/last30days-skill","last30days@last30days-skill"),
  @("nextlevelbuilder/ui-ux-pro-max-skill","ui-ux-pro-max@ui-ux-pro-max-skill")
)
foreach ($p in $plugins) { claude plugin marketplace add $p[0]; claude plugin install $p[1] --scope user }
# Impeccable: skip if /impeccable already appears; otherwise
# npx impeccable install --providers=claude --scope=global
claude plugin list; claude mcp list
```
