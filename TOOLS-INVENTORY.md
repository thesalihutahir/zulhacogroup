# Claude Code Tools Inventory

Verified 2026-12-18 · Claude Code 2.1.352 · Node 22.23.5 · Python 3.13.18 · FFmpeg present

**Persistence warning:** these tools were installed in a cloud session container. They live in `~/.claude`, `~/.claude.json`, `~/.agents` and global npm, which are deleted when the container is reclaimed. For cloud sessions this is handled: the reinstall steps are saved as the Default cloud environment's setup script and run whenever a fresh container is built. To use the tools on your own machine, run the commands in "Reinstall script" there.

**Scope:** every tool was installed at user (global) level. No project files, dependencies or design system were changed. The Zulhaco website (this repo) was cloned after installation and was not modified; this file is the only addition.

## Status

| # | Tool | Type | Status | Installed as | Verified |
|---|------|------|--------|--------------|----------|
| 1 | Astryx | npm CLI + skill | ✅ Installed | `@astryxdesign/cli` 0.7.28 (global); it also adds the `astryx` skill via `~/.agents/skills` | `astryx --version`; skill discovered |
| 2 | Hallmark | Skill | ✅ Installed | `~/.claude/skills/hallmark` | Discovered |
| 3 | 21st MCP | HTTP MCP (user scope) | ⚠️ Installed, needs sign-in | `21st` → `https://21st.dev/api/mcp` (OAuth, no API key stored) | Reachable; `claude mcp list` reports "Needs authentication" |
| 4 | Hairline | Skills | ✅ Installed | `hairline-adopt`, `hairline-create` | Discovered |
| 5 | Unslop | Plugin | ✅ Installed | `unslop@heydamir` | Discovered |
| 6 | Impeccable | Skill | ⏭️ Skipped (already installed) | Synced from your claude.ai uploads as `impeccable:impeccable` | Discovered |
| 7 | Council / Claudex Loop | Plugin | ✅ Installed | `claudex-loop@claudex-loop` v3.0.0 | 6 skills discovered |
| 8 | Playwright MCP | stdio MCP (user scope) | ✅ Installed | `playwright` → `npx @playwright/mcp@latest` | Handshake OK (25 tools); headless navigation OK |
| 9 | HyperFrames | Plugin | ✅ Installed | `hyperframes@hyperframes` v0.10.48 | 9 skills discovered |
| 10 | Last30Days | Plugin | ✅ Installed | `last30days@last30days-skill` v4.10.0 | Discovered |
| 11 | UI/UX Pro Max | Plugin | ✅ Installed | `ui-ux-pro-max@ui-ux-pro-max-skill` v2.15.0 | 7 skills discovered |

**Failed installs:** none. Hosts `21st.dev` and `clerk.21st.dev` were added to the cloud environment's network allowlist (with your approval) so the 21st server can connect.

## Deviations from the supplied commands

- **21st:** `npx @21st-dev/cli init --client claude` only prints a project-level `.mcp.json` snippet, and `--write` would write into the current folder. To make it global, I registered it at user scope instead: `claude mcp add -s user --transport http 21st https://21st.dev/api/mcp`. I did not also install the repo's `21st` plugin, because that would register the same server twice.
- **Playwright:** I added `-s user`. Without it, `claude mcp add` stores the server for the current folder only.
- **Impeccable:** I did not run `npx impeccable install --scope=global`, because it would create a second `/impeccable`. The synced copy is skill-only. If you want the official installer's design hook and subagents, remove the synced upload in claude.ai first, then run the installer.
- **Astryx:** I installed only the CLI. No `@astryxdesign/core`, theme or StyleX packages were added anywhere. The CLI installed an `astryx` skill on its own.

## Outstanding actions for you

