# Decision Log

Record non-obvious decisions and deviations from `implementation-plan.md`, newest first.
Include the date, the decision, why it was made, and the alternatives considered.

## 2026-12-08: Claude Code installs the skill with npx, not the plugin marketplace
- **Why:** the plugin is not listed in Anthropic's plugin directory yet, so the docs no longer
  present it as a Claude Code plugin. Users run `npx github:SuryanshBVerma/agent-tour`, which
  copies the skill into `~/.claude/skills/code-tour` (or `.claude/skills` with `--project`).
- **`github:` rather than an npm package:** nothing is published to the npm registry, so
  there's no account, name or token to manage. npx downloads the repo, packs it using the root
  `package.json` `files` list (the installer and the skill, about 130 kB) and runs the bin.
  It has no dependencies and no install scripts. Publishing to npm later only needs `npm
  publish` from the root.
- **Safe replace:** the installer replaces `code-tour` only if it is this skill (marker file,
  or a SKILL.md with `name: code-tour` mentioning Agent Tour), and copies to a staging folder
  before swapping, so a failed copy never leaves half a skill.
- **The plugin files stay:** Copilot CLI installs from `.claude-plugin/marketplace.json`, and
  `plugins/code-tour/skills/code-tour/` remains the single source of the skill.

## 2026-12-07: Terminal agents hand the tour to VS Code themselves (v0.2.2)
- **Goal:** with the Claude Code (or Copilot CLI) plugin, VS Code should be the only
  prerequisite. The extension is unchanged; everything new is in the skill.
- **`open-tour.mjs`, a second bundled script**, runs after publishing: it reads the tour id
  from the workspace's slot (no id or path is passed in), finds `code` (override
  `AGENT_TOUR_CODE_CLI`, then `PATH`, then default install locations), installs
  `SuryanshBVerma.agent-tour` with `code --install-extension` if `--list-extensions` lacks
  it, runs `code <root>`, waits 1.5 s and sends the existing start link.
- **`code <root>` before `--open-url`.** A start link goes to the last active window, which
  may have another folder open, and with VS Code closed `--open-url` restores the last
  session rather than this project. Opening the folder first focuses (or opens) the right
  window, so the link lands there. The 1.5 s delay (`--delay`) gives a new window time to
  load; manual check 24 confirms whether it is enough.
- **Install from the Marketplace, not a bundled .vsix.** The plugin stays small and always
  gets the current release; the extension's own auto-update keeps it current. The cost is
  that Cursor, Windsurf and machines that block the Marketplace can't install it this way;
  the script then points to the .vsix on GitHub Releases. Claude Code's permission prompt for
  the command is the user's consent, and `--no-install` only reports.
- **Profiles.** `code --list-extensions` and `--install-extension` act on the Default profile
  only, so a project that opens in another profile would get a second copy it never loads.
  The script reads VS Code's folder-to-profile record (`User/globalStorage/storage.json`,
  `profileAssociations.workspaces` mapped through `userDataProfiles`) and passes
  `--profile <name>` to the list, install and open calls. That file is internal and may
  change, so any read or format problem means "Default"; `--profile` overrides it.
- **Windows:** `code` is `code.cmd`, which Node can run only through `cmd.exe`. Arguments are
  quoted for `cmd /d /s /c`, and values containing `%`, `"` or line breaks are refused,
  since cmd expands `%VAR%` even inside quotes. Elsewhere `code` runs with an argument array
  and no shell.
- **Copilot Chat inside VS Code keeps the old hand-off** (notification, or the start link
  when asked); SKILL.md tells the agent which path applies.

## 2026-10-19: Distribution (v0.2.0): skill bundled in the extension, plus a plugin
- **Publisher `SuryanshBVerma`** (personal, matching the GitHub account), so the extension ID
  is `SuryanshBVerma.agent-tour`. This was the third ID (after `trivium.agent-tour` and
  `agent-tour.agent-tour`) and should be the last, since it's the ID the Marketplace listing
  will carry. VS Code matches extension IDs, and the authority of `vscode://` start links,
  case-insensitively.
