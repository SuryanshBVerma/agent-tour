// Tests the skill installer (`npx github:SuryanshBVerma/agent-tour`). Runs with `node --test`.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const installer = join(here, "agent-tour.mjs");
const version = JSON.parse(readFileSync(join(here, "..", "package.json"), "utf8")).version;
let work;

before(() => { work = mkdtempSync(join(tmpdir(), "agent-tour-install-")); });
after(() => rmSync(work, { recursive: true, force: true }));

function run(args, cwd = work) {
  const result = spawnSync(process.execPath, [installer, ...args], { cwd, encoding: "utf8" });
  return { code: result.status, out: result.stdout + result.stderr };
}

describe("agent-tour installer", () => {
  it("installs the whole skill into --dir and updates it in place", () => {
    const skills = join(work, "skills-a");
    let { code, out } = run(["--dir", skills]);
    assert.equal(code, 0, out);
    assert.match(out, /Installed the code-tour skill/);
    const target = join(skills, "code-tour");
    for (const file of ["SKILL.md", "scripts/validate-tour.mjs", "scripts/open-tour.mjs", "schema/tour.schema.json"]) {
      assert.ok(existsSync(join(target, file)), file);
    }
    assert.equal(readFileSync(join(target, ".installed-by-agent-tour"), "utf8").trim(), version);

    writeFileSync(join(target, "stale.txt"), "old");
    ({ code, out } = run(["install", "--dir", skills]));
    assert.equal(code, 0, out);
    assert.match(out, /Updated/);
    assert.ok(!existsSync(join(target, "stale.txt")), "an update replaces the folder");
  });

  it("--project installs into ./.claude/skills", () => {
    const project = join(work, "project");
    mkdirSync(project);
    const { code, out } = run(["--project"], project);
    assert.equal(code, 0, out);
    assert.ok(existsSync(join(project, ".claude", "skills", "code-tour", "SKILL.md")));
  });

  it("uninstall removes it, and is quiet when nothing is there", () => {
    const skills = join(work, "skills-b");
    run(["--dir", skills]);
    let { code, out } = run(["uninstall", "--dir", skills]);
    assert.equal(code, 0, out);
    assert.ok(!existsSync(join(skills, "code-tour")));
    ({ code, out } = run(["uninstall", "--dir", skills]));
    assert.equal(code, 0, out);
    assert.match(out, /Nothing to remove/);
  });

  it("never replaces or removes a different skill named code-tour", () => {
    const skills = join(work, "skills-c");
    const other = join(skills, "code-tour");
    mkdirSync(other, { recursive: true });
    writeFileSync(join(other, "SKILL.md"), "---\nname: code-tour\ndescription: someone else's\n---\n");
    for (const args of [["--dir", skills], ["uninstall", "--dir", skills]]) {
      const { code, out } = run(args);
      assert.equal(code, 1, out);
      assert.match(out, /leaving it alone/);
    }
    assert.match(readFileSync(join(other, "SKILL.md"), "utf8"), /someone else's/);
  });

  it("prints usage and exits 2 on unknown arguments", () => {
    for (const args of [["--bogus"], ["--dir"], ["publish"]]) {
      assert.equal(run(args).code, 2);
    }
  });
});
