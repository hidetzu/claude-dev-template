#!/usr/bin/env node
// Start one resident role session in this terminal. Open one tab or pane per role.
//
//   node ~/.claude/roles/start-role.mjs <pm|dispatcher|reviewer> [claude|codex] [--project NAME] [--base BRANCH] [--dry-run]
//
// --project names the sessions, for two repositories whose directories share a name. It is kept in the
// repository's local git config, so it is given once. Without it the directory name is used.
//
// Run it inside the repository to work on. No file tracked by that repository is changed.
// What each role does is owned by roles.md next to this script. The first prompt only points there.
// pm and dispatcher get a worktree on their own branch, kept as it is between starts.
// reviewer gets a detached worktree, moved to the latest default branch on every start.
import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const die = (why) => { process.stderr.write(`start-role: ${why}\n`); process.exit(1); };
const argv = process.argv.slice(2);
const usage = "usage: node start-role.mjs <pm|dispatcher|reviewer> [claude|codex] [--project NAME] [--base BRANCH] [--dry-run]";
const dry = argv.includes("--dry-run");
const rest = argv.filter((a) => a !== "--dry-run");
const take = (flag) => {
  const at = rest.indexOf(flag);
  if (at < 0) return "";
  const [, value] = rest.splice(at, 2);
  return value && !value.startsWith("--") ? value : die(usage);
};
const base = take("--base");
const given = take("--project");
const [role, engine = "claude", ...extra] = rest;
if (!["pm", "dispatcher", "reviewer"].includes(role) || !["claude", "codex"].includes(engine) || extra.length) {
  die(usage);
}

const git = (cwd, ...args) => {
  try {
    return execFileSync("git", ["-C", cwd, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  } catch (e) {
    return die(`git ${args.join(" ")} failed: ${String(e.stderr ?? e.message).trim()}`);
  }
};
const repo = dirname(git(process.cwd(), "rev-parse", "--path-format=absolute", "--git-common-dir"));
let head = "";
try {
  head = execFileSync("git", ["-C", repo, "symbolic-ref", "--short", "refs/remotes/origin/HEAD"],
    { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim().replace(/^origin\//, "");
} catch { /* not set in this clone */ }
const branch = base || head || die("the default branch is unknown. Pass --base BRANCH, or run: git remote set-head origin -a");
const unsafe = /[^\p{L}\p{M}\p{N}_.-]/gu;
if (given && given.search(unsafe) >= 0) die("--project takes letters, digits, _ . and - only");
let kept = "";
try {
  kept = execFileSync("git", ["-C", repo, "config", "--local", "--get", "roles.project"],
    { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
} catch { /* never given for this repository */ }
const project = (given || kept || basename(repo)).replace(unsafe, "-");
const name = `${project}-${role}`;
const wt = join(repo, ".claude", "worktrees", role);

// On Windows this goes through cmd.exe, so nothing in it may close the quotes or expand a variable.
const rules = join(dirname(fileURLToPath(import.meta.url)), "roles.md").replaceAll("\\", "/");
if (!existsSync(rules)) die(`${rules} is missing. Run install.mjs again`);
if (/["%]/.test(rules + project)) die("the path or the repository name holds a quote or a percent sign");
const peers = `The other sessions are named ${project}-pm, ${project}-dispatcher and ${project}-reviewer.`;
const prompt = `You are the ${role} session, named ${name}. Read the file ${rules} and act only as that role. ${peers} `
  + (role === "reviewer"
    ? "Wait until you are asked to review a PR."
    : "Read your handoff state if there is one, report the current state in three lines, then wait.");

const args = engine === "claude" ? ["-n", name, prompt]
  : role === "reviewer" ? ["--sandbox", "read-only", prompt]
  : [prompt];

if (dry) {
  console.log(`worktree: ${wt} (${role === "reviewer" ? `detached at origin/${branch}` : `branch worktree-${role}`})`);
  console.log(`command:  ${engine} ${args.map((a) => JSON.stringify(a)).join(" ")}`);
  process.exit(0);
}

git(repo, "fetch", "--quiet", "--prune", "origin");
if (given) git(repo, "config", "--local", "roles.project", given);
// Keep the worktrees out of git status without touching the repository's .gitignore.
const info = join(git(repo, "rev-parse", "--path-format=absolute", "--git-common-dir"), "info");
const exclude = join(info, "exclude");
const ignored = existsSync(exclude) ? readFileSync(exclude, "utf8") : "";
if (!ignored.split(/\r?\n/).includes(".claude/worktrees/")) {
  mkdirSync(info, { recursive: true });
  appendFileSync(exclude, `${ignored && !ignored.endsWith("\n") ? "\n" : ""}.claude/worktrees/\n`);
}
if (!existsSync(wt)) {
  const has = git(repo, "branch", "--list", `worktree-${role}`) !== "";
  if (role === "reviewer") git(repo, "worktree", "add", "--quiet", "--detach", wt, `origin/${branch}`);
  else if (has) git(repo, "worktree", "add", "--quiet", wt, `worktree-${role}`);
  else git(repo, "worktree", "add", "--quiet", "-b", `worktree-${role}`, wt, `origin/${branch}`);
} else if (role === "reviewer") {
  if (git(wt, "status", "--porcelain") !== "") die(`${wt} has changes. Look at them first`);
  git(wt, "switch", "--quiet", "--detach", `origin/${branch}`);
}

// Started from inside a Claude Code session, the new one would otherwise count as its child.
const env = { ...process.env };
for (const key of ["CLAUDECODE", "CLAUDE_CODE_CHILD_SESSION", "CLAUDE_CODE_SESSION_ID", "CLAUDE_CODE_ENTRYPOINT",
  "CLAUDE_CODE_MESSAGING_SOCKET", "CLAUDE_CODE_MESSAGING_TOKEN", "CLAUDE_PROJECT_DIR"]) delete env[key];

const options = { cwd: wt, env, stdio: "inherit" };
// Windows installs may be .cmd shims, which Node only runs through a shell.
const run = process.platform === "win32"
  ? spawnSync([engine, ...args.map((a) => `"${a}"`)].join(" "), { ...options, shell: true })
  : spawnSync(engine, args, options);
if (run.error) die(`could not start ${engine}: ${run.error.message}`);
process.exit(run.status ?? 1);
