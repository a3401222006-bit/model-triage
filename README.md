# model-triage
English | [简体中文](README.zh-CN.md)

(Formerly `codex-smart-router`; the old `codex-smart` command still works as an alias.)

Cost-aware routing for the Codex CLI, with Gemini via Antigravity CLI (`agy`) as an adviser and reviewer of non-code work: Claude leads and verifies, Gemini advises, GPT/Codex executes. A cheap classifier describes the task (kind, difficulty, stakes, clear finish condition, complex decision and user-facing copy), fixed triage rules pick the least costly model and reasoning effort likely to finish it, and the interactive Codex CLI starts with that choice. The classifier is [Jev](https://docs.typesafe.ai) when `TYPESAFE_API_KEY` is set (one HTTP call, no Codex usage), otherwise GPT-6.1 Terra / low via Codex. It also ships as a Codex skill (`SKILL.md`) that recommends a model inside a chat.

## Routing table

Source: Artificial Analysis Intelligence Index v5.0.2, fetched 2026-11-27; cost = USD per index task at API prices, not Plus quota.

Score is the capability index. Halluc. is the AA-Omniscience hallucination rate (a fraction); Min is time per index task. ChatGPT Plus per-tier quota consumption is unpublished and unverified. The selected frontier has strictly increasing score and cost.

| Route | Score | USD/task | Halluc. | Min |
| --- | ---: | ---: | ---: | ---: |
| gpt-6-luna / low | 9.7 | 0.005 | 0.85 | 0.5 |
| gpt-6.1-terra / low | 29.4 | 0.071 | 0.42 | 1.3 |
| gpt-6.1-terra / medium | 38.1 | 0.169 | 0.40 | 3.0 |
| gpt-6.1-terra / high | 42.5 | 0.259 | 0.37 | 4.6 |
| gpt-6.2-sol / medium | 52.4 | 0.406 | 0.61 | 3.9 |
| gpt-6.2-sol / high | 54.8 | 0.564 | 0.60 | 5.9 |
| gpt-6.2-sol / xhigh | 55.6 | 0.648 | 0.56 | 7.0 |
| gpt-6.2-sol / max | 57.3 | 1.014 | 0.55 | 11.2 |
| gpt-6.2-astra / high | 60.3 | 2.074 | 0.58 | 6.8 |
| gpt-6.2-astra / xhigh | 61.8 | 2.521 | 0.58 | 8.8 |

Dropped: GPT-6.1 Sol and GPT-6 Astra families (all dominated by 6.2 Sol; for example 6.2 Sol / medium scores 52.4 at $0.41 versus 6.1 Sol / xhigh at 52.4 and $0.76; 6.2 Astra / xhigh scores 61.8 at $2.52 versus 6 Astra / max at 56.9 and $6.25); Luna medium-max (Terra / low at 29.4 and $0.071 beats or nearly matches them for +$0.03 with half the hallucination); Terra xhigh/max (6.2 Sol / medium scores higher at the same cost); 6.2 Sol / low (40.6 at $0.184, hallucination 0.66 and FrontierCode 0.31, below Terra / medium); 6.2 Astra low/medium (dominated by 6.2 Sol); 6.2 Astra / max (+0.4 over xhigh for +59% cost and 16.1 versus 8.8 minutes); GPT-6 Sol and all GPT-5.6 tiers. These pairs remain available as explicit overrides.

## Triage

The classifier describes kind, difficulty (0 trivial to 4 very hard) and stakes (0 none to 3 critical emergency). Fixed rules select the starting route; each threshold below is exclusive:

| Kind | Starting route by difficulty d |
| --- | --- |
| mechanical, language | d<1: Luna / low; d<2: 6.1 Terra / low; d<2.5: 6.1 Terra / medium; d<3.5: 6.1 Terra / high; otherwise: 6.2 Sol / medium |
| knowledge | d<1.5: 6.1 Terra / medium; d<2.5: 6.2 Sol / medium; d<3.5: 6.2 Sol / xhigh; otherwise: 6.2 Astra / high |
| coding, reasoning | d<1.5: 6.1 Terra / high; d<2.5: 6.2 Sol / medium; d<3.5: 6.2 Sol / high; otherwise: 6.2 Astra / high |
| security | d<1.5: 6.2 Sol / medium; d<2.5: 6.2 Sol / xhigh; d<3.5: 6.2 Astra / high; otherwise: 6.2 Astra / xhigh |

Stakes only raise the route, using its rank in the frontier:

- Stakes at least 1.6 (accounts, keys, network or system configuration, money, personal data, work to be submitted or deployed): floor of 6.2 Sol / high for non-security work, 6.2 Sol / xhigh for security.
- Stakes at least 2.5 (active security incident, account compromise, data loss, a needed system down): floor of 6.2 Astra / high for non-security work, 6.2 Astra / xhigh for security. Emergencies never route to max tiers.
- Knowledge work with stakes at least 1.6 adds: `high-stakes facts: verify against primary sources, do not rely on model memory`.

If kind or difficulty confidence is below 0.5, use gpt-6.2-sol / medium; the stakes floor still applies. Malformed classifier output leaves stakes unknown and uses the fail-safe gpt-6.2-sol / high, normal mode, and no adviser.

Astra's security lead was measured on the previous generation (6 Astra vs 6.1 Sol: ExploitBench novel-vulnerability port 39.0% vs 21.5%, ExploitGym 42.4% vs 35.1%); no 6.2 security data is available yet.

The Codex classifier is gpt-6.1-terra / low; Luna is too weak to triage stakes. Use `--router jev` or `--router codex`; `--router luna` remains a backward-compatible alias for `codex`, and sources report `codex`. Jev is the default when `TYPESAFE_API_KEY` is set, otherwise Codex.

### Plan and goal modes (interactive Codex)

Codex has two interactive modes: `/plan` designs before acting, and `/goal` keeps working toward a fixed objective, auditing evidence before it stops. Triage also returns a `mode`:

| Mode | When | Why |
| --- | --- | --- |
| normal | difficulty below 2, or stakes 2.5+ | Small tasks need neither. An emergency stays hands-on, step by step, rather than running autonomously. |
| plan | difficulty 2+, no checkable finish line | Pin down scope and a finish condition first ("optimise the code", "design the architecture", "the login button does nothing"). |
| goal | difficulty 2+, a checkable finish line (`clear_done` 0.7+) | e.g. "…until pytest passes", "…verified by tests/test_capture.py". |
| plan-then-goal | as goal, but stakes 1.6+ | Review the plan before letting it run. |

`clear_done` is a Jev noul (or a Codex boolean): does the task state a finish condition someone could verify objectively? Ask it with one task per request; batching several tasks into one state blurs the answers. Modes are recommendations; this helper does not switch modes for you.

Example decisions with Jev:

| Task | Route | Why |
| --- | --- | --- |
| Replace "colour" with "color" in the README | gpt-6-luna / low | mechanical, difficulty 0.4 |
| Translate a CV into English | gpt-6.1-terra / low | language, difficulty 1.4 |
| How long can I stay in the UK after graduating? | gpt-6.2-sol / high | knowledge, difficulty 1.0, stakes 2.0 floor; verify primary sources |
| Derive the transient heat equation for a pulsed PCM cell | gpt-6.2-astra / high | reasoning, difficulty 3.8 |
| Check tomorrow's coursework code for bugs | gpt-6.2-sol / high | stakes 2.0 floor |
| Unknown-location login alert, API keys in the repo | gpt-6.2-astra / xhigh | security emergency, stakes 2.9 |

A failed Jev call falls back to Codex with a warning. A failed Codex call (auth, quota, network) stops without starting the task. A malformed classification falls back to `gpt-6.2-sol / high` with source `fallback`.

Scores are general benchmark results, not a guarantee for any specific task, and actual plan usage may not scale with the cost column. When new data is published, update `ROUTES` in `scripts/router.mjs` and the table in `SKILL.md` together; a test checks that they match.

## Gemini as adviser

Claude leads: it thinks, decides and verifies. Gemini advises on plans and reviews non-code work; GPT/Codex executes according to the existing routing table. Gemini never reviews code and does not check facts or numbers; code review is done by Claude and GPT/Codex. It writes no code and edits no files.

The adviser roles are:

- **plan:** an independent plan for a complex decision: approach selection, architecture, cross-module design or planning. Trigger: `decision >= 0.7` and difficulty at least 2.
- **copy:** advice on user-facing copy and interaction: clearer, shorter UI text, flows and messages that match what the user is trying to do. Trigger: `copy >= 0.7`.
- **review:** a second opinion on a plan, design or approach: gaps, risks, missed cases and simpler alternatives. Trigger: stakes at least 1.6 and difficulty at least 2, when plan is not already selected. Supply the plan or design to review, never code or facts/numbers to check.

`decision` and `copy` are probabilities from 0 to 1 (default 0; Jev noul or Codex boolean). Roles can combine, in plan, copy, review order. At stakes 2.5 or above there are no adviser roles: emergencies stay hands-on. Triage returns `adviser: 'gemini' | null`, `adviserRoles` and `geminiModel`. GPT model, effort and mode routing are unchanged.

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

`model-triage --gemini --gemini-role plan "task"` prints an independent plan; use `--gemini-role review` with a plan/design or `--gemini-role copy` with user-facing text/flows. The role flag requires `--gemini` and accepts only plan, review or copy. Omitting the role preserves the generic consultation prompt.

Without `--gemini-model`, the task is classified using the same selection as routing: Jev when `TYPESAFE_API_KEY` is set, otherwise the Codex classifier (gpt-6.1-terra / low) via Codex CLI (or force either with `--router`). Jev failure falls back to Codex; classifier failure or a missing Codex CLI uses neon-high with a warning. An explicit `--gemini-model gemini-4-neon-xhigh` skips classification. The tier, source and reasons print to stderr before agy; `--json` adds `tier: { model, source, reasons }` to the consultation JSON.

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

- Node.js 18 or newer, `zsh` for the macOS/Linux launcher (`bin/model-triage`); Windows uses `bin/model-triage.cmd`
- Codex CLI on `PATH`, or `CODEX_BIN` set to its executable path. GPT-6.2 needs Codex CLI 0.167 or newer; older CLIs get `model_not_in_accessible_catalog`. Update with `npm install -g @openai/codex@latest`.
- An authenticated Codex CLI session (`codex login`)
- For Gemini consultation only: Antigravity CLI (`agy`) installed and signed in once in a terminal by the user; set `AGY_BIN` if needed. Gemini 4 Neon requires Google AI Pro; free accounts get Gemini 4 Hydrogen and 3.8 Flash. `--gemini` does not require Codex.

On macOS the router also finds the Codex CLI bundled with the ChatGPT or Codex desktop app, under `/Applications/ChatGPT.app/Contents/Resources/codex-cli/`.

## Install

### macOS / Linux (zsh or bash)

```sh
git clone https://github.com/a3401222006-bit/model-triage.git ~/model-triage
mkdir -p ~/.local/bin
ln -sf ~/model-triage/bin/model-triage ~/.local/bin/model-triage
model-triage --models
```

`~/.local/bin` must be on `PATH` (for example, add `export PATH="$HOME/.local/bin:$PATH"` to `~/.zshrc` or `~/.bashrc`). The launcher needs zsh (the macOS default; install with `sudo apt install zsh` on Debian/Ubuntu). Without zsh, run `node ~/model-triage/scripts/router.mjs` directly or alias it.

### Windows (PowerShell)

```powershell
git clone https://github.com/a3401222006-bit/model-triage.git "$HOME\model-triage"
$bin = "$HOME\model-triage\bin"
$userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
if (($userPath -split ';') -notcontains $bin) { [Environment]::SetEnvironmentVariable('Path', "$userPath;$bin", 'User') }
```

Open a new terminal and run `model-triage --models`. `bin\model-triage.cmd` is the Windows launcher. Run the PATH step in your own terminal; tools inside sandboxed or packaged apps (such as MSIX desktop apps) may redirect user PATH writes so your terminal cannot see them.

### Windows (cmd.exe)

```bat
git clone https://github.com/a3401222006-bit/model-triage.git "%USERPROFILE%\model-triage"
"%USERPROFILE%\model-triage\bin\model-triage.cmd" --models
```

Add `%USERPROFILE%\model-triage\bin` to the user PATH via Settings → System → About → Advanced system settings → Environment Variables, or use the PowerShell snippet above.

### Without installing

From a clone, run `node scripts/router.mjs --models` on any OS with Node 18+.

### As an agent skill

- Codex: link or copy the repo to `~/.agents/skills/model-triage`. On macOS/Linux, run `mkdir -p ~/.agents/skills && ln -s ~/model-triage ~/.agents/skills/model-triage`. On Windows PowerShell, create `$HOME\.agents\skills` first, then run `New-Item -ItemType Junction -Path "$HOME\.agents\skills\model-triage" -Target "$HOME\model-triage"`.
- Claude Code: link or copy the repo to `~/.claude/skills/model-triage` the same way. `SKILL.md` is the entry.

### Update

Run `git -C ~/model-triage pull` (Windows: `git -C "$HOME\model-triage" pull`).

### Let an AI agent install it

Paste this prompt into Claude Code, Codex or another coding agent that can run shell commands on your machine.

```text
Install model-triage on this machine:
1. Detect the OS and shell. Check that node --version is 18 or newer and that git exists. If either requirement is missing, stop and report it; do not install Node without asking me.
2. Clone https://github.com/a3401222006-bit/model-triage.git into ~/model-triage, or run git pull there if it already exists.
3. Follow the matching installation steps in the Install section of the cloned README: link the launcher on macOS/Linux or add the bin directory to the user PATH on Windows. If I request it, also link the repo as a skill for Codex at ~/.agents/skills/model-triage and/or Claude Code at ~/.claude/skills/model-triage.
4. Verify with model-triage --models and model-triage --doctor, using a new shell on Windows, and paste the output.
5. Report whether Codex CLI is installed and its version. GPT-6.2 needs version 0.167 or newer; suggest npm install -g @openai/codex@latest if needed, but let me run it. Report whether codex login is done and whether agy is present for optional Gemini use.
6. Never write API keys or tokens to files. I should set TYPESAFE_API_KEY as an environment variable if I want the optional Jev classifier.
7. If you run inside a sandboxed or packaged app whose user PATH or home directory writes may be redirected, tell me to run the PATH step in my own terminal instead.
```

## Usage

```zsh
model-triage "Review this pull request and identify likely regressions"
model-triage --route "Rename one variable in a TypeScript file"   # show the choice only
model-triage --route --json "Explain this stack trace"           # includes features and reasons
model-triage --route --router codex "Fix the login button"     # force the Codex classifier
model-triage --model gpt-6.2-sol --effort high "Hard task"       # explicit, no routing call
model-triage --gemini --gemini-role plan "Choose an architecture under these constraints" # independent advice
model-triage --gemini --gemini-role review --json "Review this design: ..."             # structured consultation
model-triage --gemini --gemini-model gemini-4-hydrogen-high "task" # choose Gemini model
model-triage --models                                            # print the routing table
model-triage --doctor                                            # CLI discovery, no API call
```

An explicit `--model`/`--effort` pair that is off the frontier still runs, with a warning pointing to a cheaper pair.

## Important limitation

This launches the **Codex CLI**. It cannot change the model or reasoning-effort picker inside an already-open ChatGPT/Codex desktop conversation.

## Safety and cost notes

- Only the task text is used for routing. The routing call runs read-only and ephemeral, and is told not to inspect files or use tools.
- With Jev, routing uses no Codex quota; Jev bills per input token (about 600 tokens per route). Without it, routing uses GPT-6.1 Terra / low as the Codex classifier. Skip routing with `--model`.
- `TYPESAFE_API_KEY` is read from the environment and sent only in the `Authorization` header.
- Model availability, quotas and model names are controlled by your Codex plan and may change.

## Test

```zsh
zsh tests/smoke.zsh
```

## License

MIT. See [LICENSE](LICENSE).
