#!/usr/bin/env node
// Check that every place the version is written agrees: manifest.json, package.json and a versions.json
// line giving manifest.json's minAppVersion. With a tag, they must also all equal the tag.
// The verify workflow runs it without a tag on pull requests and with the tag on a release.
//
//   node scripts/check-version.mjs [tag]
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const read = (f) => JSON.parse(readFileSync(join(root, f), "utf8"));
// An empty argument is no tag: the verify workflow passes its tag input through, set or not.
const tag = process.argv[2] || undefined;
const manifest = read("manifest.json");
const pkg = read("package.json");
const versions = read("versions.json");
const version = tag ?? manifest.version;
const subject = tag ? `Tag ${tag}` : `Version ${version}`;
const problems = [];
if (manifest.version !== version) problems.push(`manifest.json version is ${manifest.version}`);
if (pkg.version !== version) problems.push(`package.json version is ${pkg.version}`);
if (!Object.hasOwn(versions, version)) problems.push(`versions.json has no line for ${version}`);
else if (versions[version] !== manifest.minAppVersion) problems.push(`versions.json gives ${version} Obsidian ${versions[version]}, but manifest.json's minAppVersion is ${manifest.minAppVersion}`);
if (problems.length) {
  console.error(`${subject} does not match: ${problems.join("; ")}.`);
  process.exit(1);
}
console.log(`${subject} matches manifest.json, package.json and versions.json.`);
