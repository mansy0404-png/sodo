import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

const dist = resolve("dist");
const capture = (args) =>
  execFileSync("git", args, { encoding: "utf8" }).trim();
const run = (args, cwd = process.cwd()) =>
  execFileSync("git", args, { cwd, stdio: "inherit" });

// GitHub Pages would otherwise run Jekyll over the built files.
writeFileSync(resolve(dist, ".nojekyll"), "");

const remote = capture(["remote", "get-url", "origin"]);
if (!remote) throw new Error("No origin remote is configured.");

run(["init"], dist);
run(["checkout", "-B", "gh-pages"], dist);
run(["add", "-A"], dist);
run(
  [
    "commit",
    "--allow-empty",
    "-m",
    `Deploy sodo ${new Date().toISOString()}`,
  ],
  dist,
);
run(["push", "--force", remote, "gh-pages"], dist);

console.log("Published dist to the gh-pages branch.");
