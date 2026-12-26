#!/usr/bin/env node
// Run Obsidian's lint rules (eslint-plugin-obsidianmd), as the community directory's scan does, on src/.
// They cannot run in the project itself: typescript-eslint does not support the project's TypeScript 7.
// So this copies src/, tsconfig.json, manifest.json and LICENSE into a scratch folder with the lint project
// in scripts/obsidian-lint/ (its package.json, lockfile and eslint config), installs exactly what that
// lockfile names, with no install scripts, and lints with the plugin's recommended config.
// Exit code: 0 with no errors (warnings are reported), 1 with errors or with a lint project out of step.
//
//   node scripts/obsidian-lint.mjs [--keep]    --keep leaves the scratch folder, for a second look
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const root = resolve(import.meta.dirname, "..");
const lintProject = join(import.meta.dirname, "obsidian-lint");
const keep = process.argv.includes("--keep");
const npm = process.platform === "win32" ? "npm.cmd" : "npm";

// The lint type-checks src/ against these packages, so it must see the versions the plugin is built with.
const BUILT_AGAINST = ["obsidian", "@codemirror/state", "@codemirror/view"];

const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
const lockedVersion = (lockFile, name) => readJson(lockFile).packages[`node_modules/${name}`]?.version;

function outOfStep() {
  const pinned = readJson(join(lintProject, "package.json")).devDependencies;
  const problems = [];
  for (const name of BUILT_AGAINST) {
    const built = lockedVersion(join(root, "package-lock.json"), name);
    const linted = lockedVersion(join(lintProject, "package-lock.json"), name);
    if (pinned[name] !== built || linted !== built) problems.push(`${name} is ${built} in the plugin's lockfile, ${pinned[name]} in the lint project's package.json and ${linted} in its lockfile`);
  }
  return problems;
}

const problems = outOfStep();
if (problems.length) {
  console.error(`scripts/obsidian-lint/ is out of step with the plugin: ${problems.join("; ")}. See .agents/facts/testing.md.`);
  process.exit(1);
}

const dir = mkdtempSync(join(tmpdir(), "patchwork-obsidian-lint-"));
try {
  for (const f of ["src", "tsconfig.json", "manifest.json", "LICENSE"]) cpSync(join(root, f), join(dir, f), { recursive: true });
  for (const f of ["package.json", "package-lock.json", "eslint.config.mjs"]) cpSync(join(lintProject, f), join(dir, f));
  console.log(`Installing the lint tools in ${dir} …`);
  const install = spawnSync(npm, ["ci", "--ignore-scripts", "--loglevel=error", "--no-audit", "--no-fund"], { cwd: dir, stdio: "inherit" });
  if (install.status === 0) {
    const run = spawnSync(join(dir, "node_modules", ".bin", "eslint"), ["src"], { cwd: dir, stdio: "inherit" });
    process.exitCode = run.status ?? 1;
  } else {
    console.error("The lint tools did not install, so nothing was linted. If npm says package.json and the lockfile are not in sync, scripts/obsidian-lint/package.json was changed without its package-lock.json: regenerate it as .agents/facts/testing.md says.");
    process.exitCode = 1;
  }
} finally {
  if (keep) console.log(`Scratch folder kept: ${dir}`);
  else rmSync(dir, { recursive: true, force: true });
}
