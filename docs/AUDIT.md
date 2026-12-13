# Audit — AI Mod Maker+ and the original Make a mod

Date: 2026-12-13. Scope: AI Mod Maker+ **1.2.4** (`src/parts/`, `dist/ai-mod-maker-plus.js`)
and the game's original maker in `scripts/tools/workshop.js` (current clone). Method:
code inspection, `npm test`, and live model-catalog checks (no chat completions were sent).

**Standalone addendum (1.3.0):** the remote game now hides its Make a mod row
(`// AI chat ("Make a mod") disabled: row hidden` in `scripts/tools/workshop.js`; the
`openMakeMod` implementation remains but is unreachable from the UI) and its UnoRouter stock
key returns 401. AI Mod Maker+ therefore no longer hooks a Workshop row as its primary entry
point and no longer carries a stock profile. It now:

- adds its own **AI Mod Maker+** Main Menu row via `MOD_SWITCH.menuRow` (order 5), wrapped
  around `openMainMenu` so the row is re-inserted after menu rebuilds;
- registers a proper `MOD_SOURCES.register({on, off})` lifecycle — toggling the source in
  Settings removes/restores the row and UI without a reload (verified in the real game);
- is **BYOK-only**: no bundled model ids, no decoded stock keys, no stock profile creation.
  Legacy configs/chats referencing `stock-workshop` are migrated to a BYOK profile and the
  profile is dropped on merge;
- keeps only a legacy capture hook for `[data-w="ai"]` if the game ever re-adds that row.

References used for this pass: MCP Streamable HTTP specification 2025-03-26 (POST + optional
GET SSE stream, session header, resumability — GET remains optional and is not implemented;
the 2026 draft removes GET/sessions entirely), OpenAI function-calling/structured-outputs
docs (validate arguments, bound tool calls, retry JSON), Anthropic tool-use docs (return
`is_error` tool results so the model can correct itself; SDK retries with `x-should-retry` /
`retry-after`), and OWASP LLM Top 10 / AI Agent Security guidance (excessive agency: least
privilege, human approval bound to the exact action with a preview, monitoring).

Severity: **High** = can break a run, lose work, or execute unsafe code · **Medium** =
degrades quality/reliability for common cases · **Low** = polish, accessibility, observability.

**Remediation status (1.2.5):** A1–A15 below are addressed in code (model override, retries,
token-budgeted context, capability metadata + vision gate, parameter fallbacks, MCP early-exit/
structured content/paging, separate tool approvals with validated Live Code writes/runs,
sandbox smoke test, sanitised imports + export warning, exposed Remember-keys toggle, Google
usage, preserved cards/focus, labelled controls, message edit/delete/regenerate, content
search, and UnoRouter stock removed from the offered list). Residual limitations, by design or
platform: MCP has no standalone GET SSE stream or resources/prompts/sampling; user keys remain
plaintext in IndexedDB (browser origin storage — use the Remember-keys toggle off if that
matters); the smoke test uses stubbed globals, not the full game; four LiteRouter stock ids
remain absent from the live catalog but stay listed to mirror the game.

## License

- `LICENSE` is the full GNU GPL v3 text and `package.json` declares `GPL-3.0-only`. Source
  headers say "GNU GPL v3.0". This audit clarifies the README/NOTICE wording to
  **GPL-3.0-only** so the notices match the SPDX identifier.
- The GPL applies to this repository's add-on code. NaBlooLife and its Workshop are separate
  works by their authors; their code is not redistributed here (`vendor/` is gitignored).
- `NOTICE.md` previously said the Workshop key "is not reused". That was stale: no key is
  copied into this repository, but the read-only stock profile decodes the Workshop's keys
  from the loaded game script at runtime. The notice now says so.

## Reference baseline

What a mature chatbot / coding agent (the behaviour users expect from ChatGPT, Claude,
Gemini, Cursor/Cline-style agents and MCP clients) provides:

