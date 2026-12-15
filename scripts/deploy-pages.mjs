import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const dist = resolve("dist");
const capture = (args) =>
  execFileSync("git", args, { encoding: "utf8" }).trim();
const run = (args, cwd = process.cwd()) =>
  execFileSync("git", args, { cwd, stdio: "inherit" });

// The build is committed on main too, so never nest a git repo inside dist.
rmSync(resolve(dist, ".git"), { recursive: true, force: true });

// GitHub Pages would otherwise run Jekyll over the built files.
writeFileSync(resolve(dist, ".nojekyll"), "");

const remote = capture(["remote", "get-url", "origin"]);
if (!remote) throw new Error("No origin remote is configured.");

// Publish from a temporary copy, keeping dist/ as a clean build artifact.
const work = mkdtempSync(join(tmpdir(), "sodo-pages-"));
try {
  for (const entry of readdirSync(dist)) {
    cpSync(join(dist, entry), join(work, entry), { recursive: true });
  }

  run(["init"], work);
  run(["checkout", "-B", "gh-pages"], work);
  run(["add", "-A"], work);
  run(
    [
      "commit",
      "--allow-empty",
      "-m",
      `Deploy sodo ${new Date().toISOString()}`,
    ],
    work,
  );
  run(["push", "--force", remote, "gh-pages"], work);
  console.log("Published dist to the gh-pages branch.");
} finally {
  rmSync(work, { recursive: true, force: true });
}
