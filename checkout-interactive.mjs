#!/usr/bin/env node

import { promisify } from 'util';
import prompts from 'prompts';
import { exec as execCallback } from 'child_process';

const exec = promisify(execCallback);

// Parse branch info from git output, with validation
function parseBranches(branches) {
  return branches
    .split(/\n/)
    .filter(branch => !!branch.trim())
    .map(branch => {
      const match = branch.match(/([* ]) +([^ ]+) +(.+)/);
      if (!match) {
        // Skip lines that don't match expected format
        return null;
      }
      const [, flag, value, hint] = match;
      return { value, hint, disabled: flag === '*' };
    })
    .filter(Boolean);
}

async function run() {
  try {
    const { stdout: branches } = await exec('git branch -v --sort=-committerdate');
    const choices = parseBranches(branches);
    if (!choices.length) {
      console.error('No branches found.');
      process.exit(1);
    }

    const { branch } = await prompts({
      type: 'select',
      name: 'branch',
      message: 'Switch branch',
      choices,
      hint: choices[0].hint,
      warn: 'current branch',
      onState({ value }) {
        const found = choices.find(c => c.value === value);
        this.hint = found ? found.hint : '';
      }
    });

    if (!branch) {
      console.log('No branch selected. Aborted.');
      process.exit(0);
    }
    await checkout(branch);
  } catch (e) {
    onError(e);
  }
}

// Checkout the selected branch
async function checkout(branch) {
  if (!branch) return;
  try {
    const { stdout, stderr } = await exec(`git checkout ${branch}`);
    process.stdout.write(stdout);
    process.stderr.write(stderr);
  } catch (e) {
    onError(e);
    process.exit(1);
  }
}

// Improved error handler
function onError(e) {
  if (e.stderr) {
    process.stderr.write(e.stderr);
  } else if (e.message) {
    console.error(e.message);
  } else {
    console.error(e);
  }
}

// Run the main function
run();