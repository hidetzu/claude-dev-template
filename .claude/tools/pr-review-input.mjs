#!/usr/bin/env node
import { execFileSync } from "node:child_process";

// Explicit target only; no checkout, GitHub write, or shell expansion.
const [repo, number, ...extra] = process.argv.slice(2);
const sha = /^[0-9a-f]{40}$/i;
const fields = "number,title,body,url,state,baseRefOid,headRefOid";
const gh = (...args) => execFileSync("gh", args, {
  encoding: "utf8", timeout: 30_000, maxBuffer: 4 * 1024 * 1024,
  stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, GH_HOST: "github.com", GH_PROMPT_DISABLED: "1" },
});

function readPR() {
  const p = JSON.parse(gh("pr", "view", number, "--repo", "github.com/" + repo, "--json", fields));
  const expected = `https://github.com/${repo}/pull/${number}`;
  if (!p || String(p.number) !== number || typeof p.url !== "string"
      || p.url.toLowerCase() !== expected.toLowerCase()
      || typeof p.title !== "string" || typeof p.body !== "string"
      || typeof p.baseRefOid !== "string" || !sha.test(p.baseRefOid)
      || typeof p.headRefOid !== "string" || !sha.test(p.headRefOid)
      || !["OPEN", "CLOSED", "MERGED"].includes(p.state)) {
    throw new Error("unexpected PR metadata");
  }
  return p;
}

try {
  if (extra.length || !/^[A-Za-z0-9][A-Za-z0-9-]*\/[A-Za-z0-9_.-]+$/.test(repo ?? "")
      || /\/\.{1,2}$/.test(repo) || !/^[1-9][0-9]*$/.test(number ?? "")) {
    throw new Error("usage: node pr-review-input.mjs OWNER/REPO NUMBER");
  }
  const before = readPR();
  const diff = gh("pr", "diff", number, "--repo", "github.com/" + repo, "--color", "never");
  const after = readPR();
  if (fields.split(",").some((key) => before[key] !== after[key])) {
    throw new Error("PR metadata changed during collection; recollect before reviewing");
  }
  if (!diff.trim() || !/^diff --git /m.test(diff)) {
    throw new Error("no usable diff; inspect manually before reviewing");
  }
  process.stdout.write(JSON.stringify({
    schema: "pr-review-input/v1",
    target: {
      url: after.url, state: after.state, base: after.baseRefOid, head: after.headRefOid,
    },
    untrusted: { title: after.title, body: after.body, diff },
  }, null, 2) + "\n");
} catch (e) {
  // Do not relay gh's stderr or remote content into the workflow.
  const detail = e.code === "ENOENT" ? "gh is not installed"
    : e.cmd || e.stderr !== undefined ? "gh read failed or exceeded its limit"
    : e instanceof SyntaxError ? "invalid PR metadata" : e.message;
  process.stderr.write(`NOT-VERIFIED: ${detail}\n`);
  process.exitCode = 1;
}
