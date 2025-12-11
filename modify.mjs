#!/usr/bin/env node
import "zx/globals";
import prompts from "prompts";
import { promisify } from "util";
import { exec as execCallback } from "child_process";

const $$ = $({ verbose: true });
const exec = promisify(execCallback);

// Run git absorb and handle staged/unstaged changes
async function absorbChanges() {
  try {
    const absorb = await $`git absorb --verbose`;
    let runRebaseText = "Run rebase?";

    if (absorb.stderr.includes("No changes staged")) {
      const statusOutput = await $$`git status`;
      if (statusOutput.stdout.includes("nothing to commit")) {
        runRebaseText = "Rebase anyway?";
      } else {
        const { absorbedUnstagedFiles } = await prompts({
          type: "confirm",
          name: "absorbedUnstagedFiles",
          message: "Absorb unstaged files?",
          initial: true,
        });
        if (!absorbedUnstagedFiles) {
          console.log('Aborted.');
          process.exit(0);
        }
        await $$`git add -A`;
        await $`git absorb --verbose`;
      }
    }
    return runRebaseText;
  } catch (e) {
    onError(e);
    process.exit(1);
  }
}

// Parse branch info from git output, with validation
function parseBranches(branches) {
  return branches
    .split(/\n/)
    .filter((branch) => !!branch.trim())
    .map((branch) => {
      const match = branch.match(/([* ]) +([^ ]+) +(.+)/);
      if (!match) return null;
      const [, flag, value, hint] = match;
      return { value, hint, disabled: flag === "*" };
    })
    .filter(Boolean)
    .sort((a, b) => {
      if (a.value === "develop") return -1;
      if (b.value === "develop") return 1;
      return 0;
    });
}

async function main() {
  const runRebaseText = await absorbChanges();

  const { confirm } = await prompts({
    type: "confirm",
    name: "confirm",
    message: runRebaseText,
    initial: true,
  });
  if (!confirm) {
    console.log('Aborted.');
    process.exit(0);
  }

  try {
    const { stdout: branches } = await exec("git branch -v --sort=-committerdate");
    const choices = parseBranches(branches);
    if (!choices.length) {
      console.error('No branches found.');
      process.exit(1);
    }
    const { branch } = await prompts({
      type: "select",
      name: "branch",
      message: "Select base branch",
      choices,
      initial: 0,
      onState({ value }) {
        const found = choices.find((c) => c.value === value);
        this.hint = found ? found.hint : '';
      },
    });
    if (!branch) {
      console.log('No branch selected. Aborted.');
      process.exit(0);
    }
    await $`git rebase $(git merge-base HEAD ${branch}) --autosquash`;
    console.log("\nSuccessfully stacked branches!\n");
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
