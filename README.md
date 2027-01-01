# Heyvin

[![CI](https://github.com/Dami99-b/heyvin.ai/actions/workflows/ci.yml/badge.svg)](https://github.com/Dami99-b/heyvin.ai/actions/workflows/ci.yml)

A study companion for young women with a busy home. It keeps a record of what interrupts your study time, shows when your home is usually calm, and helps you find the words to keep an hour for yourself.

**Try it:** [heyvinai.vercel.app](https://heyvinai.vercel.app). "Try the demo" opens an account with sample data.

![The score page of the demo account](docs/score.png)

## What it does

- **Daily log:** how stressful the day was, what interrupted you, and how many hours you kept.
- **Score, heatmap and patterns:** all worked out from your own check-ins.
- **Journal, weekly report, rehearsals and AI Mentor:** Google Gemini writes the answers. When it is not available you get a built-in answer, and the page says so.
- **StudySync cover:** three clicks on the logo make the app look like a plain study planner.
- **Focus timer and short calming exercises.**

## Where your data is

- Everything you save is in your browser's `localStorage`. There is no database and no account server, so there is no backup, and an account exists in one browser only.
- It is not encrypted. The password is stored as a salted PBKDF2 hash and locks the screen. Somebody who can open the developer tools in your browser can read the rest.
- AI features send the text you wrote, your first name, country, home situation and goal, and a few totals from your check-ins. They go to this app's server and on to Google Gemini. Your email address is not sent, and the server logs no text.
- A message that sounds like danger or self-harm gets emergency numbers in place of an AI answer. That is a list of words, so it will miss some. Heyvin is not a crisis service.

## How it is built

| Part | What is in it |
| --- | --- |
| `src/` | React 19, TypeScript, Tailwind CSS 4 and Vite |
| `src/lib/storage.ts` | accounts, passwords and saved data |
| `src/lib/score.ts`, `src/lib/patterns.ts` | every number on the screens |
| `src/lib/api.ts` | the only file that talks to the server |
| `server.ts` | Express: writes the prompts, allows 20 AI requests per address in 15 minutes, and has the built-in answers |
| `api/index.ts` | the same server as a Vercel function |

## Run it

You need Node.js 22 or newer.

```bash
npm install
cp .env.example .env   # add a Gemini key, or leave it empty for built-in answers
npm run dev            # http://localhost:3000
```

`npm run lint` checks the types, `npm test` runs the tests, and `npm run build && npm start` runs the production version.

## Not done yet

- **Safe Circles**, sharing a score with friends, is a sample in the demo. It needs real accounts on a server.
- **Premium** is a switch. Nothing is sold.
- The request limit is counted in memory, so each running copy of the server counts on its own.
