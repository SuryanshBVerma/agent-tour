<p align="center">
  <img src="docs/assets/banner.svg" alt="Agent Tour: guided, spotlighted tours of agent-written changes in VS Code" width="100%">
</p>

<p align="center">
  <a href="https://github.com/SuryanshBVerma/agent-tour/actions/workflows/ci.yml"><img src="https://github.com/SuryanshBVerma/agent-tour/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/SuryanshBVerma/agent-tour/releases/latest"><img src="https://img.shields.io/github/v/release/SuryanshBVerma/agent-tour?label=release" alt="Latest release"></a>
  <a href="https://marketplace.visualstudio.com/items?itemName=SuryanshBVerma.agent-tour"><img src="https://img.shields.io/visual-studio-marketplace/v/SuryanshBVerma.agent-tour?label=VS%20Code%20Marketplace" alt="VS Code Marketplace version"></a>
  <a href="https://marketplace.visualstudio.com/items?itemName=SuryanshBVerma.agent-tour"><img src="https://img.shields.io/visual-studio-marketplace/i/SuryanshBVerma.agent-tour" alt="Installs"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/VS%20Code-%E2%89%A5%201.90-007acc" alt="VS Code 1.90 or later">
</p>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=SuryanshBVerma.agent-tour"><b>Install from the VS Code Marketplace</b></a>
  ·
  <a href="https://github.com/SuryanshBVerma/agent-tour/releases/latest"><b>Latest release (.vsix + skill)</b></a>
</p>

---

A coding agent has just changed twelve files. Instead of scrolling through the diff, you get a
**tour**: the agent walks you through the change in the order that makes sense, one step at a
time, **in your real editor**. The lines that matter are spotlighted, everything else is dimmed,
and a card explains *what* changed, *why* it was done that way, and *what to watch for*.

Agent Tour has two parts:

- **The VS Code extension** plays tours: it spotlights each step, shows the card, and gives you
  keyboard navigation and a sidebar list of steps.
- **The `code-tour` skill** teaches your agent (GitHub Copilot, Claude Code or Copilot CLI) to
  write good tours. It covers ordering, the What/Why/Watch-for pattern and flagging risks, and
  ships a validator that checks every tour against the real files before you ever see it. For
  Copilot in VS Code the skill comes inside the extension.

## How it works

```
 agent finishes a change
        │
        ▼
 code-tour skill ── git diff ──► orders hunks into a story ──► writes a draft tour
        │
        ▼
 validate-tour.mjs --publish ── schema, files, ranges, anchors ──► temp slot for this workspace
        │                                          (never inside your repository)
        ▼
 Agent Tour extension ── notices the new tour ──► "Start Tour" ──► spotlight + card, step by step
```

Tours are **temporary**. Each workspace has one slot in a per-user temp folder, and every new
tour replaces the previous one. Nothing is written to your repository, so there's nothing to
`.gitignore` or accidentally commit.

## Install

Requires **VS Code 1.90 or later**.

### Copilot Chat in VS Code: one install

Install **[Agent Tour - Review AI Changes](https://marketplace.visualstudio.com/items?itemName=SuryanshBVerma.agent-tour)** from the VS Code Marketplace (search
"Agent Tour" in the Extensions view), or from the command line:

```bash
code --install-extension SuryanshBVerma.agent-tour
```

That's all. The extension also gives Copilot Chat the `code-tour` skill, so there's nothing
to copy. If you copied the skill into `~/.copilot/skills` by hand earlier, delete that copy
so Copilot doesn't see it twice.

> [!IMPORTANT]
> `--install-extension` installs into your **Default** profile only. If your project opens in
> another VS Code profile, add `--profile "<name>"`. Otherwise, start links fail with
> *"The extension 'SuryanshBVerma.agent-tour' cannot be installed because it was not found"*.

### Claude Code: one command

```bash
npx github:SuryanshBVerma/agent-tour
```