| Capability | Expected | Original maker | AI Mod Maker+ 1.2.4 |
|---|---|---|---|
| Streaming, Stop, timeout | Yes | No — one blocking `fetch`, dots only | Yes, with per-request timeout |
| Retry/backoff for transient errors | Automatic, honours `Retry-After` | Manual tap-to-retry | Manual **Continue** only |
| Structured output | Schema-checked JSON/tools | Prompt-only | Prompt-only, parsed defensively |
| Context/token budget + compaction | Token-aware, summarises | Last 12 messages, arbitrary | Last N turns, truncations, no compaction |
| Capability detection | Vision/tools/stream per model | None — photos sent to any model | Regex filter only; no modality metadata |
| Tool safety | Schema validation, approval with diff, least privilege | No tools | Approval prompts; see A8 |
| Sandboxed test run | Run tests before install | No — inject immediately | Optional Live Code run; install still injects |
| Persistence / resume | History, branches, resume | One chat, in-flight lost on reload | Multi-chat + stage checkpoints |
| Edit / branch / regenerate | Per-message ops | New chat wipes the only chat | Regenerate last; no edit/branch |
| Usage/cost observability | Tokens, cost, request ids | None | Stored if provider returns it; Google returns none |
| Privacy controls | Data notice, redaction, export controls | Third-party routers, no notice | Keys stripped on export; chats exported verbatim |
| Accessibility | Labels, focus, live regions | Partial labels, no live region | Partial; see A14 |

## Original maker — findings

Strengths worth keeping: persisted chat, image downscaling to 1024px JPEG, 100 KB text-file
cap, themes/wallpapers, tap-to-retry for failed sends, and Workshop moderation for publishing.

### O1 — High: shipped API keys are public by design

`workshop.js:872-878` ships two keys, obfuscated with the `_d` LCG/XOR routine that is
defined in the same file, so anyone can decode them in seconds. The comment acknowledges
they are "scrambled, not secret" and relies on the routers restricting them to free models.
There is no per-user attribution, quota, or rate limit in the client. If the router-side
restriction slips, the owner pays — and at audit time the UnoRouter key was rejected with
`401 Invalid token`, i.e. the shipped UnoRouter path is currently dead. (The key decodes to
the same value as the earlier plaintext key; the LiteRouter key still works.)

### O2 — High: the default model is the fragile one

`aiModel` defaults to `AI_MODELS[0]` (line 885-886), UnoRouter
`deepseek-v4.1-flash:free`. An earlier catalog check found that id missing from UnoRouter's
list, and the current stock key is rejected (401). LiteRouter models are only reached if the
player changes the dropdown (or a previously saved model). First-run users land on the most
likely-to-fail option.

### O3 — High: no streaming, timeout, cancel or retry

`aiAsk` (932-944) does a single non-streaming `fetch` with no `AbortSignal`, no timeout, no
`max_tokens`/`temperature`, and no retry/backoff. The UI shows dots until the full reply
arrives and the send button is merely disabled. If the page reloads mid-request, the user
message was saved but `failed` is only set in the `catch` (962), so there is no retry
affordance after reload — the work is effectively lost.

### O4 — High: single-shot generation, install on syntax alone

