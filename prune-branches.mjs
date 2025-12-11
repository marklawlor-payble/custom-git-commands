#!/usr/bin/env node
import 'zx/globals';
import readline from 'readline/promises';
import { stdin, stdout } from 'process';

async function main() {
  try {
    await $`git fetch --prune --quiet`;
    await $`git checkout develop`;

    const { stdout: branchOutput } = await $`git branch --format '%(refname:short) %(upstream:track)'`;
    const gone = branchOutput
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(Boolean)
      .filter(l => l.includes('[gone]'))
      .map(l => l.split(/\s+/)[0]);

    if (gone.length === 0) {
      console.log('No gone branches.');
      process.exit(0);
    }

    console.log('\nBranches to delete:');
    for (const b of gone) console.log(b);
    console.log('\n');

    const rl = readline.createInterface({ input: stdin, output: stdout });
    const answer = await rl.question('Delete these branches? [y/N] ');
    rl.close();

    if (/^(?:y|Y|yes|YES|Yes)$/i.test(answer.trim())) {
      for (const b of gone) {
        try {
          await $`git branch -D ${b}`;
        } catch (e) {
          onError(e);
        }
      }
      console.log('Deleted.');
    } else {
      console.log('Aborted.');
    }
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
