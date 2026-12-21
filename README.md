# LLM Parkour Arena

Same prompt, different AI models. Each model builds a 3D endless parkour game from scratch — every model, texture, sound, and effect generated in code.

**Play:** https://uestc-nad.github.io/llm-parkour-arena/

## Rounds
- `rounds/round-01/` — Style-Shifting Parkour (runner crosses 3+ art-style worlds). Prompt: `rounds/round-01/PROMPT.md`

## Adding a new round
1. Put each model's output in `rounds/round-XX/<model-name>/` (must contain `index.html`), plus a `cover.jpg` (16:9) and `PROMPT.md`.
2. Add an entry to `rounds.json`.
3. Commit and push — GitHub Pages updates automatically.

Press **D** in any game for the auto-play demo.
