# Contributing to Yetimhane

Thanks for helping out. This guide covers the local workflow and what a pull request needs.

## Setup

```bash
git clone https://github.com/hamudenes9-debug/Yetimhane.git
cd Yetimhane
nvm use          # Node 22, per .nvmrc
npm ci
```

## Before you push

Run the same checks CI runs:

```bash
npm run validate    # lint + typecheck + test + build
```

If you only touched one area, the faster equivalents are `npm run lint`, `npm run typecheck`,
`npm test`, and `npm run format:check`.

## Branches and commits

- Branch from `main`; never commit directly to it.
- Use a descriptive branch name: `feat/<short-name>`, `fix/<short-name>`, `docs/<short-name>`.
- Write commit subjects in the imperative mood, under ~72 characters:
  `add first-run validation to the CLI`, not `added stuff`.
- Keep commits focused. One logical change per commit makes review and revert easier.

## Pull requests

A pull request should:

1. Explain **what** changed and **why** (the template prompts for this).
2. Include tests for new behaviour, or say explicitly why none are needed.
3. Update `README.md` when behaviour, setup, or commands change.
4. Pass CI — a red build is not ready for review.

Keep pull requests small. A 100-line PR gets a real review; a 2000-line PR gets a rubber stamp.

## Code style

- Formatting is handled by Prettier; don't argue about it in review, run `npm run format`.
- Linting is enforced by ESLint via `eslint-config-next`.
- TypeScript is `strict` with `noUncheckedIndexedAccess` — avoid `any`; prefer `unknown` plus
  narrowing.
- Put pure logic in `src/lib/` and routes in `src/app/` so logic stays testable.
- Tests live beside the code as `*.test.ts(x)`.

## Reporting bugs

Open an issue using the bug report form. Include the Node version, the command you ran, what
you expected, and what happened. A minimal reproduction is worth more than a long description.
