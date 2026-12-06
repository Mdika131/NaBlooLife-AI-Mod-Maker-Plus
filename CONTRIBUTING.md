# Contributing

Thanks for taking a look. This is a single-file browser mod, so the bar is mostly: keep it
small, keep it readable, and test it in the game.

## Setup

```
git clone <this repo>
cd NaBlooLife-AI-Mod-Maker-Plus
npm test
```

No dependencies to install. Node 20+.

## Build and test

```
npm run build          # src/parts/*.js -> dist/ai-mod-maker-plus.js
npm test               # build + syntax check + unit tests
npm run test:harness   # http://localhost:8900/test/harness.html
```

The harness stubs the game UI and a provider/MCP endpoint. It should end with
`ALL TESTS PASSED` and no add-on errors in the browser console.

For the real game, keep a shallow clone outside this repository (a sibling folder) and run
`npm run test:real`. Do not copy the game into the repo, a worktree, an `.opencode` folder,
temp, or `C:`. See [AGENTS.md](AGENTS.md).

## Changing the UI

- Reuse the stock classes and CSS variables: `ig-*`, `--bg`, `--pan`, `--tx`, `--acc`,
  `--ln2`, `--sx`, `--btn2`.
- Keep the original layout: header, DM bubbles, composer, themes, wallpapers, emoji /
  file / photo / sticker bar.
- The palette button and then the gear are the two right-most header buttons, in that
  order.
- The existing Workshop row must open this maker; do not add a new menu row.
- Keep the Workshop stock profile read-only and separate from LiteRouter/UnoRouter.

## Changing providers or prompts

- Never commit a key or token.
- The Workshop stock keys are read at runtime and decoded in memory. Do not paste them into source.
- Keep image generators filtered from model lists; vision models are fine.
- Provider adapters share the neutral message shape in `docs/ARCHITECTURE.md`; update all
  three (OpenAI, Anthropic, Google) when the shape changes.

## Pull requests

- One concern per PR.
- `npm test` passes.
- Rebuild `dist/` from `src/` and commit both.
- No game files, no `vendor/` content, no secrets, no logs.
- If you touched the UI, include a before/after screenshot.

## License

By contributing you agree that your changes are licensed under the GNU GPL v3.0 license in
[LICENSE](LICENSE).
