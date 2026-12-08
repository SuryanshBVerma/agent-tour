#!/usr/bin/env node
// Installs the code-tour skill where Claude Code finds it. Plain node >= 18, no dependencies.
//
//   npx github:SuryanshBVerma/agent-tour                install for your user (~/.claude/skills)
//   npx github:SuryanshBVerma/agent-tour --project      install into ./.claude/skills
//   npx github:SuryanshBVerma/agent-tour uninstall      remove it again (same flags)
//
// --dir <skills folder> installs into any other skills folder. An existing code-tour folder
// is replaced only if it is this skill (its SKILL.md says `name: code-tour`).
import { cpSync, existsSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SKILL = "code-tour";
const here = dirname(fileURLToPath(import.meta.url));
const source = join(here, "..", "plugins", "code-tour", "skills", SKILL);
const version = JSON.parse(readFileSync(join(here, "..", "package.json"), "utf8")).version;
const MARKER = ".installed-by-agent-tour";

const USAGE = `Installs the code-tour skill (Agent Tour ${version}) for Claude Code.

usage: npx github:SuryanshBVerma/agent-tour [install|uninstall] [--project | --dir <skills folder>]

  install     (default) copy the skill into the skills folder
  uninstall   remove it from the skills folder
  --project   use ./.claude/skills in the current folder instead of ~/.claude/skills
  --dir       use another skills folder`;

function main(argv) {
  let command = "install";
  let dir;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "install" || arg === "uninstall") {
      command = arg;
    } else if (arg === "--project") {
      dir = join(process.cwd(), ".claude", "skills");
    } else if (arg === "--dir") {
      dir = argv[++i];
      if (!dir) return usage();
    } else if (arg === "--help" || arg === "-h") {
      console.log(USAGE);
      return 0;
    } else {
      return usage();
    }
  }
  const skillsDir = resolve(dir ?? join(homedir(), ".claude", "skills"));
  const target = join(skillsDir, SKILL);

  if (existsSync(target) && !isOurs(target)) {
    console.error(`${target} exists and is not the Agent Tour code-tour skill; leaving it alone.`);
    return 1;
  }

  if (command === "uninstall") {
    if (!existsSync(target)) {
      console.log(`Nothing to remove: ${target} does not exist.`);
      return 0;
    }
    rmSync(target, { recursive: true, force: true });
    console.log(`Removed ${target}`);
    return 0;
  }

  if (!existsSync(join(source, "SKILL.md"))) {
    console.error(`The skill is missing from this package (${source}).`);
    return 2;
  }
  // Copy next to the target first, then swap, so a failed copy never leaves half a skill.
  const staging = `${target}.installing-${process.pid}`;
  rmSync(staging, { recursive: true, force: true });
  cpSync(source, staging, { recursive: true });
  writeFileSync(join(staging, MARKER), `${version}\n`);
  const replaced = existsSync(target);
  rmSync(target, { recursive: true, force: true });
  renameSync(staging, target);

  console.log(`${replaced ? "Updated" : "Installed"} the code-tour skill ${version} in ${target}`);
  console.log("");
  console.log("Next:");
  console.log("  - Start a new Claude Code session; the skill loads automatically.");
  console.log('  - After a large change, or when you ask "give me a tour of what you changed", Claude');
  console.log("    writes a tour and opens it in VS Code, installing the Agent Tour extension if needed.");
  console.log("  - Needs VS Code and Node.js 18+ on this machine.");
  return 0;
}

/** True if `folder` is a copy of this skill (installed by us or copied by hand). */
function isOurs(folder) {
  if (existsSync(join(folder, MARKER))) return true;
  try {
    const skill = readFileSync(join(folder, "SKILL.md"), "utf8");
    return /^name:\s*code-tour\s*$/m.test(skill) && skill.includes("Agent Tour");
  } catch {
    // No SKILL.md: only an empty folder is safe to take over.
    try {
      return readdirSync(folder).length === 0;
    } catch {
      return false;
    }
  }
}

function usage() {
  console.error(USAGE);
  return 2;
}

process.exitCode = main(process.argv.slice(2));
