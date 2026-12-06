# Changelog

## 1.0.1

- Fix Gemini requests: `contents[]` now uses `parts[]` instead of `content[]` (the 400
  "Unknown name content" error).
- Fix the composer being rebuilt on every streaming tick, which dropped focus and the draft.
- Preserve the scroll position when the player scrolls up during a stream.
- Provider changes in the model picker stay in the picker.
- Static high-severity findings and syntax errors now trigger the repair stage even if the
  reviewer says pass.
- Add the missing **Browse models** button.
- Unchecking every MCP tool now blocks that server's tools instead of allowing all.
- Filter `gpt-image-*` alongside the other image generators.

## 1.0.0

First public release.

- Standalone add-on for the Workshop's existing **Make a mod** row. No source edits, no new
  menu row.
- Stock DM layout, seven themes, wallpapers, emoji / file / photo / sticker composer, and
  the 15 original model ids.
- BYOK providers: UnoRouter, OpenRouter, OpenAI, Anthropic, Gemini, Groq, DeepSeek,
  Mistral, Ollama, LM Studio, custom OpenAI-compatible. Unlimited profiles.
- Read-only **Workshop stock** profile: reads the Workshop's key at runtime, hides it, and
  never stores it.
- Custom system prompt with presets and variables.
- Fast / Plan / Deep reasoning; plan, review and repair cards.
- MCP Streamable HTTP client with approval prompts, tool logs, local tools and an example
  server.
- Streaming, stop, multi-chat history, import/export, install/copy/download/improve.
- Static validation before install.
- Chat-only model lists: image generators filtered, vision models kept.
- Themed scrollbars.