- **The extension contributes the skill** through `contributes.chatSkills`, the official way
  for an extension to ship Agent Skills to Copilot Chat. One Marketplace install gives the
  player and the skill. Older VS Code versions ignore the unknown contribution point. The docs
  don't say which release added `chatSkills`, so whether Copilot loads the bundled skill is a
  manual check on current VS Code.
- **One source for the skill, two derived copies.** The skill moved to
  `plugins/code-tour/skills/code-tour/`, which is both the plugin's skill folder and the
  source the build copies into `extension/skills/` (git-ignored, packaged in the .vsix). The
  build also syncs the plugin and marketplace manifest versions with `package.json`, and
  `check:skill` fails CI if the committed ones are stale.
- **Plugin for agents outside VS Code.** `.claude-plugin/marketplace.json` at the root makes
  this repository a marketplace. Claude Code reads it, and Copilot CLI checks `.claude-plugin/`
  as well. The plugin has both manifest forms: `plugin.json` at the plugin root (Copilot /
  Agent Plugins) and `.claude-plugin/plugin.json` (Claude). The skill is in `skills/<name>/`,
  which both formats use.
- **Not done yet:** publishing jobs (`vsce publish`, `ovsx publish`) in the release workflow,
  which need Marketplace and Open VSX tokens; bundling the extension with esbuild.

## 2026-10-15: Skill makes fewer unprompted tours; drafts are written from the terminal
Captured from edits made directly to an installed copy of the skill (`~/.copilot/skills/code-tour`)
during use with Copilot.
- **Stricter trigger.** An unprompted tour now needs all three of: more than 5 non-generated
  files, a complexity signal (cross-layer flow, new contract, schema or migration,
  security/concurrency/data-integrity logic, or ~150+ lines of real logic), and autonomy (the
  agent shaped the change). Direct, scoped instructions ("add auth checks to this endpoint")
  get no tour even if they ripple into many files, and the agent never asks whether to make
  one. Rationale: the old threshold (more than one file or ~50 lines) produced tours for
  changes the developer had dictated and already understood. An explicit request still
  always gets a tour. The trade-off: a complex change touching 3–5 files no longer gets an
  unprompted tour.
