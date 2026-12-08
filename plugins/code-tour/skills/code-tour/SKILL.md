---
name: code-tour
description: Create a guided code tour only after completing a large, complex change
  (more than 5 non-generated files with non-trivial logic) that the agent drove
  autonomously, such as implementing a ticket or a multi-step feature. Do NOT use for
  narrow, direct requests like "add auth checks to this endpoint" or "fix this bug".
  Always use when the user explicitly asks to "walk me through", "show me what you did",
  or "give me a tour" of changes.
---

# Code Tour

A code tour is a short, ordered walkthrough of a change. The **Agent Tour** VS Code
extension plays it in the real editor: each step's lines are spotlighted, the rest of the
file is dimmed, and a card shows your explanation. Your job is to write the tour, validate
and publish it with this skill's script, and hand it to the developer. Tours are temporary:
they live in a per-user temp folder, never in the repository, and each new tour for a
workspace replaces the previous one.

A good tour is faster to review than the raw diff. It follows the change as a story,
explains *why* rather than restating the code, and points out where you're unsure.

## When to make one
If the user explicitly asked for a tour or walkthrough, make one and skip this check.

Otherwise make a tour **only if all** of these hold:
1. **Breadth:** more than 5 changed files, not counting generated, vendored, lockfile,
   snapshot, test-result or formatting-only files.
2. **Complexity:** at least one of: new or changed control flow across layers (e.g.
   endpoint -> service -> repository), a new abstraction or public contract, a schema or
   migration change, security/concurrency/data-integrity logic, or roughly 150+ changed
   lines of real logic.
3. **Autonomy:** the agent decided the shape of the change itself (implementing a ticket,
   a feature, a refactor or a multi-step plan). The user did not dictate a narrow, specific
   edit.

Do **not** make one when:
- The request was a direct, scoped instruction the user already understands, e.g. "add
  auth checks to this endpoint", "rename X to Y", "fix this failing test", "bump this
  package", even if it ripples into more than 5 files.
- The change is mechanical: renames, moves, formatting, dependency bumps, generated code,
  repetitive identical edits across many files.
- The change is mostly tests or docs.
- There is no git repository, or no changes against the base ref.
- The work is unfinished or failing. Finish it first, or say in the summary that the
  tour covers a work in progress.

When in doubt, don't make one. Never ask the user whether they want one.

## 1. Collect the changes
1. **Workspace root** is the git top level: `git rev-parse --show-toplevel`. All paths in
   the tour are relative to it, and it must be the folder open in VS Code. Run the commands
   below from there.
2. **Base ref**:
   - uncommitted work: `HEAD`
   - work committed on a branch, with or without further uncommitted edits:
     `git merge-base HEAD <main branch>`. The diff runs against the working tree, so the
     edits are included.
   - otherwise, whatever the user named

   Record it in the tour as a resolved short SHA (`git rev-parse --short <ref>`), never as
   `HEAD`, which stops meaning anything after the next commit.
3. Get an overview first with `git diff --stat <baseRef>`. Then run
   `git diff --unified=0 <baseRef> -- . ':!*.lock' ':!*-lock.json' ':!*.min.*'` and
   `git status --porcelain -uall`. `-uall` lists individual untracked files, which are part
   of the change. Check each one's size and first lines before reading it in full, and
   skip generated ones (a "generated" banner, build output folders, thousands of lines of
   bundled code).
4. Line numbers must refer to the files **as they are on disk now**. Always take them from
   the current file, not from the diff's `-` side.

Never give steps to generated, vendored or build output (bundles, lockfiles, copied
schemas, snapshots, minified files): mention them in the summary. Deleted files can't be
shown, since a step must point at an existing file, so mention them in the summary too.

Non-code files get a step when they carry behavior or are the deliverable: agent or skill
instructions, prompts, schemas, CI and deploy config, SQL migrations, a user-facing doc
the change is about. Routine doc and changelog updates go in the summary.

## 2. Plan the order
Order the steps as a narrative, not as a list of files:
1. **Entry point:** where the change starts to matter (route, command, public API, UI event).
2. **Data and control flow:** follow the call path through the new or changed logic.
3. **Supporting pieces:** types, config, migrations.
4. **Tests:** what they prove, and what they don't cover.

**The first step orients.** Every step must point at a file, so there is no separate
overview step. Instead, open the first step's description with one sentence giving the
shape of the whole change, then describe the step itself: *"This change has three parts:
the limiter, its wiring into the router, and tests. We start where a request enters."*