There is no plan, tool use, review, repair, test run or diff. `aiCode` (914-917) extracts
the **first** ```` ``` ```` block, so an example snippet before the real file is what gets
installed; no fence means no install button. `api.checkCode` (214-223) compiles with
`new Function` and only checks emptiness/size/syntax — a truncated or policy-violating file
that parses still installs, and is injected immediately (1194-1195). The system prompt's
"no fetch/eval" rules are the only guard.

### O5 — Medium: context is a fixed slice, not a budget

`aiChat.slice(-12)` (937) can start mid-exchange and still overflow: up to four 100 KB text
files plus resized images are resent every turn while they remain in the window. There is
no token estimate, truncation, or summarisation, so long chats silently lose the mod's
earlier full file — the exact context needed to edit it.

### O6 — Medium: capability-blind model list

All 51 hardcoded ids (15 UnoRouter + 36 LiteRouter, 879-882) are offered for photos and
files regardless of vision support, and every request uses the OpenAI chat shape. Nothing
enforces output length, so a cut-off file fences cleanly and looks done. Live check: the
LiteRouter catalog returned 2044 ids; 4 of the 36 stock LiteRouter ids were absent
(`deepseek-v4-flash-0731:free`, `minimax-m2.7:free`, `mythomax-l2-13b:free`,
`openai-gpt-oss-safeguard-20b:free`).

### O7 — Medium: privacy and prompt-injection surface

Chats, images and file contents are sent to two third-party routers; the only hints are
"Free models, answers can be wrong" (1088) — no retention/privacy notice. Attached file text
is interpolated raw inside a code fence (927), so a hostile file can break out of the fence
and steer the model; there are no trust labels or validation.

### O8 — Medium: conversation operations are destructive/absent

One chat only; **New chat** clears the persisted conversation with no confirmation, history
list, search or export (1126-1127). No edit/delete/branch, no regenerate with a chosen
model, forced scroll-to-bottom on every render (1199). Installed mods are all named
`AI mod <date>` (1193), so repeats are indistinguishable.

### O9 — Low: accessibility and observability

The model `<select>` and several panel buttons have no accessible name; the pending dots
have no `role="status"`/live region; focus is not moved when the screen opens; there is no
token/usage display and errors collapse to one-line strings (940).

## AI Mod Maker+ 1.2.4 — remaining findings

Already fixed in earlier releases (not repeated here): Gemini `parts[]` and
`thoughtSignature`, composer rebuild/focus loss, scroll-following, truncated-file
continuation, relevance rewrites, header-secret export stripping, chat-limit fallback, and
the model-picker bounce.

### A1 — Medium: per-chat model selection is not what the adapters send

`runTurn` records `c.model = chat.model || p.model`, but `streamOpenAI`,
`streamAnthropic` and `streamGoogle` all read `p.model` from the provider profile; no model
override is passed through `streamChat`/`complete`. Changing the header model also rewrites
the profile default (`applyModel`), which masks this in the common path — but a restored or
imported chat whose stored model differs from its profile's will send the profile model
while the reply is labelled with the chat model.

### A2 — Medium: no automatic retry/backoff

Transient 429/5xx/network failures surface immediately as an error bubble. Resume makes
recovery cheap (checkpoints), but unlike real agents there is no automatic backoff honouring
`Retry-After`, no jitter, and no distinction between retryable and fatal errors beyond the
message text in `providerError`.

### A3 — High (long mods): context management is turn-count + truncation

`buildHistory` keeps the last N turns (default 10, max 30). Older assistant code is
truncated to 2000 chars, attached files to 12000, and each tool result to 20000 — with up to
20 tool calls that can still exceed a model's window, while multi-turn edits lose the exact
earlier file. Images are only resent for the latest user turn. There is no token budget,
compaction, or summarisation.

### A4 — Medium: capability detection is a name regex

`fetchModels` discards provider metadata (except Google's `generateContent` filter) and
filters only by the image-generator regex. Vision/tool/streaming support is never recorded,
so image attachments and `tool_choice: "auto"` are sent to models that may reject them with
an opaque 400.

### A5 — Medium: provider parameter fragility

- `reasoningModel()` regex forces `temperature: 1` and `max_completion_tokens` for any id
  containing `o1/o3/o4/gpt-5/reasoner/thinking`; OpenAI-compatible endpoints may reject those.
- `tool_choice: "auto"` is always sent when tools exist, even to endpoints that reject it.
- Google `thinkingConfig` is applied to **every** model when native reasoning is on.
- OpenAI native `reasoning.effort` is only added when the profile id matches
  `openrouter|unorouter|literouter|chutes`, so cloned custom profiles pointing at those
  services silently lose it.

### A6 — Low/Medium: history shape edge cases

Slicing by turns can start with an `assistant` (or orphan tool) message; neither adapter
normalises that. Cross-turn `toolCalls`/`thoughtSignature` are dropped by
`messageToNeutral` (only the in-loop neutral history keeps them), losing tool provenance
between turns.

### A7 — Medium: MCP transport is a subset

POST-only Streamable HTTP: no standalone GET SSE stream for server notifications,
`resources`/`prompts`/`sampling`, or `structuredContent` (image results become a text
placeholder). `mcpRpc` keeps reading SSE until close even after the matching response
arrives, so a long-lived stream can hang until the 30s timeout. `tools/list` silently stops
after 10 pages.

### A8 — High: tool approval is name-only, and reads are ungated

"Always allow" records the tool **name** (`approveTool`), so a later call with different
arguments (path, payload, host) runs without a prompt; `autoApproveTools`/per-server bypass
has the same shape. Live Code `write_file` approval shows only path + byte count — not the
content or a diff — and neither write nor run performs `validateMod` itself. Conversely,
local reads (`read_installed_mod`, `live_code_read_file`, `live_code_console`) execute with
no approval at all, yet send full file contents to the provider.

### A9 — High: no sandboxed verification before install

Install is `validateMod` (regex heuristics + syntax compile) then immediate
`FL_MODS_USER.inject`. There is no dry-run in an iframe/worker, no runtime smoke test, and
the optional Live Code run executes in the real page after a path-only prompt. Regex checks
are bypassable (computed member access, aliases, `window['Function']`), and a CSP refusal
from the game's `checkCode` can be misreported as a syntax error.

### A10 — Medium: exports contain chat content, imports are trusting

Exports strip config secrets and secret-looking headers, but include every chat verbatim:
attachments (base64 images, file text), tool logs with arguments/results, and resume
checkpoints (system prompt + neutral history). The UI warns about keys, not about chat
sensitivity. `importData` accepts any chat with `id` + `messages[]` and saves it; size/count
controls only prune afterwards.

### A11 — Medium: secrets at rest (accepted risk, still worth minimising)

User keys and MCP tokens are plaintext in IndexedDB — any script in the game origin can read
them. The stock keys exist only in memory and are correctly stripped on save/export, but they
originate from a public client script. No expiry, rotation reminder, or per-key scoping UI
exists beyond "Erase keys".

### A12 — Low/Medium: observability and accessibility gaps

Google usage is hardcoded `null`, so no turn ever shows tokens/cost; `providerError`
truncates the body to 260 chars and discards status/`Retry-After` structure. Re-rendering
`#sList` on streaming ticks resets open `<details>` and focus inside the list; the composer
attachment delete control is a `<u>` (not keyboard-focusable), sticker buttons have no
accessible name, the status line is not a live region, and the model `<select>` is unlabelled.

