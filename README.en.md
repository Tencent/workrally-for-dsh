<div align="center">

<img src="https://workrally.qq.com/favicon.ico" alt="WorkRally" width="72" />

# workrally-for-dsh

WorkRally × DeepSeek Harness — an all-in-one AIGC storyboard, image & video
authoring plugin designed for AI Agents.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![npm version](https://img.shields.io/npm/v/dsh-workrally.svg?color=cb3837&logo=npm)](https://www.npmjs.com/package/dsh-workrally)
[![npm downloads](https://img.shields.io/npm/dm/dsh-workrally.svg?color=cb3837)](https://www.npmjs.com/package/dsh-workrally)
[![Node >= 24.9](https://img.shields.io/badge/node-%3E%3D24.9-5FA04E?logo=node.js&logoColor=white)](https://nodejs.org/)
[![DSH](https://img.shields.io/badge/DeepSeek%20Harness-%3E%3D0.3.0--rc.1-5468ff)](https://workrally.qq.com)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](./CONTRIBUTING.md)

[🇨🇳 简体中文](./README.md) ｜ **🇺🇸 English**

</div>

---

[WorkRally](https://workrally.qq.com) is an end-to-end AIGC toolkit for AI
Agents — image generation, video generation, asset management and an
infinite canvas, all in one place.

**`workrally-for-dsh`** (npm package `dsh-workrally`) is the DeepSeek Harness
(DSH) plugin for WorkRally. After
installing it, Agents inside DSH can directly call WorkRally to generate
images, videos and organise a canvas. The plugin also ships a set of creative
skills and a workbench that shows task progress, finished work, and inspiration
templates.

## Table of contents

- [Quick start](#quick-start)
- [Feature overview](#feature-overview)
- [Usage](#usage)
- [Creative skills](#creative-skills)
- [Architecture](#architecture)
- [Configuration](#configuration)
- [Data & privacy](#data--privacy)
- [Known limitations](#known-limitations)
- [Development](#development)
- [Contributing](#contributing)
- [License](#license)

## Quick start

### Install

```bash
dsh plugin --profile desktop add dsh-workrally
```

Requires DeepSeek Harness `>=0.3.0-rc.1`.
The DSH loader accepts prereleases in that range (e.g. `0.4.0-rc.1`),
though npm's default peer dependency checks may warn about them.
Fully quit and relaunch DSH after installation.

> On macOS, if `dsh` is not on `PATH`, use the bundled binary:
> `"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"`

Upgrade:

```bash
dsh plugin --profile desktop add dsh-workrally@latest
```

Uninstall:

```bash
dsh plugin --profile desktop remove dsh-workrally
```

### First run

1. **Open the workbench** from the left sidebar (`WorkRally`) or the right
   sidebar `+` menu.
2. **Sign in.** The plugin opens the WorkRally authorization page in your
   browser. Approve once — tokens are refreshed automatically afterwards.
3. **Talk to your Agent**, for example:
   - "Use WorkRally to generate a 16:9 image of an orange tabby on a window
     sill."
   - "Turn this script into a 30-second brand film."
   - "Clean up my WorkRally canvas."
4. **Create a draft** in Create & templates. Choose Image, Video, or Storyboard and enter a brief. Click Add to draft or press Cmd/Ctrl + Enter. Review and send in DeepSeek. Without an active chat you can copy the prompt.
5. **Follow progress** in Library. The right sidebar starts here and remembers its last view separately from the main panel. Expand all tasks or collapse the summary to focus on your results.

## Feature overview

| Capability | Description |
|------------|-------------|
| 🔐 **Zero-config auth** | The plugin ships its own WorkRally MCP. No manual configuration — authorization is triggered once and refreshed automatically. |
| 🎯 **Image & video generation** | Agents call WorkRally image / video / audio / 3D / asset / canvas tools directly. |
| 🧠 **Creative skills** | 10 skills ship with the plugin; only the header is loaded until an Agent actually needs the body. |
| 📋 **Task tracking** | Per-conversation task progress and failure reasons; persisted across DSH restarts. |
| 🖼️ **Gallery** | Browse images and videos with prompts, parameters and reference media. |
| ✏️ **Continue creating** | "Insert into chat" / "Iterate from this" write back into the input box without auto-sending. |
| 💡 **Inspiration templates** | Curated WorkRally video templates filtered by category, with hover previews. |
| 🌗 **Light / dark theme** | Choose a theme in the main panel or in the sidebar settings. |

## Usage

### Auth & connection

- The plugin registers its own WorkRally MCP server (connection name
  `workrally`). You do **not** need to add it from DSH's MCP settings.
- On first install, the browser authorization page opens automatically.
- Tokens are stored in DSH's credential store and refreshed before expiry.
- To sign out: delete the credential `dsh-workrally/workrally` from DSH
  settings.
- Uninstalling the plugin removes the WorkRally connection and tools; no other
  configuration is touched.

### Tasks

- Only tool results from connections named `workrally` / `workrally1` are
  recorded, grouped by conversation.
- "Refresh all" next to the WorkRally logo clears host-side template /
  inspiration caches, then re-reads task progress, canvas quota and template
  collections. It is **read-only** — no generation is resubmitted.
- "My assets" lists only assets generated by the infinite canvas and stored
  there.
- "Refresh progress" queries status of recorded tasks; it never resubmits
  generation.

### Create & templates

- Browse collections from the [WorkRally platform](https://workrally.qq.com/open-api). Edit a prompt in the preview, restore the original, copy it, or save a recipe.
- Adding a draft appends to existing text. Review and send it in DeepSeek before generation starts. WorkRally generation uses credits.
- Combine up to four references. Template covers use links. Library and Media images use attachments. First-Last Frame requires exactly two references and lets you swap their order. Changing chats or emptying the tray clears the note and mode.
- The tray loads all files before attaching them together. If the text fails afterwards, retry just the text.

## Creative skills

Only the skill name and short description are present in the conversation;
the full body loads on demand.

| Skill | Use case |
|-------|----------|
| `workrally-brand-film-pipeline` | End-to-end pipeline for ads, brand films, product films, drama shorts. |
| `agency-ad-preproduction` | Advertising pre-production: brief, strategy, creative, copy, design brief, shot-by-shot script. |
| `short-drama-script-authoring` | Short-drama / episodic script writing. |
| `asset-style-selector` | Discovery and selection across 87 visual styles. |
| `workrally-batch-image-gen` | Submit, poll and download dozens to hundreds of images in one batch. |
| `workrally-asset-qc` | Download, integrity-check and QC-review batch assets (watermark / fake-text detection). |
| `workrally-canvas-organizer` | Group infinite-canvas assets into boards arranged in a grid. |
| `workrally-ref-image-cos-upload` | Turn local images / videos into reference-asset URLs. |
| `ffmpeg-burn-subtitles-pil` | Burn hard subtitles with a subtitle-filter-less ffmpeg; composite title and end cards. |
| `workrally-game-art-flowchart-example` | Turn a game-art generation pipeline into a flowchart with example images. |

Some skills need external tools; they fail honestly if missing:

```bash
# Video editing, subtitles, concatenation
brew install ffmpeg

# Subtitle layers (ffmpeg-burn-subtitles-pil)
pip install pillow
```

## Architecture

```
dsh-workrally/
├── src/                       # Source (built into lib/ by scripts/build.mjs)
│   ├── index.js               # Plugin entry: registers MCP, HTTP routes, tool observer
│   ├── account.js             # OAuth: authorize, refresh, persist credentials
│   ├── mcp.js                 # Native tool calls / canvas / asset adapters
│   ├── desk.js                # Workbench task stream, tool-result observer
│   ├── gallery.js             # Results & lineage
│   ├── inspiration.js         # Inspiration templates
│   ├── plaza.js               # Collection plaza
│   ├── skills.js              # Skill registration & routing
│   └── client/                # React web client, bundled into a single lib/client.js
│       ├── Workbench.js       # Main workbench panel
│       ├── EasyWritingWorkbench.js
│       ├── ManjuWorkbench.js
│       ├── OpenMotionWorkbench.js
│       └── …
├── skills/                    # 10 creative skills (SKILL.md + reference assets)
├── assets/                    # Third-party bundled assets (manju / nvzhuang / openmotion)
├── scripts/                   # Build, preflight, preview scripts
├── test/                      # node --test unit tests
└── .github/                   # Actions, issue / PR templates
```

Key constraints:

- The client is loaded through DSH's `__ModuleLoader__` as a CJS module and
  bundled with `esbuild`; Less is compiled inline.
- `scripts/preflight.mjs` scans the publish manifest before releasing and
  rejects internal domains, local paths, secrets, or access/refresh tokens.
- `scripts/build.mjs --check` evaluates `lib/client.js` in a sandbox and
  verifies the `name` / `inject` / `apply` contract and the dependency
  whitelist.
- `prepublishOnly` runs `check`, the test suite and `preflight` in sequence
  before publishing; any failure aborts the package step.

## Configuration

If you connect WorkRally through a different MCP name, add this to your
profile `cordis.patch.yml` (`~/.dsh/profiles/desktop/cordis.patch.yml` on
desktop) and restart DSH so task tracking picks it up:

```yaml
- id: dsh-workrally
  name: dsh-workrally
  config:
    serverNames: [workrally, workrally1, my-workrally]
```

### Server / Remote Browser OAuth

When running DeepSeek Harness on a headless server and accessing it remotely from a browser (e.g. `https://dsh.example.com`):

- **Zero-config by default**: clicking Login automatically derives `https://<origin>/workrally/callback` from the browser's `Origin` header, opens the OAuth page in the user's browser instead of spawning `xdg-open`, and receives the callback on DSH's own `/workrally/callback` route with no random port or SSH tunnel.
- **Explicit override** (for reverse-proxy subpaths or custom callback domains): set `oauthCallbackBaseUrl` in `cordis.patch.yml` (or `WORKRALLY_OAUTH_CALLBACK_BASE_URL`):

```yaml
- id: dsh-workrally
  name: dsh-workrally
  config:
    oauthCallbackBaseUrl: https://dsh.example.com
    # Optional: auto (default) | client | server
    oauthOpenMode: auto
```

Supported environment variables:
- `WORKRALLY_OAUTH_CALLBACK_BASE_URL`: Custom callback base URL (e.g. `https://dsh.example.com`, normalized to `/workrally/callback`).
- `WORKRALLY_OAUTH_CALLBACK_PORT`: Optional fixed port for local `127.0.0.1` callback mode.
- `WORKRALLY_OAUTH_OPEN_MODE`: `auto` | `client` | `server`.

## Data & privacy

| Data | Location |
|------|----------|
| Access / refresh tokens | DSH credential store (`dsh-workrally/workrally`) |
| Task records | `~/.dsh/workrally-tasks-v1.json` |
| Gallery | `~/.dsh/workrally-gallery-v2.json` |

Tasks and gallery stay on your machine. The plugin itself does not collect
conversation content.

## Known limitations

- No pricing probe or task cancellation — WorkRally's public MCP does not
  expose them.
- Sign-out has no server-side revocation endpoint; deleting the local
  credential record is the only option.
- Only canvas tasks are refreshable today; shotlist tasks are recorded but not
  refreshed.

## Development

```bash
# Clone
git clone https://github.com/Tencent/workrally-for-dsh.git
cd workrally-for-dsh

# Install (Node >= 24.9)
npm ci

# Build + client contract check
npm run check

# Unit tests
npm test

# Offline preflight (skips npm registry probe)
npm run preflight:offline

# Preview the workbench locally
npm run preview
```

Workflow, branch naming and the release flow are detailed in
[CONTRIBUTING.md](./CONTRIBUTING.md).

## Contributing

Issues and pull requests are welcome. Before you start, please read:

- [Code of Conduct](./CODE_OF_CONDUCT.md)
- [Contributing guide](./CONTRIBUTING.md)
- [Security policy](./SECURITY.md)

## License

Code authored in this repository, together with licensed bundled content, is
released under the [MIT License](./LICENSE). You may modify, re-license
derivatives and redistribute, provided the original copyright notice and the
MIT License text are preserved. Bundled third-party content follows its own
license; see [THIRD_PARTY_NOTICES](./THIRD_PARTY_NOTICES.md). The MIT License
does **not** grant the WorkRally trademark or access to the WorkRally cloud
service.

Copyright © 2026 Tencent. All rights reserved.
