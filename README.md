<div align="center">

<img src="assets/app-icon.png" alt="Baryon icon" width="84" />

# Baryon

**The local-first AI command center for macOS, iOS, CLI, and Web — uniting coding agents, study notebooks, native DevOps/cloud/GPU studios, and an ambient desktop assistant.**

[![Platform](https://img.shields.io/badge/Platform-macOS%20Apple%20Silicon%20%7C%20iOS%20%7C%20Web%20%7C%20CLI-0B0C0F?style=flat-square&labelColor=14151A&color=3E5AEC)](https://baryon.web.app)
[![Runtime](https://img.shields.io/badge/Runtime-Electron%2045%20%C2%B7%20Vite%208%20%C2%B7%20Rust%20%C2%B7%20Swift-0B0C0F?style=flat-square&labelColor=14151A&color=4BC3F7)](#architecture--benchmarks)
[![MCP](https://img.shields.io/badge/MCP-2025--06--18%20%C2%B7%20One--Click%20Installer-0B0C0F?style=flat-square&labelColor=14151A&color=34D399)](#first-party-app-mcps--one-click-setup)
[![Security](https://img.shields.io/badge/Security-Hardened%20Runtime%20%C2%B7%20Sandboxed%20Agents-0B0C0F?style=flat-square&labelColor=14151A&color=A5B4FC)](#security--harness-engineering)

[Live Web Studio](https://baryon.web.app/chat) · [macOS Portal](https://baryon.web.app) · [Features](#why-baryon) · [Comparison](#how-baryon-compares) · [Benchmarks](#verified-benchmarks--engineering-limits) · [Quick Start](#quick-start)

<br />

<img src="docs/media/baryon-hero.jpg" alt="Baryon AI workspace" width="840" />

</div>

---

## Why Baryon?

Most AI desktop apps force a trade-off: simple chat wrappers lack real OS/repo control, IDE agents lock you into a single vendor, and cloud research notebooks upload your private files before answering. **Baryon** combines all three layers into a pitch-black **Stratus Obsidian** (`#050507`) native command center:

- **Multi-Provider Agent Orchestration**: Run **Claude**, **Gemini (Antigravity)**, **ChatGPT (Codex)**, **DeepSeek**, and custom OpenAI-compatible endpoints side-by-side with per-session provider isolation, seamless cross-provider handoffs, parallel **`/fanout`** arena comparisons, live **`/swarm`** Linear-style circuit graphs, and iterative multi-provider **`/round-<rounds>-<score>-<multi>`** critic loops.
- **Zero-Context-Switch Native Studios (`#pane-rail`)**: Switch straight from a work session to full-page native consoles for:
  - **Neutrino** — self-hosted Git forge, code browser, working copy, stacked PRs, CI/Artifacts, Frozen Debug VMs, and encrypted Vault.
  - **Graviton** — native macOS Linux microVMs (`gravitond.sock`), Compose stacks, Container X-Ray, images, L2 networking, and multi-host bridging.
  - **Stratus** — Google Cloud Platform overview, Cloud Run, Compute & GKE, BigQuery, Cloud SQL, Storage, Logs, IAM, and cost telemetry.
  - **Nexus** — distributed GPU & Apple Silicon cluster view with interactive flip telemetry cards, Mission, Sweeps, Compare, Experiments, Models, Inference, and Console.
  - **Analytics (Stages 1–8)** — local Python AutoML, AI Analyst, entity resolution + active learning, Forge GPU jobs, 3D PCA/UMAP embeddings, and drift comparison.
  - **Boards, Goals & Study Notebooks** — Miro-compatible infinite canvas, Goals workspace, FSRS-6 flashcards, past-paper exams, audio overviews, and sandboxed coding/circuit/logic practice.
- **One-Click App MCP Installer & Updater**: Built-in Plugins gallery discovers local binaries, installs standalone bundled MCP servers (`graviton`, `neutrino`, `quark`), or fetches & upgrades tools directly via **Homebrew taps** and **GitHub Releases**, verifying `initialize` + `tools/list` health in one click.
- **Portable Session Memory (`/import`)**: Pull existing conversations directly from **Claude Code**, **Antigravity**, and **ChatGPT Codex** into Baryon's searchable sidebar and resume them as live work sessions.
- **Everywhere Continuity (macOS · iOS · CLI · Web)**: Floating desktop mode with on-device Apple Speech & wake-word detection, companion iOS app over Tailscale DPoP with Face ID approvals and Live Activities, **`baryon` CLI REPL** + headless mode, and **`baryon.web.app`** PWA.

---

## How Baryon Compares

| Capability | **Baryon** | **Claude Desktop** | **Cursor / IDE Agents** | **NotebookLM** | **ChatGPT Desktop** |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Multi-provider orchestration** (Claude + Gemini + Codex + Local) | **Yes** (`/fanout`, `/round`, per-session) | Claude only | Mostly IDE-scoped | Gemini only | OpenAI only |
| **Sandboxed work sessions + Git turn checkpoints & rollback** | **Yes** (APFS CoW + per-turn checkpoints) | Limited local tools | Partial (editor diffs) | No | Partial worktree |
| **Built-in Git / MicroVM / GCP / GPU cluster studios** | **Yes** (Neutrino, Graviton, Stratus, Nexus) | No | IDE extensions only | No | No |
| **Local-first Study Notebooks** (FSRS-6, quizzes, coding/circuit sandboxes) | **Yes** (on-device index, no full upload) | No | No | Cloud upload | Basic study mode |
| **One-click MCP installer, updater & stdio tool prober** | **Yes** (Bundled, Brew Tap, GitHub Releases) | Manual JSON config | Partial | No | Limited GUI |
| **Cross-device Mac + iOS Face ID approvals + Web PWA + CLI** | **Yes** (Tailscale + DPoP + REPL) | Web + Mobile sync | Desktop IDE focus | Web / Mobile | Desktop + Mobile |
| **Out-of-band secrets (`secret-ref` + Touch ID 1Password)** | **Yes** (never in chat transcripts) | No | Env files | N/A | No |

---

## Verified Benchmarks & Engineering Limits

Every metric below comes directly from [PERFORMANCE_AUDIT.md](PERFORMANCE_AUDIT.md), [docs/fairy-status-and-plan.md](docs/fairy-status-and-plan.md), and observed production build & verification runs in this repository (measured on Apple Silicon macOS):

| Subsystem | Observed Measurement / Budget | Source |
| :--- | :--- | :--- |
| **Production Renderer Bundle (`Vite 8.3.8`)** | **456 modules** transformed & chunked in **~0.53s** | Live `vite build` output |
| **Native Darwin Resource Monitor (`fairy-resource-monitor`)** | **364 KB** zero-dependency Rust `libproc` binary; 2-stage BFS tree walk + **3,600-sample** 1h ring buffer | [docs/fairy-status-and-plan.md](docs/fairy-status-and-plan.md) |
| **Local Text Search Cache Optimization (Pass 4)** | **90% fewer content bytes read** across 10 repeated synthetic file searches via metadata-validated cache | [PERFORMANCE_AUDIT.md](PERFORMANCE_AUDIT.md) |
| **Local Vault & PDF Book Grounding Deadlines** | **180 ms** Markdown notes lookup budget; **160 ms** PDF book lookup budget; zero full-library cloud uploads | [README.md](#study-notebooks--research) |
| **Local Book Index Capacity** | Supports PDFs up to **256 MB / 5,000 pages**, **32 MiB** extracted text per book, **60,000 passages/library** | [README.md](#study-notebooks--research) |
| **High-Frequency Wire Pacing & Hydration** | **256 KB** `WIRE_HYDRATION_BYTES` threshold, **50 ms** live event coalescer, **O(1)** `WeakMap` patch hints | [docs/fairy-status-and-plan.md](docs/fairy-status-and-plan.md) |
| **Idle Overlay & Wallpaper Footprint** | **~5.75 MB** nominal 2-family pose cache (`0.32 MB` blend canvas); hardware-decoded loop; **0** background anim CPU when default-off/hidden | [PERFORMANCE_AUDIT.md](PERFORMANCE_AUDIT.md) & Idle spec |
| **Hardened Bundle Self-Check & Security Suite** | **14/14** post-signing integrity checks (hardened runtime, locked Electron fuses, sealed `app.asar`) + automated OPSEC & SHA-pinned CI checks | [test/repo-security.test.mts](test/repo-security.test.mts) & `npm run install:baryon` |

---

## First-Party App MCPs & One-Click Setup

Open **Plugins** in the sidebar to install, update, connect, and run live stdio health probes (`initialize` + `tools/list`) against any first-party app MCP (`~/.config/baryon/mcp-sources.json` stores your preferred Homebrew tap or GitHub Releases `owner/repo`):

| Plugin | Default Target | Supported Install Sources | Highlights |
| :--- | :--- | :--- | :--- |
| **Graviton** | `~/.local/bin/graviton-mcp` | Bundled · Homebrew Tap · GitHub Releases | Container lifecycle, logs, exec, images, Compose stacks, multi-host status |
| **Neutrino** | `~/.local/bin/neutrino-mcp` | Bundled · Homebrew Tap · GitHub Releases | Repos, PR stacks, CI runs, Vault secrets/vars, mirrors & inbox |
| **Stratus** | `~/.local/bin/stratus --mcp` | Local Binary · Homebrew Tap · GitHub Releases | GCP projects, Cloud Run, GKE, BigQuery, Cloud SQL, Storage, IAM |
| **Nexus** | `~/.local/bin/nexus-mcp` | Local Binary · Homebrew Tap · GitHub Releases | Fleet GPUs & Apple Silicon telemetry, cluster jobs, inference & artifacts |
| **Proton** | `/Applications/Proton.app/Contents/Resources/proton-mcp` | App Bundle · Homebrew Cask · GitHub Releases | Local BM25 search & citations over project notes, papers, PDFs, workspace |
| **Quark** | `~/.local/bin/quark-mcp` | Bundled + `poppler` · Homebrew Tap · GitHub Releases | 9-tool PDF library search, page extraction, shelves, LaTeX projects, open/print |

Baryon also includes a **Google Account Hub** (`desktop/google-account.mjs`) for one-click Gmail / Calendar / Drive+Docs+Sheets+Slides OAuth setup and **Google-SSO Quick-Connect** (`desktop/plugin-quick-connect.mjs`) for Linear, Notion, Slack, Figma, Firebase, Cloudflare, Supabase, Vercel, and Sentry.

---

## Quick Start

### Prerequisites
- **macOS (Apple Silicon recommended)** with **Node.js 22+**, **Xcode Command Line Tools** (Swift native helpers), and **Rust/Cargo** (`fairy-engines` & `fairy-resource-monitor`).
- Optional: `poppler` (`brew install poppler`) for Quark PDF extraction, `homebrew` for tap installs, and Python 3 for local AutoML Analytics.

### Run From Source

```bash
git clone https://github.com/your-org/Baryon-Pro.git
cd Baryon-Pro
npm install
npm start
```

### Build, Verify & Package

```bash
# Typecheck renderer, desktop, scripts & web
npm run typecheck && npm run typecheck:desktop

# Run the automated test suite & OPSEC checks
npm test

# Package signed hardened macOS app + install locally with CLI symlinks
npm run install:baryon

# Build signed Apple Silicon DMG + SHA-256 checksum
npm run package:dmg

# Deploy updated bundle to a secondary Mac host
node build-ts/scripts/fairy-to-mini.mjs update --app ~/Applications/Baryon.app
```

### Essential Slash Commands & Shortcuts

| Command / Key | Action |
| :--- | :--- |
| `/import` | Import local sessions from **Claude Code**, **Antigravity**, or **ChatGPT Codex** |
| `/fanout <prompt>` | Race up to 3 models simultaneously and merge the strongest answer |
| `/round-<n>-<score>-<multi>` | Multi-provider iterative critic rounds scored until convergence |
| `/swarm` | Parallel multi-agent execution visualized as an interactive Circuit Graph |
| `/side` · `⌥Enter` · `⌥⇧S` | Ephemeral side chat · Steer mid-turn · Stash/pop composer draft |
| `/data` · `/journal` · `/compute` · `/trace` | Inspect SQLite/CSV data, Lab journal, Nexus compute, and token/step Trace |
| `/setup` · `/guide` · `⌘K` | Launch interactive onboarding, feature spotlight, or command palette |
| `⌘⇧R` · `⌘⇧H` · `⌘⇧T` · `⌘⇧M` | Show/hide Baryon · Toggle quiz hints · Toggle auto-target · Hands-free voice |

---

## Architecture & Feature Deep Dives

<details>
<summary><strong>1. Multi-Agent Work Sessions & Safety Harness</strong></summary>

- **T3-Style Work Folder Picker (`src/work-folder-picker.ts`, `desktop/work-folders.mts`)**: Keyboard-navigable project switcher scanning nested Git repos across `~/Github`, `~/Projects`, `~/Code`, and `~/Developer`, Git URLs, Worktrees, and remote **SSH Host** browsing.
- **Sandboxed Execution**: Folder-scoped writes, default-off network access, zero ambient `.env`/home snooping, isolated **Worktree** branches with APFS CoW caching (`desktop/worktree-cache.mjs`), and per-turn **Git Checkpoints** with inline `+` diff comments and one-click rollback.
- **Out-of-Band Secrets**: `request_secret` (`secret-ref:...`) and Touch ID 1Password injection (`op --cache=false inject`) never leak raw credentials into model context or saved transcripts.
- **Floating Session Overview (`src/session-overview.ts`)**: Automatically summarizes active subagents, `/round` critic scores, background tasks, pages, files modified, git state, and connected plugins whenever the right side pane collapses.

</details>

<details>
<summary><strong>2. Study Notebooks, Research Workbench & Assessments</strong></summary>

- **Local Knowledge Grounding**: Compatible with `~/Github/Notebooks` (Markdown, code, `.tex` with sandboxed `pdflatex` compile, recordings transcribed on-device with Apple Speech, OCR images via Vision, web captures, and PDF libraries).
- **FSRS-6 Studio**: Generates citation-backed study guides, briefings, FAQs, mind maps, audio overviews (two-host podcast / lecture via Fish Audio), revealable slide decks (`Export PowerPoint` via `pandoc`), **Flashcards** scheduled by FSRS-6 around your exam date, **Quizzes** with model cross-grading & dispute mode, and timed **Practice Exams**.
- **Sandboxed Practice**: Automated coding problems (Python, C, C++, Java, JavaScript, Rust) and built-in **Circuit** + **Logic** verification engines compiled from Proton (`native/bin/fairy-engines`).
- **Research Mode**: Parallel `/investigate` synthesis, `/brief` morning digests, reproducible paper workflows, and per-commit **Benchmark watches** (`desktop/benchmark-watch.mts`).

</details>

<details>
<summary><strong>3. Companion Ecosystem Bridges & Unix Sockets (0600)</strong></summary>

- **Tachyon (`tachyon.sock`)**: Terminal error explanations, command fixes, and streamed card replies (`⌥⌘I`) over mode `0600` JSON lines.
- **Flux (`flux.sock`)**: Browser sidebar Q&A and guarded DOM actions (`flux_tabs`, `flux_read`, `flux_open`, `flux_click`, `flux_type`) excluding private/Tor tabs, financial/auth forms, and destructive clicks without confirmation.
- **AudioPulse (`audiopulse.sock` / `POST /v1/assist`)**: Natural-language playlist generation and tempo shaping.
- **Electron Notes (`electron.sock`)**: Vault-scoped autonomous editing turns and interactive approvals.
- **Vorssaint Mac Utilities (`vorssaint.sock`)**: SwiftPM notch mascot, screen-share-invisible teleprompter, drag-out/re-dock companion gestures, clipboard/radial transforms, Hadron/iCloud two-way notes & todo sync, and Stratus system telemetry.

</details>

<details>
<summary><strong>4. iOS Companion, Baryon CLI & Web Studio</strong></summary>

- **iOS Companion (`ios/`)**: Pitch-black `#050507` Stratus native iOS app connecting over Tailscale with ES256 P-256 DPoP authentication, Face ID approval gates, Home/Lock Screen widgets, Dynamic Island & software Notch Island usage rings, encrypted APNs alerts, and full Neutrino / Research / Analytics / Boards / Goals / Vorssaint views.
- **CLI (`bin/baryon`, `bin/baryon-mcp`, `bin/quark-mcp`)**: Terminal pixel sprite, interactive REPL, `--headless` automation runner, and read-only memory/notes MCP servers.
- **Baryon Web (`web/`, `https://baryon.web.app`)**: Stratus Obsidian PWA featuring `/fanout` Arena, Time-Travel DAG branching, sandboxed HTML/SVG artifact runner, BYOK SSE providers, Demo Studio, and paired Mac Host mode.

</details>

<details>
<summary><strong>5. Privacy, Security & Companion Animations</strong></summary>

- All local companion sockets (`tachyon.sock`, `flux.sock`, `audiopulse.sock`, `electron.sock`, `vorssaint.sock`, `cli.sock`) run strictly in private mode `0600` directories with sender-verified IPC (`assertTrustedIpcSender`) and audit-token orphan cleanup.
- Background, wallpaper, and idle companion animations default to **off**, respect macOS **Reduce Motion**, **Reduce Transparency**, **Low Power Mode**, screen lock, and sleep/thermal policies, and consume **0** animation CPU when hidden.
- See [SECURITY.md](SECURITY.md) for vulnerability disclosure and hardened build verification policies.

</details>

---

## Documentation Index

| Document | Description |
| :--- | :--- |
| [docs/fairy-status-and-plan.md](docs/fairy-status-and-plan.md) | Engineering status, Wave 1–3 roadmap, and release ledger |
| [PERFORMANCE_AUDIT.md](PERFORMANCE_AUDIT.md) | Profiling methodology, memory/I/O passes, and verified limits |
| [docs/baryon-web.md](docs/baryon-web.md) | Baryon Web PWA architecture & Firebase Hosting deployment guide |
| [docs/open-core-split.md](docs/open-core-split.md) | Open-core (`export:core` / `package:core`) vs Pro edition boundaries |
| [docs/vorssaint-integration-plan.md](docs/vorssaint-integration-plan.md) | Vorssaint native macOS notch/telemetry sidecar architecture |
| [docs/notebook-migration.md](docs/notebook-migration.md) | Study notebooks schema, Tutor contracts & Studio pipelines |
| [SECURITY.md](SECURITY.md) | Security hardening, sandbox guarantees & reporting policy |
