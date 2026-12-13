# Sarkari Saathi

A voice-first web prototype that tells low-income families in India which government schemes they may qualify for. People speak in **Odia, Hindi, English, or a mix**. The app listens, reads back what it understood, asks up to three follow-up questions, and then shows (and reads aloud) the schemes that match.

- **Voice in and out** with the browser's Web Speech API (`or-IN`, `hi-IN`, `en-IN`). If the browser can't recognise Odia, the app says so, listens in Hindi instead, and shows a text box so people can type in Odia.
- **Understanding:** an LLM (Claude or OpenAI) turns speech into strict JSON *if* an API key is set. Without a key, a built-in rule-based parser understands Odia, Hindi and English words and numbers, in native script or romanised ("dui lakh", "do lakh", "2 lakh", "jhia", "beti", "vidhwa", "chasa", "BPL").
- **Eligibility is decided in code, never by the LLM.** It uses twelve schemes stored in [`shared/schemes.json`](shared/schemes.json).
- **Safety:** a fixed banner says *"Sarkari Saathi never asks for money or OTP"*. "Send summary" and "Set reminder" show on-screen previews only.

Covered schemes: Central Sector Scholarship, Post-Matric Scholarship (SC/ST), Ayushman Bharat PM-JAY, Old Age Pension, Widow Pension, PM-KISAN, PM Shram Yogi Maan-dhan, PM Ujjwala Yojana, PM Awas Yojana – Gramin, and three Odisha schemes: Subhadra Yojana, CM-KISAN and Madhu Babu Pension Yojana (rules from the Odisha Gazette, 6 November 2026). Each new scheme links to its official page; check it there before applying, as rules change.

## Run it

You need Docker. No API key and no `.env` file are required.

```bash
docker compose up
```

Open **http://localhost:3000**. Use Chrome or Edge for voice input. Allow the microphone when asked, pick a language, and tap the big mic button.

After changing code, rebuild with `docker compose up --build`.

### Without Docker (development)

```bash
npm install
npm run build && npm start     # production build on http://localhost:3000
# or, with hot reload:
npm run dev:server             # API on :3000
npm run dev                    # UI on http://localhost:5173 (proxies /api)
npm test                       # parser + matching tests
```

## Try saying

Tap the mic and say one of these (or tap **"What can I ask?"** in the app):

| Scheme | Example |
| --- | --- |
| Central Sector Scholarship | "I am 19, studying in college. I got 88 percent in Class 12. Family income is 2 lakh." |
| Post-Matric Scholarship (SC/ST) | "Mo jhia 19 barsha, college re padhuchi. Ame SC. Ghara aaya dui lakh." |
| Ayushman Bharat PM-JAY | "Hamare paas ration card hai, hospital ke kharche mein madad chahiye." |
| Old Age Pension | "ମୋ ବୟସ 67 ବର୍ଷ, ଆମେ BPL ପରିବାର।" (I am 67, we are a BPL family.) |
| Widow Pension | "Main vidhwa hoon, umar 52 saal, BPL card hai." |
| PM-KISAN | "Mu chasa, mora 2 acre jami achhi." (I am a farmer, I have 2 acres of land.) |
| Subhadra Yojana (Odisha) | "I am a woman, 34 years old, from Odisha. We have a ration card." |
| CM-KISAN (Odisha) | "I am a farmer from Odisha and I have 2 acres of land." |
| PM Shram Yogi Maan-dhan | "I am a daily wage labourer, 28 years old. I earn 9000 a month." |
| Madhu Babu Pension (Odisha) | "I am 67 years old from Odisha, family income 40000." |
| PM Ujjwala | "Main 40 saal ki mahila hoon. Hum lakdi ke chulhe par khana banate hain. BPL card hai." |
| PM Awas Yojana – Gramin | "We live in a kutcha house in the village. Income 1 lakh." |

Then answer "yes" (ହଁ / हाँ) to confirm, and answer any follow-up questions by voice, by typing, or with the on-screen buttons.

## Optional: add an API key

With a key, the server uses an LLM to understand free-form speech, which is more forgiving than the rule-based parser. Eligibility matching stays rule-based either way.

1. Copy the example file: `cp .env.example .env`
2. Fill in **one** key:
   ```
   ANTHROPIC_API_KEY=sk-ant-...
   # or
   OPENAI_API_KEY=sk-...
   ```
3. Run `docker compose up --build`.

If both keys are set, Anthropic is used. If the LLM call fails, the app quietly falls back to the rule-based parser. The footer shows which mode is active ("Smart understanding on" / "Offline understanding").

### Environment variables

All are optional. With none set, the app runs on the rule-based parser.

| Variable | Default | Purpose |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | *(empty)* | Turns on Claude for speech-to-JSON extraction. Takes priority if both keys are set. |
| `OPENAI_API_KEY` | *(empty)* | Turns on OpenAI for extraction when no Anthropic key is set. |
| `ANTHROPIC_MODEL` | `claude-opus-5-5` | Claude model used for extraction. |
| `OPENAI_MODEL` | `gpt-4o-mini` | OpenAI model used for extraction. |
| `PORT` | `3000` | Port the server listens on inside the container. Keep `3000` with the provided `docker-compose.yml`. |

Set them in a `.env` file next to `docker-compose.yml` (see `.env.example`) or in your shell. `.env` is git-ignored, so keys never end up in the repo. Eligibility matching never uses an API key.

## How it works

| Step | Where |
| --- | --- |
| Language picker, mic, "What can I ask?" | `src/components/Home.jsx` |
| Conversation flow (greeting → listen → extract → confirm → ≤3 follow-ups → results) | `src/useConversation.js` |
| Speech recognition and text-to-speech | `src/lib/voice.js` |
| `/api/extract` (LLM with strict JSON schema, or rules) | `server/extract.js` |
| Rule-based parser (Odia/Hindi/English, number words) | `shared/parser.js` |
| Scheme data and eligibility rules | `shared/schemes.json`, `shared/match.js` |
| "Almost eligible" (one rule away: minimum age within 10 years, or a BPL/ration card to get, offered only when family income is ≤ ₹3 lakh or unknown) | `nearMisses` in `shared/match.js` |
| Voice commands on results (number or name, next, repeat, summary, reminder, start over, stop) | `shared/commands.js` |
| **All UI text and spoken lines** | `shared/languages.js` |

Error handling:
- After 6 seconds of silence the app asks again. After two silent attempts it offers typing.
- Numbers given in follow-up answers are read back for confirmation.
- Requests unrelated to schemes get "I only help with government schemes".
- Schemes the person is one changeable step away from are shown and spoken as "Almost eligible" ("Old Age Pension: you can apply from age 60, in 5 years"). Income, state or gender are never offered as fixes, and unknown answers are not guessed.
- If nothing matches, the app says which schemes are close (if any) and lists the situations the prototype covers.

### Adding a language

1. Copy the `en` block in `shared/languages.js`, translate the strings, and set `speech` to the browser's BCP-47 tag (for example `bn-IN`).
2. Add the language code to `LANGUAGE_ORDER`.
3. Add a `text.<code>` entry for each scheme in `shared/schemes.json`. Until you do, English is used.
4. To understand typed or spoken answers in the new language without an LLM, add its keywords to the tables in `shared/parser.js`.

## Notes

- This is a prototype. Benefit amounts and portals are summaries; every card links to **myScheme.gov.in** for the latest details.
- "Top 20 percentile in Class 12" for the Central Sector Scholarship is approximated as **80% or above**, because the real cut-off varies by board and year.
- The app collects no phone numbers and stores nothing. The profile lives only in the browser tab.