- **Draft written with a terminal command, not an edit tool.** Edit tools list the draft
  among the session's changed files next to the real change. PowerShell uses
  `[System.IO.File]::WriteAllText` (UTF-8 without a BOM) because 5.1's `Set-Content
  -Encoding utf8` adds one; the validator and TourStore strip a BOM anyway, so this is
  hygiene, not a correctness fix.

## 2026-10-15: Step-writing guidance, informed by awesome-copilot's code-tour skill
Compared with `github/awesome-copilot/skills/code-tour`, which builds persona-targeted
onboarding tours in the CodeTour format. Adopted, adapted to reviewing a single change:
- **Orientation in the first step**, since our tours have no content-only steps; **a closing
  step** on what the tests do and don't prove; a **Verify** sentence in the summary.
- **"Don't restate the code"** as an explicit test, **links between steps**, and **step count
  scaled to the change** (3–5 / 5–8 / 8–12, inside the validator's existing 3–12 band).
- **Weak and strong examples** in `examples/writing-steps.md`, loaded by reference so
  SKILL.md stays short. Neither skill had full examples before.

Not adopted: personas (our reader is always the reviewer of the agent's change),
content-only and directory steps (not in our schema), and a skeleton generator from docs
(only useful for onboarding tours). Possible validator heuristics (no code span in a
`change`/`risk` description, no test status in the summary) are deferred; they need
extension code and tests.

## 2026-09-25: Per-step side-by-side Git diff (v0.1.2)
- **The diff is on demand, not automatic.** `agentTour.toggleDiff` (Alt+D, a status-bar item,
  and the Command Palette) switches the current step between the spotlighted editor and a
  native diff of the working file against `tour.baseRef`. The mode is sticky until toggled
  off or the tour stops, and defaults to off. Rationale: an automatic diff per step opens a
  tab per file and takes the editor over, which is what the `autoStart: "prompt"` decision
  already avoided. `start()` resets the mode; `update()` (the agent rewriting the tour) keeps
  it. The card footer stays navigation-only, so its trust surface is unchanged.
- **Native diff, not a webview.** `vscode.diff` plus the built-in Git extension API
  (`API.toGitUri`, `Repository.diffWith`, `getObjectDetails`, `getCommit`) gives the two
  columns, change gutters and synced scrolling for free, with no network and no shell. The
  before-side is `toGitUri(file, baseRef)`; the change list is cached per repository and ref.
- **`Change.originalUri` is not the base version (bug fix).** The first cut passed
  `change.originalUri` straight to `vscode.diff`, so both columns showed the working file. In
  the Git extension, `originalUri` is the working path for a modification and the pre-rename
  path for a rename; the base content only exists behind `toGitUri(path, ref)`. The Git
  extension's own multi-diff code does `toGitUri(change.originalUri, ref)` for renames and
  `toGitUri(change.uri, ref)` otherwise, and `baseFileForChange` mirrors that (and returns
  undefined for an added file). `baseFileForChange` is exported so the mapping is unit-tested
  without a repository.
- **Side-by-side cannot be forced.** `vscode.diff`'s options converter
  (`extHostTypeConverters.TextEditorOpenOptions.from`) forwards only `preview`, `preserveFocus`,
  `selection`, `background`/`override` and `viewColumn`; `renderSideBySide` is dropped. The
  layout therefore follows `diffEditor.renderSideBySide` (default side-by-side). We do not
  mutate user settings to force it.
- **`vscode.diff` returns void.** Verified in `extHostApiCommands.ts` (`ApiCommandResult.Void`),
  so the modified-side editor is found after the command: `activeTextEditor` when it matches,
  else any visible editor for the file, with a short bounded retry. Only the modified side is
  spotlighted; the original side relies on the diff editor's own highlighting.
- **Repo-root-relative paths.** `getObjectDetails`/`diffWith` take paths relative to the
  repository root, while a step's `file` is relative to the workspace folder (which may be a
  subfolder). `repositoryRelativePath` converts, and rejects anything outside the repository.
- **Refs are validated, then resolved.** An agent authors `baseRef`, so `isValidBaseRef`
  rejects empty, over-long, whitespace/control and option-like refs; the ref is then resolved
  with `getCommit` and anything that fails falls back. No shell is involved, so the checks are
  defence in depth rather than the only barrier.
- **A step that cannot be diffed keeps the tour going.** Added files (`added`), a missing repo,
  a disabled/unavailable Git extension and bad refs all fall back to the spotlighted editor
  with one notice per tour and an output log line. The mode stays on, so the next diffable step
  opens a diff again. Deleted files cannot be steps, because the validator requires the file to
  exist.
- **Active-editor tracking moved into `SpotlightRenderer`.** `redrawVisible()` used to decorate
  every visible editor with the step's URI; with a diff open that also hit the plain editor. It
  now keeps the editor the step was drawn in and only adopts a replacement when that editor is
  gone, which keeps the reopen regression test passing.
- **Test strategy: an injected resolver.** The fixture workspace is not a git repository and
  sits inside this repo, so a real repository in tests is neither deterministic nor clean.
  `BaseResolver` is the player's only Git dependency and `setBaseResolver` is a test seam; the
  diff tests use a fake returning a `file:` base. The real Git path is covered by manual checks
  on a dogfood project. The automated diff test confirms `vscode.diff` opens the tab and the
  modified side is decorated; whether the inline/hover card renders *inside* a diff is still a
  manual check.

## 2026-09-25: v0.1.1: minimum VS Code lowered from 1.138 to 1.90
v0.1.0 declared `engines.vscode: ^1.138.0`, only because that matched the newest
`@types/vscode`, not because of any API it needs. A colleague on VS Code 1.125.1 couldn't install
it. The extension now declares `^1.90.0` (mid-2024) and compiles against `@types/vscode` 1.90,
so the compiler rejects any API newer than the declared minimum. The full suite (77 tests)
passed on VS Code 1.90.0 and 1.139.1 on Windows before release, and CI runs Ubuntu and Windows
× {1.90.0, stable}. Not verified: how the spotlight, dimming and cards look on 1.90 (the tests
check behavior only), and macOS.

## 2026-09-25: First-use feedback (before v0.1.0)
- **Tours live outside the repository.** The first real use wrote `.agent-tours/<id>.json`
  into the project, where git tracked it. Tours now go to `<os.tmpdir()>/agent-tours-<user>/`
  with **one slot per workspace**, `<sha256(workspace root)[:16]>.json`, and a new tour
  replaces the previous one. This replaces the plan's `.agent-tours/` and the
  `agentTour.tourDirectory` setting, and removes the file-name-equals-id rule. The agent
  never computes paths: `validate-tour.mjs --where` prints the draft path, and `--publish`
  validates, then renames the tour into the slot atomically, so the watcher never sees an
  invalid or half-written tour. The extension ignores slots of workspaces that aren't open.
  - Security: `/tmp` is shared on Linux, so the folder is created 0700, and the extension
    and validator refuse it unless it's owned by the current user and not writable by
    group or others (`tourRootProblem`). Windows temp folders are per-user.
  - Windows: `os.tmpdir()` may be an 8.3 short path while watcher events carry the long
    one, so events never matched. The root is `realpathSync.native(tmpdir)`.
  - The watcher outside the workspace has a start-up gap, so the store re-scans the slots
    1 s after (re)creating it and whenever the window regains focus. It skips a re-read when
    the file's mtime and size are unchanged, which also stops duplicate reloads mid-tour.
  - Limitation: the workspace root the agent uses must be the folder open in VS Code.
    Opening a subfolder of the repository gives a different key.
- **Kind colors carry meaning:** green = change, blue = context, amber = decision (the
  reviewer's judgement is needed; this was purple), red = risk. A stale step is orange
  (this was amber, which now means decision). The card shows a colored badge for the kind.
  VS Code's sanitizer keeps `<span style="color:…;background-color:…;">` with `--vscode-*`
  variables, so the badge follows the theme through the contributed colors.
- **The card is split by trust level.** The header is built from our own strings and is
  the only part with HTML (the badge). The body holds the agent's title and description,
  with no HTML and **no command links at all**; before, the description sat in the same
  Markdown that could run the navigation commands. The footer holds only the navigation
  commands.
- **Inline card by default** (`agentTour.cardStyle: "inline" | "hover"`). A hover closes on
  any click elsewhere and can't be pinned. The inline card is a comment thread (Comments
  API) anchored on the line above the step, with Previous/Next/Stop in its title bar, so it
  stays open until the step changes. The plan listed this as a "later setting". The body is
  the untrusted part only, and the avatar is the numbered, kind-colored badge. Side effect:
  VS Code's `comments.openView` may open the Comments panel the first time a card appears.
- **Test timing.** Only the auto-start test measures the plan's 2 s target (5 s in CI, where
  `CI=true`). Other watcher waits allow 5 s, because they only need the event to arrive.

## 2026-09-25: Phase 3 skill implementation choices
- **Validator bundled, not hand-written.** `skill/code-tour/scripts/validate-tour.mjs` is
  generated by esbuild from `extension/skill-src/validate-tour.ts` plus the extension's own
  `tourValidation.ts` (ajv + schema), `tourLint.ts` and `pathRules.ts`. It runs with plain
  `node` >= 18 in any repo, and the extension and the skill enforce identical rules.
  `npm run compile` rebuilds it, and `npm run check:skill` fails if the committed copy is
  stale. The cost is a committed ~270 KB generated file.
- **Anchor must be exactly on `range.start` (deviates from plan §5,** which says "at or
  near"). At creation time the agent has just read the file, so a near-miss is always a
  mistake. The error names the line where the anchor actually is and gives the corrected
  range. Relocation tolerance stays in the extension (`AnchorResolver`) for drift *after*
  creation.
- **Lint limits are the skill's guidance.** Errors cover: more than 20 steps, missing file,
  range past EOF, anchor not on the start line, and overlaps. Warnings cover: outside 3–12
  steps, more than 40 lines per step, an anchor outside 10–80 characters, a description
  over 1,000 characters, and missing **What:**, **Why:** (decision) or **Watch for:**
  (risk). SKILL.md states the same numbers, so "VALID, 0 warnings" means the written rules
  are met.
- **Example named after its id** (`examples/2026-09-25-rate-limiting.json`, not the plan's
  `example.tour.json`), because the validator requires the file name to equal the id.
- **Symlink confinement.** Trial 1 pointed out that path checks were only lexical, so a
  symlink or junction inside the repo could make a tour open or read a file elsewhere. The
  validator and the player now compare realpaths. Remote (non-`file`) workspaces keep the
  lexical check only. Trial 2 then found that `startsWith("..")` rejected names like
  `..config`. Fixing that exposed a regex that ignored `\`. The Windows extension test had
  passed only because the fixture and the temp folder are on different drives, so the
  outside folder is now created on the same drive.
- **Refined through two blind trials.** Fresh subagents, given only SKILL.md, toured the
  real Phase 3 diff. Both produced valid tours on the first validator run (9 and 8 steps).
  Trial 1's critique drove the rules on base ref as a SHA, workspace root = git top level,
  `-uall`, generated files, the kind precedence and summary content. Trial 2's drove the
  rules on non-code files, design-choice moves, a narrower `risk`, description length and
  reporting test status. The plan asks for 3–5 real tasks; these were two runs on one
  change, so Phase 4 dogfooding on other projects is still needed.

## 2026-09-25: Phase 2 robustness implementation choices
- **Anchor search order.** Exact text within ±50 lines of the declared start, then a
  whitespace-insensitive match within ±50, then exact across the whole file, then
  whitespace-insensitive across the whole file. The nearest match wins, and ties go to the
  line above. A re-indented line near the declared spot beats an identical copy far away.
  A relocated step keeps its declared length.
- **Resolved on each visit, not live.** Steps are re-resolved on every `goto` (navigation,
  Alt+H, reload). Edits made while a step is shown are tracked by VS Code's own decoration
  range behavior until the next visit. Live re-resolution on each keystroke would make the
  spotlight jump while typing.
- **A stale step gets a dashed outline, not the spotlight.** Code outside it isn't dimmed,
  the gutter badge is grey, and the card and status bar show a warning. This follows the
  plan's "stale badge instead of wrong highlight".
- **A missing file keeps the tour going.** The step is marked `missing`, the previous
  step's highlight is cleared (Phase 1 left it on screen), and Next/Previous continue.
- **Tour tree lives in the Explorer** (`agentTour.tours`), not a new activity-bar
  container, so no icon asset is needed for the PoC. Clicking a step starts the tour there,
  or jumps if it's already playing. Invalid files are listed with their errors, and
  clicking one opens the file. Tooltips are untrusted Markdown with images neutralized.
- **Workspace Trust via `restrictedConfigurations`.** `agentTour.autoStart` and
  `agentTour.tourDirectory` are ignored when set by an untrusted workspace, so a cloned
  repo can't turn on auto-start or redirect tour loading. `dimOpacity` is already clamped.
- **Race fixed in `start()`.** It awaited `setContext` before claiming its navigation
  token, so a navigation during that gap (tree click, keybinding, the Phase 1 test) was
  overwritten by step 1. This was the intermittent Phase 1 test failure, and a
  deterministic regression test now covers it.
- **Late watcher events after deletion are removals.** Windows can deliver a change event
  after a file is deleted. The store used to record the missing file as an invalid tour, so
  the tree would list it. Loads now check that the file exists, deletes cancel pending
  debounced loads, and removing an invalid file fires a change event so the tree refreshes.
- **Watcher pattern is relative to the workspace folder** (`<folder>` + `<tourDirectory>/*.json`),
  not the tour directory, so it also covers a tour directory created after activation.
  This was made while chasing a one-off auto-start timeout (2 s exceeded, 1 in 20 runs,
  right after `store.reload()`). The old pattern passed the new regression tests too, so
  this change is **not proven** to fix that timeout. The test now reports whether the
  store saw the file when it times out, so the next occurrence can be diagnosed. Stability
  after all fixes: 0 failures in 20 consecutive full runs.

## 2026-09-25: Phase 1 core implementation choices
- **ajv as a runtime dependency, draft-07 schema.** `extension/schema/tour.schema.json` is
  canonical and is also contributed via `jsonValidation`, so editing a tour in VS Code gets
  completion and squiggles. Checks JSON Schema can't express (`end >= start`, id matches the
  file name, path safety beyond the pattern) live in `tourValidation.ts`, which the Phase 3
  validator can reuse.
- **The file name must equal `<id>.json`.** Lookup by id (URI handler, `agentTour.start`)
  then needs only one file read, and one file can't impersonate another tour's id.
  Duplicate ids across workspace folders: the first one wins and a warning is logged.
- **Invalid tours are kept with their errors, not dropped.** A watcher-seen invalid file
  raises a warning with "Show Errors" (unless autoStart is off), so an agent's broken tour
  is visible. Phase 2's TourTree can list them.
- **Only watcher events trigger auto-start.** Tours already on disk at activation never
  start or prompt on their own.
- **Auto-start "on" rules:** it never replaces a running tour without asking. It waits
  for 3 s with no keyboard or mouse input and no dirty edits in the active editor, for up
  to 30 s, then falls back to a prompt. A reload from disk doesn't make a document dirty,
  so an agent's writes don't count as user input.
- **A rewritten file for the playing tour reloads in place** at the same step (clamped).
  A deleted one stops the tour.
- **`find(id)` reads from disk,** so a start URI sent right after the agent writes the file
  works before the watcher's 250 ms debounce fires.
- **Test hook `snapshot().decorated`.** The VS Code API can't read decorations back, so the
  renderer tracks what it has set per visible editor. The tests assert cleanup against that.
- **Fixture renamed `spike-workspace` → `sample-workspace`;** the hardcoded tour became
  `.agent-tours/2026-09-25-rate-limiting.json` plus four invalid fixtures. `.gitignore` now
  ignores only the repo-root `/.agent-tours/`.

## 2026-09-25: Phase 0 spike implementation choices
- **Minimum VS Code 1.138.** `engines.vscode` is `^1.138.0`, matching the newest
  `@types/vscode` on npm. Integration tests are pinned to 1.138.0, the declared minimum.
  The team runs 1.139.
- **TypeScript 5.9, plain `tsc`, no bundler.** TypeScript 7 (the native port) is the npm
  `latest`, but 5.9 is the proven line for VS Code tooling. Bundling can wait until
  packaging.
- **`agentTour.dimMode` setting (`opacity | wash | off`).** This is the "flag" the plan
  asks for around opacity dimming, exposed as a setting so testers can switch to the
  fallback without a rebuild. `dimOpacity` is clamped to a number in [0.05, 1] before it
  is put into the CSS string, because workspace settings from an untrusted repo could
  otherwise inject CSS.
- **Card images neutralized.** Agent-written descriptions have `![` escaped, so a card can
  never fetch remote content, which keeps the "no network access" rule. Links still work,
  but only when clicked.
- **Cursor placed on a non-identifier position.** The card shares the hover widget with
  language hovers. The cursor goes to the first spot on the start line that touches no
  identifier, to reduce type and doc hovers stacking with the card. Manual check 6 in
  `phase0-spike.md` confirms whether this is enough.
- **Esc stops the tour only when nothing else claims it** (no hover, suggest, find,
  selection or snippet). This avoids stealing Esc from normal editing.
- **URI ids:** exactly one `id` parameter, matching the id regex; anything else is ignored.

## 2026-09-25: Repository root is `code-tour/`
The plan names the root `agent-tour/`. The working folder is `D:\Projects\code-tour`, so the
planned layout (`CLAUDE.md`, `docs/`, `extension/`, `skill/`) sits directly under it.
The extension ID stays `agent-tour.agent-tour`.
