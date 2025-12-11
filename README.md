# custom-git-commands

## Installation

Add the following line to your global git config (e.g., `~/.gitconfig`):

```toml
[alias]
	ci = !~/<repo>/checkout-interactive.mjs
	prune-branches = !~/<repo>/custom-git-commands/prune-branches.mjs
	modify = !~/<repo>/custom-git-commands/modify.mjs
	sync = !~/<repo>/custom-git-commands/sync.mjs
```

Install `git-absorb` if you haven't already:

```bash
brew install git-absorb
```

## Commands

### `git ci`

An interactive checkout command that allows you to select branches or commits to checkout using a fuzzy finder interface.

### `git prune-branches`

Prunes local branches that have already been merged into the `develop` branch, helping to keep your repository clean.

### `git modify`

A command that runs `git absorb` followed by `git rebase --autosquash`, streamlining the process of modifying commits.

### `git sync`

Synchronizes all branches with their remote counterparts, ensuring that your local repository is up to date.
