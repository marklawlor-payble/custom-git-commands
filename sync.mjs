#!/usr/bin/env node
import "zx/globals";
import prompts from "prompts";
import { promisify } from "util";
import { exec as execCallback } from "child_process";

const exec = promisify(execCallback);

// Get all local branches with their upstreams
async function getLocalBranchesWithUpstream() {
  try {
    const { stdout } = await exec("git for-each-ref --format='%(refname:short) %(upstream:short)' refs/heads");
    return stdout
      .split(/\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line) => {
        const [branch, ...upstreamParts] = line.split(/\s+/);
        const upstream = upstreamParts.join(" ").trim();
        return { branch, upstream };
      });
  } catch (e) {
    onError(e);
    process.exit(1);
  }

// Get ahead/behind counts for a branch vs its upstream
async function getAheadBehind(branch, upstream) {
  try {
    const { stdout } = await exec(`git rev-list --left-right --count ${branch}...${upstream}`);
    const parts = stdout.trim().split(/\s+/);
    if (parts.length >= 2) {
      const ahead = parseInt(parts[0], 10) || 0;
      const behind = parseInt(parts[1], 10) || 0;
      return { ahead, behind };
    }
  } catch (err) {
    // upstream may not exist on remote; treat as no upstream
  }
  return { ahead: 0, behind: 0 };
}

// Push a branch to its upstream, optionally with force
async function pushBranchToUpstream(branch, upstream, force = false) {
  const parts = upstream.split("/");
  const remote = parts.shift();
  const upstreamBranch = parts.join("/") || branch;
  try {
    console.log(`\nPushing ${branch} -> ${remote}/${upstreamBranch}${force ? ' (force)' : ''}`);
    if (force) {
      await $`git push ${remote} ${branch}:${upstreamBranch} --force-with-lease`;
    } else {
      await $`git push ${remote} ${branch}:${upstreamBranch}`;
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

async function main() {
  try {
    const all = await getLocalBranchesWithUpstream();
    const candidates = [];
    for (const { branch, upstream } of all) {
      if (!upstream) continue;
      if (branch === "develop") continue; // exclude develop from sync
      const rel = await getAheadBehind(branch, upstream);
      if (rel.ahead > 0) {
        const forceRequired = rel.behind > 0;
        candidates.push({ branch, upstream, ahead: rel.ahead, behind: rel.behind, forceRequired });
      }
    }
    if (candidates.length === 0) {
      console.log("No local branches are ahead of their upstreams. Nothing to push.");
      process.exit(0);
    }
    console.log("The following branches are ahead of their upstream:");
    for (const c of candidates) {
      console.log(`- ${c.branch} (ahead ${c.ahead}, behind ${c.behind}) -> ${c.upstream}${c.forceRequired ? ' [force required]' : ''}`);
    }
    // Ask which branches to push (multiselect, all selected by default)
    const choices = candidates.map((c) => ({
      title: `${c.branch} (ahead ${c.ahead}, behind ${c.behind}) -> ${c.upstream}${c.forceRequired ? ' [force required]' : ''}`,
      value: c.branch,
      selected: true,
    }));
    const { selected } = await prompts({
      type: 'multiselect',
      name: 'selected',
      message: 'Select branches to push',
      choices,
      instructions: false,
      hint: 'Space to select, a to toggle all, enter to confirm',
    });
    if (!selected || selected.length === 0) {
      console.log('No branches selected. Aborted.');
      process.exit(0);
    }
    // Determine if any selected branches require force
    const selectedCandidates = candidates.filter((c) => selected.includes(c.branch));
    for (const c of selectedCandidates) {
      const result = await pushBranchToUpstream(c.branch, c.upstream, c.forceRequired);
      if (!result.ok) {
        console.error(`Failed to push ${c.branch}: ${result.error}`);
      }
    }
    console.log('\nSync complete.');
  } catch (e) {
    onError(e);
    process.exit(1);
  }
}

function onError(e) {
  if (e.stderr) {
    process.stderr.write(e.stderr);
  } else if (e.message) {
    console.error(e.message);
  } else {
    console.error(e);
  }
}

main();
  const forceNeeded = selectedCandidates.some((c) => c.forceRequired);
  let allowForce = false;
  if (forceNeeded) {
    const { allow } = await prompts({
      type: 'confirm',
      name: 'allow',
      message: `Some selected branches are diverged and will require force pushes. Allow force pushes (--force-with-lease)?`,
      initial: false,
    });
    allowForce = Boolean(allow);
    if (!allowForce) {
      // filter out force-required branches
      const before = selectedCandidates.length;
      selectedCandidates.splice(0, selectedCandidates.length, ...selectedCandidates.filter((c) => !c.forceRequired));
      const after = selectedCandidates.length;
      console.log(`Removing ${before - after} branch(es) that require force push.`);
      if (after === 0) {
        console.log('No branches left to push. Aborted.');
        process.exit(0);
      }
    }
  }

  const results = [];
  for (const c of selectedCandidates) {
    const force = Boolean(c.forceRequired && allowForce);
    const res = await pushBranchToUpstream(c.branch, c.upstream, force);
    results.push({ ...c, force, ...res });
  }

  const pushed = results.filter((r) => r.ok).map((r) => r.branch);
  const failed = results.filter((r) => !r.ok).map((r) => ({ branch: r.branch, error: r.error }));

  console.log("\nSync complete.");
  if (pushed.length) console.log(`Pushed: ${pushed.join(", ")}`);
  if (failed.length) {
    console.log("Failed:");
    for (const f of failed) console.log(`- ${f.branch}: ${f.error}`);
    process.exit(2);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
