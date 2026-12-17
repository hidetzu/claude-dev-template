#!/usr/bin/env node
// Copy the role launcher into ~/.claude/roles (or $CLAUDE_CONFIG_DIR/roles).
//   node user-roles/install.mjs [--force]
// An edited roles.md is kept. --force replaces it.
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const to = join(process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude"), "roles");
mkdirSync(to, { recursive: true });
for (const file of ["start-role.mjs", "checkout.mjs", "repos.mjs", "roles.md"]) {
  const from = fileURLToPath(new URL(file, import.meta.url));
  const dest = join(to, file);
  if (file === "roles.md" && existsSync(dest) && !process.argv.includes("--force")
      && readFileSync(dest, "utf8") !== readFileSync(from, "utf8")) {
    console.log(`kept    ${dest} (it differs; --force replaces it)`);
    continue;
  }
  copyFileSync(from, dest);
  console.log(`copied  ${dest}`);
}