### A13 — Low: conversation operations and checkpoints

No per-message edit/delete, branching/forking, or regenerate-with-a-different-model (Retry
re-runs the same context); chat search matches titles only. Checkpoints save before each
round rather than per token, so an interruption mid-stream redoes that single round (by
design), but each checkpoint serialises the whole chat — noticeable jank/storage growth on
long chats with images and 20k tool results.

### A14 — Medium (external): stock catalog drift is user-visible

At audit time the UnoRouter stock key returned `401 Invalid token` on `/models`, and
`deepseek-v4.1-flash:free` was absent from the last readable UnoRouter catalog (kept per
maintainer decision). Four of 36 LiteRouter stock ids were absent from the live catalog.
The stock profile is read-only by design, so users cannot repair endpoint/key/model drift —
BYOK is the workaround, and the add-on's LiteRouter default is the healthy first-run path.

### A15 — Medium: test coverage is mock-shaped

Unit tests cover converters/validation/checkpoints; the harness covers resume and the
composer. But CI runs only `npm test` (Node unit tests): no browser harness in CI, no live
provider contract tests, and the OpenAI/Anthropic mocks are lenient about schema details
(the Google mock is the strict one — it rejects `content` and missing signatures).

## Recommended order

1. **A1** pass an explicit model override through `streamChat`/`complete` and label replies
   with the model actually used.
2. **A8/A9** show content/diff in Live Code approvals, gate sensitive reads, and add a
   sandboxed smoke-run before install.
3. **A3** token-budgeted context with compaction; always keep the latest complete file intact.
4. **A2/A4/A5** retry with backoff + `Retry-After`, per-model capability metadata, and
   capability-gated provider parameters.
5. **A7** early-exit MCP SSE reads once the response arrives; surface `structuredContent`.
6. **O1/O2 (game)** — for the Workshop owner: rotate/replace the dead UnoRouter key, or drop
   UnoRouter from the default; consider a server-side proxy with per-user quotas instead of
   shipped keys.