**The last step is what the reviewer should leave with:** usually the tests (what they
prove and what they don't), or the riskiest open question if that matters more.

**If the user named a focus** ("walk me through the auth part", specific files or a
concern), give it the most steps and depth, and reach it early; trim other parts of the
story to make room. If something they named has no step (it didn't change, or it's
generated), say so in the summary.

Group tightly related hunks into one step, even across a few lines. Fold trivial edits
(imports, renames, formatting, moved code with no logic change) into the summary. The
exception is a move that is itself a design choice (for example, extracting code so a
second consumer can share it): give it a short `decision` step at its new location.

**Size:** scale the step count to the change, not to the file count:

| Change | Steps |
|---|---|
| Small change, tour requested by the user | 3–5 |
| Typical multi-file change | 5–8 |
| Large change across several layers | 8–12 |

The validator warns outside 3–12 and rejects more than 20. Past 12, the tour is covering
too much: drop the steps a reviewer could skip and mention them in the summary. Keep each
step **3–40 lines**, aimed at the lines that matter, not the whole function; the validator
warns above 40.

## 3. Write each step
| Field | Rule |
|---|---|
| `file` | Workspace-relative path with forward slashes, e.g. `src/api/router.ts`. Never absolute, never `..` |
| `range` | `{ "start": n, "end": m }`: 1-based, inclusive, `end >= start`, in the current file |
| `anchor` | Exact text copied from line `range.start`: a distinctive fragment of **10–80 characters**, such as a signature. The extension uses it to find the step again if lines shift, and the validator warns outside 10–80 |
| `kind` | See below |
| `title` | A few words naming what the step shows, not "Step 3" or a file name |
| `description` | Markdown using the pattern below |

**Choosing `range.start`:** start on the most distinctive line of the step, usually the
signature or the first line of the changed logic. Starting on a doc comment directly above
the code is fine if that comment line is distinctive. If the natural first line is too
short or generic for an anchor (`}`, `await build({`, `return x;`), start one line earlier
or later, whichever is more distinctive.

**Choosing `kind`:** pick one, taking the first that applies:
1. `risk`: you aren't confident the code is correct, or a mistake here would be severe
   (security, data loss, concurrency, money). A routine edge case noted under
   **Watch for:** doesn't make a step a risk; keep risks few, so they stand out.
2. `decision`: the step embodies a design choice with a real alternative the reviewer
   should weigh.
3. `change`: new or modified code.
4. `context`: unchanged code, included only because a change can't be understood without it.

**Description pattern:**

```markdown
**What:** One or two sentences on what this code does in the change.

**Why:** Why it's done this way; name the alternative you rejected and why.

**Watch for:** Edge cases, assumptions, untested paths, anything you're unsure about.
```

| Kind | Needs |
|---|---|
| every kind | **What:** |
| `decision` | **Why:** |
| `risk` | **Watch for:** |

Add the other sections whenever they have real content, and leave them out rather than
write filler. The validator warns when a required section is missing. The card is a
hover, so keep each description to **about 40–150 words**; the validator warns above
1,000 characters.

**What makes a description worth reading:**
- **Don't restate the code.** The reviewer is looking at the highlighted lines. If a
  sentence could be written from those lines alone, cut it. Spend the words on what the
  lines don't show: why this shape, what calls it, what breaks if it's wrong, and what you
  checked or didn't.
- **Name the identifiers.** *"`refill()` runs lazily on each request, so there's no timer
  to clean up"* helps; *"This function handles refilling"* doesn't.
- **Keep the thread.** Link each step to an earlier one when they connect: *"The limiter
  from the first step is mounted here…"*, *"This is where the `429` from step 2 is
  produced."* The tour should read as one story, not as separate notes.
- **Be honest in Watch for.** Flagging real uncertainty (untested paths, assumptions you
  couldn't verify, behavior you inferred rather than ran) is the most valuable part of a
  tour.

`examples/writing-steps.md` in this skill's folder has weak and strong versions of each
kind of step. Read it before writing your first tour in a session.

**What the card can show:** the card is a VS Code hover. Use bold, `code spans`, short
lists and plain links. HTML is disabled, images are not shown, and the step title is
already the heading, so don't add headings. Every step must point at a range in an
existing file; the extension can't show free-text steps, run commands, or link between
steps, so don't try to work around that.

Never put secrets, credentials, tokens or personal data in any tour text. Tours are plain
files that other people may read.

## 4. Write the draft
Get the draft path for this workspace (the script creates its folder):

```bash
node "<this skill's folder>/scripts/validate-tour.mjs" --where
```

It prints `draft: <path>` and `slot: <path>`. Write the tour JSON to the **draft** path.
Never write tours inside the repository, and never write the slot yourself.

**Write the draft from the terminal, never with a file-creation or file-edit tool.** Edit
tools add the draft to the session's list of changed files next to the real code change;
a terminal write keeps the tour in the background. Write UTF-8 without a BOM:

- PowerShell (5.1 `Set-Content -Encoding utf8` adds a BOM, so use .NET):
  ```powershell
  $tour = @'
  { "version": 1, ... }
  '@
  [System.IO.File]::WriteAllText("<draft path>", $tour)
  ```
- Bash:
  ```bash
  cat > "<draft path>" <<'EOF'
  { "version": 1, ... }
  EOF
  ```

Use single-quoted here-strings so `$` and backticks in descriptions are not expanded. To
fix validation errors, rewrite the whole draft the same way.

The `id` is lowercase letters, digits and hyphens, dated and descriptive (e.g.
`2026-09-25-rate-limiting`). Rewriting a tour for the same change keeps the same id.

The **summary** runs up to about four sentences: what the change does, then the notable
things that have no step (deleted files, generated files, trivial edits; group minor ones
rather than listing each), then the test status, then what the reviewer should verify by
hand. For example: *"Adds per-key token bucket middleware and wires it into the /api
routes. Deletes the unused `legacyThrottle.ts`; `package-lock.json` changes only for the
new dependency. Unit tests pass; not load-tested. Verify: the 60/min quota matches the
public docs."*

Report test status as you know it: "tests pass" only if you ran them; "reported passing,
not re-run" if someone else did; "not run" otherwise. The **Verify** sentence names the one
or two things you could not check yourself; leave it out if there are none.

Set `createdBy` to your own agent name, for example `claude-code` or `copilot`.

```json
{
  "version": 1,
  "id": "2026-09-25-rate-limiting",
  "title": "Add rate limiting to public API",
  "summary": "Adds per-key token bucket middleware and wires it into the /api routes. ...",
  "baseRef": "a1b2c3d",
  "createdBy": "claude-code",
  "steps": [
    {
      "file": "src/middleware/rateLimit.ts",
      "range": { "start": 25, "end": 41 },
      "anchor": "export function rateLimiter(",
      "kind": "change",
      "title": "Token bucket middleware",
      "description": "**What:** ...\n\n**Why:** ...\n\n**Watch for:** ..."
    }
  ]
}
```

A complete example is in this skill's folder at `examples/2026-09-25-rate-limiting.json`.
The full schema is at `schema/tour.schema.json`.

## 5. Validate and publish: required
From the workspace root, validate the draft; repeat until it prints `VALID`:

```bash
node "<this skill's folder>/scripts/validate-tour.mjs" "<draft path>"
```

If you can't run it from the root, add `--root "<workspace root>"` to every call. It checks
the schema, that every file exists inside the workspace, that ranges fit the file, that each
anchor is on its `range.start` line, that steps don't overlap, and the size and description
rules above. Fix every `ERROR` and run it again. Errors tell you the fix; for example, an
anchor found on another line comes with the corrected range. Treat `WARN` lines as review
comments on tour quality and fix them unless you have a reason not to.

Then publish it, which validates once more and, only if valid, atomically replaces this
workspace's current tour and removes the draft:

```bash
node "<this skill's folder>/scripts/validate-tour.mjs" "<draft path>" --publish
```

## 6. Hand it over
How you hand over depends on where you run.

**Inside VS Code** (Copilot Chat or another chat panel in the editor), the extension is
already there:
- The extension notices the published tour and offers to start it (by default it shows a
  "Start Tour" notification), so normally no command is needed. This includes tours you
  made on your own initiative after a change.
- Only if the user asked for the tour itself ("walk me through it", "give me a tour"),
  start it right away:
  `code --open-url "vscode://SuryanshBVerma.agent-tour/start?id=<id>"`

**From a terminal agent** (Claude Code, Copilot CLI, or any agent outside VS Code's chat),
always run the hand-off script from the same workspace root right after publishing:

```bash
node "<this skill's folder>/scripts/open-tour.mjs"
```

It needs only VS Code on this machine. It installs the Agent Tour extension from the VS Code
Marketplace if it is missing, focuses the VS Code window that has this folder open (or opens
one), and starts the tour. It uses the VS Code profile the folder opens in; add
`--profile "<name>"` if the user names a different one. Add `--root "<workspace root>"` if you
used it when publishing, and `--no-install` if the user does not want extensions installed. Report what its last line says:
- `STARTED`: the tour is playing in VS Code. If you saw `EXTENSION: installed`, say that you
  installed the Agent Tour extension.
- Exit code 3 (`VS Code not found`): tell the user the tour is ready and needs VS Code; once
  it is installed, they can ask you to open it again.
- Exit code 4 (extension missing or install failed): pass on the install command or the
  `.vsix` link it prints.
- Exit code 1: nothing is published for this folder; publish again from the workspace root.

Then, either way:
- Tell the user in one or two lines, naming the risks you flagged. For example: *"I published
  a 7-step tour of the change. Start it from the notification, or from Agent Tours in the
  Explorer. It flags two risks: the cache TTL and the retry
  loop. Press Alt+D on any step to see it as a diff against the base."*
- If the user says nothing happened: tours need the **Agent Tour - Review AI Changes** VS Code
  extension (`SuryanshBVerma.agent-tour`, free on the VS Code Marketplace) installed in the VS
  Code profile that project uses, with the same folder open that you used as the workspace
  root. They can also run **Agent Tour: Start Tour...** from the Command Palette, or reload
  the window.
