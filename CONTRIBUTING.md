# Contributing to kywai

Thanks for helping. Issues and pull requests are welcome in English or Spanish.

## How this repository works

kywai is **open core**. This repository holds the local app: the engine, the interface and the desktop window. kywai Cloud, kywai pocket and its assistant, and the mobile apps are separate and not open source. The installers on the Releases page add those closed parts to this code.

Development happens in a private repository, and each release is copied here. When your pull request is accepted, we apply it there with you as the author, and it comes back here with the next release. Your pull request is then closed with a link to that release.

## Before you open a pull request

1. For anything bigger than a fix, open an issue first so we can agree on the approach.
2. Install Node.js 22 and run `npm ci`.
3. Run `npm run typecheck` and `npx vitest run`.
4. Text that people see needs a translation in every `src/shared/i18n-*.ts` file. The source text is Spanish.
5. Never include keys, tokens or personal data, not even in tests.

## Contributor agreement

Every contributor accepts the [contributor agreement](CLA.md) by writing this in the pull request:

> I have read the kywai contributor agreement and I accept it.
