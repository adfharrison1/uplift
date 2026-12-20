---
name: '/verify'
description: 'Run the post-task verification loop (Prettier format check, ESLint, TypeScript typecheck, architecture boundary linter, and unit tests)'
category: 'Development'
---

Run from the repository root with the Node version in [`.nvmrc`](../../.nvmrc).

```bash
npm run verify
```

The runner starts format, lint, typecheck and one architecture/unit Vitest process concurrently and reports all four results. Report failures and explain checks that could not run. HTTP tests need loopback sockets and process tests need process inspection. The suite uses fakes for browser and media tools.

Require all four results to pass. Preserve architecture and lint assertions when fixing a failure. For a requested commit, verify the exact combined candidate and follow the [delivery instructions](../../AGENTS.md#worktree-and-documentation-policy).