This copies the `code-tour` skill into `~/.claude/skills/code-tour`, where every Claude Code
session finds it. Add `--project` to install it into the current project's `.claude/skills`
instead. Run the same command again to update, or add `uninstall` to remove it. If you installed
the earlier `code-tour@agent-tour` Claude Code plugin, uninstall it so Claude doesn't see the skill
twice.

You only need **VS Code** and **Node.js 18 or later** on the same machine; you don't have to
install the extension first. After Claude publishes a tour, the skill runs its hand-off script,
which:

- installs the Agent Tour extension from the VS Code Marketplace if it is missing (Claude Code
  asks before running the command; ask for a tour "without installing anything" to skip this),
- focuses the VS Code window that has the project open, or opens one, and
- starts the tour.

VS Code has to open the same folder Claude works in (normally the Git top level). If `code` is
not on your `PATH`, the script also looks in VS Code's default install locations. It checks and
installs the extension in the VS Code profile that folder opens in; set `AGENT_TOUR_CODE_CLI` to
the command of another build, such as VS Code Insiders.

### Copilot CLI: add the plugin

```bash
copilot plugin marketplace add SuryanshBVerma/agent-tour
```

```bash
copilot plugin install code-tour@agent-tour
```

### Offline or by hand

Every [release](https://github.com/SuryanshBVerma/agent-tour/releases/latest) also has
[`agent-tour.vsix`](https://github.com/SuryanshBVerma/agent-tour/releases/latest/download/agent-tour.vsix)
(install with `code --install-extension agent-tour.vsix`) and
[`code-tour-skill.zip`](https://github.com/SuryanshBVerma/agent-tour/releases/latest/download/code-tour-skill.zip),
which you can unpack into any agent's skills folder (`~/.claude/skills`, `~/.copilot/skills` or
a project's `.claude/skills`).

## Use

After a large change it drove itself (more than five files with real logic), the agent
publishes a tour on its own. For anything else, ask:

> give me a tour of what you changed

A **Start Tour** notification appears, and the tour is also listed under **Explorer → Agent
Tours**.

| Key | Action |
|---|---|
| `Alt+]` | Next step |
| `Alt+[` | Previous step |
| `Alt+H` | Show the step card again |
| `Alt+D` | Show the step as a side-by-side diff against the change's starting point (toggle) |
| `Esc` | Stop the tour |

The card's title bar and the status bar also have ‹ › × buttons. Commands: **Agent Tour: Start
Tour...**, **Toggle Side-by-Side Diff**, **Reload Tours**, **Stop Tour**.

### What the colors mean

| Kind | Color | Meaning |
|---|---|---|
| **Change** | 🟩 green | New or modified code |
| **Context** | 🟦 blue | Unchanged code you need in order to follow a change |
| **Decision** | 🟨 amber | A design choice where your judgement is needed |
| **Risk** | 🟥 red | Code the agent isn't confident about, or where a mistake would be severe |
| Stale | 🟧 orange, dashed | The code changed after the tour was written; shown without the spotlight |

Colors come from theme colors (`agentTour.*`), so you can override them in your theme settings.

### Settings

| Setting | Default | |
|---|---|---|
| `agentTour.autoStart` | `"prompt"` | `off`, `prompt` (show a Start Tour notification) or `on` (start when you've been idle for 3 s) |
| `agentTour.cardStyle` | `"inline"` | `inline`: a card above the step that stays open. `hover`: a hover card that closes when you click away |
| `agentTour.dimMode` | `"opacity"` | `opacity`, `wash` (background tint) or `off` |
| `agentTour.dimOpacity` | `0.35` | Opacity of code outside the step (0.05–1) |

## Robust to code that moves

Each step records an **anchor**, a snippet of its first line. If you edit the file after the
tour was written, the extension finds the step again, whether exactly, nearby, or after
reformatting, and says it **moved N lines**. If the code is gone, the step is marked **stale**
rather than confidently highlighting the wrong lines. If a file is missing, the tour skips
past it instead of breaking.

## Security

Tours are written by an agent, so the extension treats them as untrusted input:

- **Only your workspace.** A tour can only open files inside the workspace. Absolute paths,
  `..` and symlinks or junctions that lead outside are rejected, in both the extension and the
  validator.
- **Nothing in a card can act on its own.** Card text is Markdown with HTML disabled, images
  neutralized (no network fetches) and no command links. The only commands a card can run are
  this extension's own Previous, Next and Stop.
- **Private tour folder.** On Linux and macOS it's created private to you (`0700`) and refused
  if another user owns it or can write to it. On Windows, `%TEMP%` is already per-user.
- **Workspace Trust.** In untrusted workspaces, tours never auto-start, start links are
  refused, and workspace settings can't turn on auto-start.
- **Local only.** No network access and no telemetry.

See [SECURITY.md](SECURITY.md) to report a vulnerability.

## Development

```bash
cd extension
npm ci
npm run compile      # tsc + rebuild the skill's bundled validator
npm test             # integration tests in VS Code 1.90, the minimum supported (downloads it on first run)
npm run test:skill   # validator tests (plain node)
npm run package      # builds agent-tour.vsix
```

Press **F5** in VS Code (**Run Agent Tour (sample workspace)**) to try it on the bundled sample
workspace with a sample tour.

| Path | What |
|---|---|
| `extension/src/` | The extension: player, spotlight, cards, store, anchor resolver, tree |
| `extension/schema/tour.schema.json` | The tour format (canonical) |
| `extension/skill-src/` | Source of the skill's scripts (validator, VS Code hand-off) |
| `bin/agent-tour.mjs`, `package.json` | The `npx github:SuryanshBVerma/agent-tour` installer that copies the skill into Claude Code's skills folder |
| `plugins/code-tour/` | The skill as a plugin for Copilot CLI; the skill itself is in `skills/code-tour/` (`SKILL.md`, bundled validator and VS Code hand-off scripts, schema copy, examples) |
| `.claude-plugin/marketplace.json` | The plugin marketplace this repository serves (used by Copilot CLI) |
| `docs/` | Implementation plan, decision log, manual test checklists |

The skill's `scripts/validate-tour.mjs` and `scripts/open-tour.mjs` are **generated**. `npm run compile` rebuilds
them, and CI fails if the committed copies are stale (`npm run check:skill`).

### Releasing

1. Update `version` in `extension/package.json` and turn the `Unreleased` section of
   [CHANGELOG.md](CHANGELOG.md) into a section for that version.
2. Commit, push `main`, then tag and push the tag (for example `v0.3.0`):
   ```bash
   git tag vX.Y.Z && git push origin vX.Y.Z
   ```
3. The [release workflow](.github/workflows/release.yml) checks the tag matches `package.json`,
   runs the tests, builds `agent-tour.vsix` and `code-tour-skill.zip`, and attaches them to a
   GitHub Release with that version's changelog section as notes.
4. Upload the release's `agent-tour.vsix` to the
   [Marketplace](https://marketplace.visualstudio.com/manage/publishers/SuryanshBVerma). This step
   is manual for now. The skill installer and the Copilot CLI plugin need no step: both read
   `main`, so they update as soon as it is pushed. `npx github:SuryanshBVerma/agent-tour#vX.Y.Z`
   installs a fixed release instead.

Every push and pull request also runs [CI](.github/workflows/ci.yml) on Ubuntu and Windows, against
VS Code 1.90 and the latest stable release, and uploads the built `.vsix` as a workflow artifact.

## Status and limits

Agent Tour is young (0.x) and still being refined on real projects. Known limits:

- The agent's workspace root must be the folder open in VS Code. Opening a subfolder of the
  repository won't find the tour.
- One tour per workspace at a time, by design.
- Opacity dimming relies on undocumented VS Code decoration behavior. If an update breaks it,
  switch `agentTour.dimMode` to `wash`.
- The first time an inline card appears in a session, VS Code may open the Comments panel
  (setting `comments.openView`).
- The skill's validator needs Node.js 18 or later on your `PATH`.

## License

[MIT](LICENSE)
