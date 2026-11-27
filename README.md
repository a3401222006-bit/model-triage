# codex-smart-router

Cost-aware routing for the Codex CLI, with Gemini via Antigravity CLI (`agy`) as an adviser and reviewer of non-code work: Claude leads and verifies, Gemini advises, GPT/Codex executes. A cheap classifier describes the task (kind, difficulty, stakes, clear finish condition, complex decision and user-facing copy), fixed triage rules pick the least costly model and reasoning effort likely to finish it, and the interactive Codex CLI starts with that choice. The classifier is [Jev](https://docs.typesafe.ai) when `TYPESAFE_API_KEY` is set (one HTTP call, no Codex usage), otherwise GPT-6 Luna / low. It also ships as a Codex skill (`SKILL.md`) that recommends a model inside a chat.

## Routing table

Source: Artificial Analysis Intelligence Index v4.3.2 snapshot (2026-09-30). Score = capability index; cost = cost per index task, normalised so GPT-5.6 Luna / low = 1.

Only the cost-efficiency frontier is used: a model/effort pair is dropped when another pair scores at least as high for less. That removes every GPT-5.6 tier, every GPT-6 Sol tier and every GPT-6 Astra tier except max. For example, Astra / high scores 51 at cost 173, while GPT-6.1 Sol / xhigh scores 51 at cost 39.

| Route | Score | Cost |
| --- | ---: | ---: |
| gpt-6-luna / low | 21 | 0.45 |
| gpt-6-luna / medium | 29 | 2 |
| gpt-6-luna / high | 32 | 3 |
| gpt-6-luna / xhigh | 34 | 4 |
| gpt-6-luna / max | 37 | 7 |
| gpt-6.1-sol / low | 42 | 13 |
| gpt-6.1-sol / medium | 48 | 21 |
| gpt-6.1-sol / high | 50 | 32 |
| gpt-6.1-sol / xhigh | 51 | 39 |
| gpt-6.1-sol / max | 52 | 72 |
| gpt-6-astra / max | 53 | 326 |

## Triage

Routing works like an emergency department: the classifier only describes the task, and `triage()` in `scripts/router.mjs` decides.

- **Kind picks the model family.** Mechanical and language work, whose output is easy to check, goes to Luna. Everything else (factual answers, code, reasoning, security) goes to 6.1 Sol. Luna hallucinates far more (AA-Omniscience 77% vs 54%) and trails on the AA Coding Agent Index (41 vs 60).
- **Difficulty (0–4) sets the starting effort**, from low to xhigh.
- **Stakes (0–3) set a floor** that difficulty never lowers:
  - From 1.6 (accounts, keys, network or system configuration, money, personal data, work to be submitted or deployed): at least 6.1 Sol / high.
  - From 2.5 (an active security incident, account compromise, data loss, a needed system down): 6.1 Sol / max, or GPT-6 Astra / max for security work. Astra leads 6.1 Sol by a wide margin on hard security evaluations (ExploitBench novel-vulnerability port 39.0% vs 21.5%), even though its general score is only 1 point higher.
- **Unsure classifier:** if it is unsure of kind or difficulty, the default `gpt-6.1-sol / medium` is used, and the stakes floor still applies.

### Plan and goal modes (interactive Codex)

Codex has two interactive modes: `/plan` designs before acting, and `/goal` keeps working toward a fixed objective, auditing evidence before it stops. Triage also returns a `mode`:

| Mode | When | Why |
| --- | --- | --- |
| normal | difficulty below 2, or stakes 2.5+ | Small tasks need neither. An emergency stays hands-on, step by step, rather than running autonomously. |
| plan | difficulty 2+, no checkable finish line | Pin down scope and a finish condition first ("optimise the code", "design the architecture", "the login button does nothing"). |
| goal | difficulty 2+, a checkable finish line (`clear_done` 0.7+) | e.g. "…until pytest passes", "…verified by tests/test_capture.py". |
| plan-then-goal | as goal, but stakes 1.6+ | Review the plan before letting it run. |

`clear_done` is a Jev noul (or a Luna boolean): does the task state a finish condition someone could verify objectively? Ask it with one task per request; batching several tasks into one state blurs the answers. Modes are recommendations; this helper does not switch modes for you.

Example decisions with Jev:

| Task | Route | Why |
| --- | --- | --- |
| Replace "colour" with "color" in the README | gpt-6-luna / low | mechanical, difficulty 0.4 |
| Translate a CV into English | gpt-6-luna / medium | language, difficulty 1.4 |
| How long can I stay in the UK after graduating? | gpt-6.1-sol / low | factual, so not Luna |
| Derive the transient heat equation for a pulsed PCM cell | gpt-6.1-sol / xhigh | reasoning, difficulty 3.8 |
| Check tomorrow's coursework code for bugs | gpt-6.1-sol / high | stakes 2.0 floor |
| Unknown-location login alert, API keys in the repo | gpt-6-astra / max | security emergency, stakes 2.9 |

A failed Jev call falls back to Luna with a warning. A failed Luna call (auth, quota, network) stops without starting the task. A malformed classification falls back to `gpt-6.1-sol / medium`.

Scores are general benchmark results, not a guarantee for any specific task, and actual plan usage may not scale with the cost column. When new data is published, update `ROUTES` in `scripts/router.mjs` and the table in `SKILL.md` together; a test checks that they match.

## Gemini as adviser

Claude leads: it thinks, decides and verifies. Gemini advises on plans and reviews non-code work; GPT/Codex executes according to the existing routing table. Gemini never reviews code and does not check facts or numbers; code review is done by Claude and GPT/Codex. It writes no code and edits no files.

The adviser roles are:

- **plan:** an independent plan for a complex decision: approach selection, architecture, cross-module design or planning. Trigger: `decision >= 0.7` and difficulty at least 2.
- **copy:** advice on user-facing copy and interaction: clearer, shorter UI text, flows and messages that match what the user is trying to do. Trigger: `copy >= 0.7`.
- **review:** a second opinion on a plan, design or approach: gaps, risks, missed cases and simpler alternatives. Trigger: stakes at least 1.6 and difficulty at least 2, when plan is not already selected. Supply the plan or design to review, never code or facts/numbers to check.

`decision` and `copy` are probabilities from 0 to 1 (default 0; Jev noul or Luna boolean). Roles can combine, in plan, copy, review order. At stakes 2.5 or above there are no adviser roles: emergencies stay hands-on. Triage returns `adviser: 'gemini' | null`, `adviserRoles` and `geminiModel`. GPT model, effort and mode routing are unchanged.

For the plan role:

1. The lead writes its own plan before reading Gemini's: reading another plan first biases you.
2. Give Gemini only the problem, background, constraints and acceptance criteria, never the lead's plan.
3. Compare ideas Gemini has that you lack (adopt or reject with reasons), risks it raises, conflicts and how they were resolved.
4. Merge the findings into the final plan; GPT/Codex still executes per the routing table.
5. Report what Gemini contributed, or say plainly that it added nothing. Gemini output is only a lead to be verified.

### Gemini tiers

Source: Artificial Analysis Intelligence Index v5.0.2, fetched 2026-11-27. Cost is USD per index task at API prices, not subscription quota. This is Google's own cost-efficiency frontier, separate from the GPT routing table.

| Gemini model | Score | Cost (USD/task) |
| --- | ---: | ---: |
| gemini-4-neon-low | 44.1 | 0.88 |
| gemini-4-neon-medium | 54.9 | 1.91 |
| gemini-4-neon-high | 59.8 | 3.74 |
| gemini-4-neon-xhigh | 61.5 | 6.45 |

Dropped: every Carbon and Argon tier (for example Carbon high scores 60.1 at $7.76 versus Neon high 59.8 at $3.74); Hydrogen xhigh (54.1 at $3.16, weaker and more expensive than Neon medium); Hydrogen high (51.0 at $1.87, only 2% cheaper than Neon medium but 3.9 points lower); Hydrogen low/medium (27/41, too weak for adviser work). Gemini 3.8 Flash has no index score and is explicit-only.

Difficulty below 1.5 selects neon-low; below 2.5 neon-medium; below 3.5 neon-high; otherwise neon-xhigh. Stakes at least 1.6 set a floor of neon-high and never lower xhigh. Stakes at least 2.5 stop automatic adviser calls with an emergency error. Non-finite or unavailable features use the default neon-high tier.

`codex-smart --gemini --gemini-role plan "task"` prints an independent plan; use `--gemini-role review` with a plan/design or `--gemini-role copy` with user-facing text/flows. The role flag requires `--gemini` and accepts only plan, review or copy. Omitting the role preserves the generic consultation prompt.

Without `--gemini-model`, the task is classified using the same selection as routing: Jev when `TYPESAFE_API_KEY` is set, otherwise Luna via Codex CLI (or force either with `--router`). Jev failure falls back to Luna; classifier failure or a missing Codex CLI uses neon-high with a warning. An explicit `--gemini-model gemini-4-neon-xhigh` skips classification. The tier, source and reasons print to stderr before agy; `--json` adds `tier: { model, source, reasons }` to the consultation JSON.

This consults agy without launching the Codex task. `--gemini` cannot be combined with `--route`, `--model`, `--effort`, `--doctor` or `--models`; `--gemini-model` requires `--gemini`.

The exact agy invocation (with `<consultation prefix>` expanded to the text below and two trailing newlines) is:

```sh
agy -p "<consultation prefix><role preamble><task>" --output-format json --mode plan --model gemini-4-neon-high --print-timeout 10m
```

The selected role preamble follows the prefix and precedes the task; without a role it is empty. The consultation prefix is exactly this text followed by `\n\n` (two newline characters):

```text
This is a read-only consultation, not an implementation task. Do NOT create an implementation plan or any artifact, do not modify any files, and do not ask for approval. Answer directly and completely in your reply.
```

`--mode plan` is mandatory: omitting or misspelling it falls back to auto mode, which edits files. Never add `--disable-slash-commands`: agy 1.5.18 silently disables plan mode with that flag. Without the consultation prefix, agy writes an implementation plan and waits for approval. The prefix asks for a complete direct reply with no artifacts or approval step.

The adapter parses JSON after any stdout preamble. It requires exit 0, `status: "SUCCESS"` and a nonempty `response`. It uses `response`, `status`, `conversation_id`, `usage` and `denied_actions`; wrapper JSON exposes these as `response`, `status`, `conversationId`, `usage` and `deniedActions`, plus `model` and `tier`. Denied actions are also listed in text output. Authentication errors tell the user to sign in; timeouts and unsuccessful or malformed output fail without launching Codex. Input including the prefix and role preamble is limited to 28,000 characters; the subprocess timeout is 12 minutes.

The child environment is copied and scrubbed: every variable whose name matches `/(KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL)/i` is removed unless it starts with `GEMINI_` or `GOOGLE_`. Thus `TYPESAFE_API_KEY` and OpenAI keys never reach agy; `PATH` and Google/Gemini credentials remain. agy runs in the current directory with no shell and empty stdin.

Install the [Antigravity CLI](https://antigravity.google/docs/getting-started?tab=cli) and have the user run `agy` once in a terminal to sign in. Gemini 4 Neon needs Google AI Pro; free accounts get Gemini 4 Hydrogen and 3.8 Flash. Example slugs: `gemini-4-neon-high` (fallback default), `gemini-4-neon-xhigh`, `gemini-4-carbon-high`, `gemini-4-hydrogen-high`, `gemini-3.8-flash-low`. `AGY_BIN` overrides executable discovery. Otherwise Windows checks `%LOCALAPPDATA%/agy/bin/agy.exe` then `PATH`; other platforms check `PATH` then `~/.local/bin/agy`.

## Requirements

- Node.js 18 or newer, and `zsh` for the `bin/codex-smart` launcher
- Codex CLI on `PATH`, or `CODEX_BIN` set to its executable path
- An authenticated Codex CLI session (`codex login`)
- For Gemini consultation only: Antigravity CLI (`agy`) installed and signed in once in a terminal by the user; set `AGY_BIN` if needed. Gemini 4 Neon requires Google AI Pro; free accounts get Gemini 4 Hydrogen and 3.8 Flash. `--gemini` does not require Codex.

On macOS the router also finds the Codex CLI bundled with the ChatGPT or Codex desktop app, under `/Applications/ChatGPT.app/Contents/Resources/codex-cli/`.

## Install

```zsh
git clone https://github.com/a3401222006-bit/codex-smart-router.git
cd codex-smart-router
mkdir -p ~/.local/bin
ln -sf "$PWD/bin/codex-smart" ~/.local/bin/codex-smart
```

Make sure `~/.local/bin` is on your `PATH`.

To use it as a Codex skill, copy or link the repository to `~/.agents/skills/codex-smart-router`.

## Usage

```zsh
codex-smart "Review this pull request and identify likely regressions"
codex-smart --route "Rename one variable in a TypeScript file"   # show the choice only
codex-smart --route --json "Explain this stack trace"           # includes features and reasons
codex-smart --route --router luna "Fix the login button"     # force the Codex classifier
codex-smart --model gpt-6.1-sol --effort max "Hard task"       # explicit, no routing call
codex-smart --gemini --gemini-role plan "Choose an architecture under these constraints" # independent advice
codex-smart --gemini --gemini-role review --json "Review this design: ..."             # structured consultation
codex-smart --gemini --gemini-model gemini-4-hydrogen-high "task" # choose Gemini model
codex-smart --models                                            # print the routing table
codex-smart --doctor                                            # CLI discovery, no API call
```

An explicit `--model`/`--effort` pair that is off the frontier still runs, with a warning pointing to a cheaper pair.

## Important limitation

This launches the **Codex CLI**. It cannot change the model or reasoning-effort picker inside an already-open ChatGPT/Codex desktop conversation.

## Safety and cost notes

- Only the task text is used for routing. The routing call runs read-only and ephemeral, and is told not to inspect files or use tools.
- With Jev, routing uses no Codex quota; Jev bills per input token (about 600 tokens per route). Without it, routing uses the cheapest Codex row (GPT-6 Luna / low). Skip routing with `--model`.
- `TYPESAFE_API_KEY` is read from the environment and sent only in the `Authorization` header.
- Model availability, quotas and model names are controlled by your Codex plan and may change.

## Test

```zsh
zsh tests/smoke.zsh
```

## License

MIT. See [LICENSE](LICENSE).
