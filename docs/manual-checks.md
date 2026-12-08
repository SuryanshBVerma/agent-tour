# Manual Checks: Phase 2

These are visual and interactive checks the automated tests can't make. Run the extension with
F5 → **Run Agent Tour (sample workspace)**. The Phase 0 checks are in `phase0-spike.md`.

| # | Check | How | Result |
|---|---|---|---|
| 1 | Agent Tours view appears in the Explorer, listing the sample tour and 4 invalid files | Open the Explorer | |
| 2 | Clicking a step starts the tour at that step; clicking another jumps | Click step 4, then step 2 | |
| 3 | Current step is marked and selected in the tree while the tour plays | Use Alt+] with the view open | |
| 4 | Invalid files show their errors on hover and open on click | Hover and click `invalid-schema.json` | |
| 5 | Relocated step: card says "moved N lines", and the highlight lands on the right code | Add 3 blank lines at the top of `rateLimit.ts`, then start the tour | |
| 6 | Stale step: dashed outline, grey badge, no dimming, warning in the card and status bar | Rename `rateLimiter(` to `limiter(` in `rateLimit.ts`, then start the tour | |
| 7 | Missing file: warning message, no highlight left behind, Next continues | Temporarily rename `src/router.ts`, then step to step 4 | |
| 8 | Untrusted workspace: `"agentTour.autoStart": "on"` in workspace settings is ignored | Open the sample workspace in Restricted Mode, add the setting, then write a tour file | |

Revert the fixture edits from checks 5–7 afterwards (`git checkout -- extension/test/fixtures`).

## v0.1.0 additions

| # | Check | How | Result |
|---|---|---|---|
| 9 | Kind badge in the card is colored (green change, blue context, amber decision, red risk) | Set `agentTour.cardStyle` to `"hover"`, step through all 4 kinds, light and dark theme | |
| 10 | Inline card appears above the step and stays open when clicking elsewhere | Default settings; click around the file | |
| 11 | Inline card title bar ‹ › × work; Alt+H re-opens a collapsed card | Collapse the card, press Alt+H | |
| 12 | Nothing is written into the repository | Publish a tour, run `git status` in the project | |
| 13 | A new tour replaces the previous one | Ask the agent for two tours in a row; Agent Tours lists one | |

## v0.1.2 additions (diff view)
Run these in a real Git repository (the sample workspace is not one), with a tour whose
`baseRef` is a commit behind the working tree.

| # | Check | How | Result |
|---|---|---|---|
| 14 | Alt+D opens a two-column diff of the step against `baseRef` | Start a tour, press Alt+D | |
| 15 | The modified (right) side is spotlighted and the step card behaves as usual | Look at the right column and the card | |
| 16 | The status-bar diff icon reflects the state, and clicking it toggles | Toggle on and off from the status bar | |
| 17 | Diff mode is sticky across Next/Previous and off by default | Step forward twice without pressing Alt+D again | |
| 18 | Alt+D again, or Stop, returns to the spotlighted editor with no decorations left | Toggle off, then stop | |
| 19 | An added file (no version at `baseRef`) falls back to the editor with one notice | Tour a newly added file, press Alt+D | |
| 20 | A non-repository workspace falls back with one notice and stays navigable | Open a folder that is not a Git repo, press Alt+D | |

## v0.2 additions (Marketplace install, bundled skill, plugin)

| # | Check | How | Result |
|---|---|---|---|
| 21 | The Marketplace install brings the skill: `code-tour` is listed in Copilot's **Configure Skills** | Install from the Marketplace in a clean profile with no manual skill copies | |
| 22 | Copilot uses the bundled skill end to end (validator runs from the extension's folder, tour publishes and starts) | Ask Copilot Chat "give me a tour of what you changed" after a multi-file change | |
| 23 | The Copilot CLI plugin installs and its skill runs | `copilot plugin marketplace add SuryanshBVerma/agent-tour`, `copilot plugin install code-tour@agent-tour`, then ask for a tour | |

## v0.2.2 additions (terminal agents open VS Code)

Run each from Claude Code in a plain terminal (not VS Code's), with the skill installed by
`npx github:SuryanshBVerma/agent-tour` (check 31), after asking for a tour of a project. Note the start-up time where relevant.

| # | Check | How | Result |
|---|---|---|---|
| 24 | VS Code closed: a window opens on the project and the tour starts | Quit VS Code, ask for a tour | |
| 25 | A window already open on the project is focused and the tour starts there | Open the project in VS Code, switch back to the terminal, ask for a tour | |
| 26 | VS Code open on another folder only: a new window opens on the project and the tour starts in it, not in the other window | Open a different folder, ask for a tour | Pass 2026-12-07 (script run by hand, VS Code 1.149, Windows, `--profile Trivium`): new window, link received about 2 s after launch, tour started |
| 27 | Extension missing: it is installed, then the tour starts without a reload | Uninstall Agent Tour, ask for a tour | |
| 28 | `--no-install` with the extension missing prints the install command and opens nothing | Uninstall Agent Tour, ask for a tour "without installing anything" | |
| 29 | A project that opens in a non-default profile is checked and opened in that profile, without installing into Default | Associate the project with a profile, keep the extension only there, ask for a tour | |
| 30 | Claude Code inside VS Code's integrated terminal: the tour starts in that same window | Run `claude` in the project's integrated terminal, ask for a tour | |
| 31 | `npx github:SuryanshBVerma/agent-tour` installs the skill and a new Claude Code session lists it | Run it, start `claude`, run `/skills` or ask for a tour | |