| Tool | What's needed |
|------|---------------|
| 21st MCP | Run `/mcp` → `21st` → authenticate (OAuth with a 21st.dev account). Fallback: an API key from 21st.dev/mcp as an `x-api-key` header. Old Magic keys were reset. AI generation tools appear only if your account has AI access enabled. |
| Council | It needs at least one other signed-in CLI to act as a second opinion: `codex` (OpenAI account) or `agy` (Gemini/Antigravity). Neither is installed. Check with `/claudex-loop:council`. It writes `~/.council/config.json` on first use. |
| Last30Days | It works without keys for Reddit, HN, Polymarket and GitHub. Optional keys go in `~/.config/last30days/.env`: `X_BEARER_TOKEN` / `XAI_API_KEY` (X), `SCRAPECREATORS_API_KEY` (TikTok/Instagram/LinkedIn). The first run starts a setup wizard. It installs a **Stop hook** that runs after every session. |
| HyperFrames | Prerequisites are met (Node 22.23.5 ≥ 22.19, FFmpeg installed). Cloud render/share needs `npx hyperframes auth login` (HeyGen account). The plugin does not install the `hyperframes` CLI; skills call it through `npx`. |
| Unslop | Its optional "story video" needs Playwright plus FFmpeg in the target project. Skip this for Zulhaco unless you want it. |
| Impeccable | Optional telemetry is asked about on first use. To opt out: `npx impeccable telemetry off` or `DO_NOT_TRACK=1`. |
| Playwright MCP | Uses Chrome by default. In headless or cloud environments, add `--headless` to the server args. Tested working here with `--headless`. |

## Overlap and conflict notes

No name collisions: plugin skills are namespaced (`ui-ux-pro-max:design`, `hyperframes:figma`, and so on). However, these all trigger on the same kind of request ("design/build a page"):

- **Design generation:** Hallmark, Impeccable, UI/UX Pro Max, Astryx (plus the existing `web-design-guidelines`).
- **Anti-slop review:** Unslop, Impeccable (`npx impeccable detect`).
- **Visual assets:** Hairline (isometric line figures), HyperFrames (video).

Recommendation: name the tool explicitly in prompts (e.g. `/hallmark …`, `/unslop`) instead of relying on auto-triggering, and settle on one primary design skill for Zulhaco before redesign work starts. Always-on context cost of the new plugins is about 3,000 tokens per session (UI/UX Pro Max ~1.07k, HyperFrames ~1.0k, Council ~0.67k, Unslop ~0.25k, Last30Days ~0.04k). Disable whatever you don't use with `claude plugin disable <name>`.

**Astryx compatibility (not yet fully assessed):** Astryx components depend on StyleX (`@stylexjs/stylex`), which requires a compiler plugin in the Next.js build. This site uses Next.js 15 + Tailwind 3.4 on Cloudflare via OpenNext, so adopting Astryx would add a second styling system and a build change. Assess this in the Zulhaco repo before adding any `@astryxdesign/*` package.

## Usage

```bash
# Discovery
claude plugin list            # plugins
claude mcp list               # MCP servers
/skills                       # inside Claude Code

# Skills / plugins
/hallmark                     # new page design;  /hallmark redesign <path> for existing
/hairline-create <idea>       # /hairline-adopt <svg>
/unslop:unslop
/impeccable                   # npx impeccable detect src/  (CLI scan)
/claudex-loop:council         # second opinion / loop with Codex or Gemini
/hyperframes:hyperframes      # npx hyperframes init|preview|render
/last30days <topic>
/ui-ux-pro-max:ui-ux-pro-max
astryx --help                 # CLI; `astryx init` only inside a project you choose

# Updates
claude plugin marketplace update && claude plugin update <plugin>@<marketplace>
npx skills update -g          # hallmark, hairline
npm update -g @astryxdesign/cli
```

## Reinstall script (local machine; cloud version saved as the environment setup script)

```bash
npm install -g @astryxdesign/cli
npx -y skills add nutlope/hallmark -g --agent claude-code -y
npx -y skills add lucasmarkes/hairline -g --agent claude-code -y
claude mcp add -s user --transport http 21st https://21st.dev/api/mcp
claude mcp add -s user playwright -- npx @playwright/mcp@latest
claude plugin marketplace add heydamir/unslop               && claude plugin install unslop@heydamir --scope user
claude plugin marketplace add chaseai-yt/council            && claude plugin install claudex-loop@claudex-loop --scope user
claude plugin marketplace add heygen-com/hyperframes        && claude plugin install hyperframes@hyperframes --scope user
claude plugin marketplace add mvanhorn/last30days-skill     && claude plugin install last30days@last30days-skill --scope user
claude plugin marketplace add nextlevelbuilder/ui-ux-pro-max-skill && claude plugin install ui-ux-pro-max@ui-ux-pro-max-skill --scope user
# Impeccable: already synced from claude.ai — do not reinstall unless you remove that copy.
```
