---
name: codex-smart-router
description: Recommend the cheapest Codex model and reasoning effort likely to succeed, triaged by task kind, difficulty and stakes — GPT-6 Luna for checkable light work, GPT-6.1 Terra and GPT-6.2 Sol/Astra for harder work, a higher floor for accounts, keys, network and emergencies — or route a new Codex CLI session; Claude leads, Gemini advises on plans and reviews non-code work, GPT executes.
---

# Codex Smart Router

Recommend the least costly model likely to succeed. Respect explicit model/effort choices and the host's available models.

## Requirements

GPT-6.2 needs Codex CLI 0.167 or newer; older CLIs get `model_not_in_accessible_catalog`. Update with `npm install -g @openai/codex@latest`.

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

## Triage: difficulty, kind and stakes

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

## Plan and goal modes (interactive Codex)

Codex has two interactive modes: `/plan` designs before acting, and `/goal` keeps working toward a fixed objective, auditing evidence before it stops. Triage also returns a `mode`:

| Mode | When | Why |
| --- | --- | --- |
| normal | difficulty below 2, or stakes 2.5+ | Small tasks need neither. An emergency stays hands-on, step by step, rather than running autonomously. |
| plan | difficulty 2+, no checkable finish line | Pin down scope and a finish condition first ("optimise the code", "design the architecture", "the login button does nothing"). |
| goal | difficulty 2+, a checkable finish line (`clear_done` 0.7+) | e.g. "…until pytest passes", "…verified by tests/test_capture.py". |
| plan-then-goal | as goal, but stakes 1.6+ | Review the plan before letting it run. |

`clear_done` is a Jev noul (or a Codex boolean): does the task state a finish condition someone could verify objectively? Ask it with one task per request; batching several tasks into one state blurs the answers. Modes are recommendations; this helper does not switch modes for you.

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

`codex-smart --gemini --gemini-role plan "task"` prints an independent plan; use `--gemini-role review` with a plan/design or `--gemini-role copy` with user-facing text/flows. The role flag requires `--gemini` and accepts only plan, review or copy. Omitting the role preserves the generic consultation prompt.

Without `--gemini-model`, the task is classified using the same selection as routing: Jev when `TYPESAFE_API_KEY` is set, otherwise the Codex classifier (gpt-6.1-terra / low) via Codex CLI (or force either with `--router`). Jev failure falls back to Codex; classifier failure or a missing Codex CLI uses neon-high with a warning. An explicit `--gemini-model gemini-4-neon-xhigh` skips classification. The tier, source and reasons print to stderr before agy; `--json` adds `tier: { model, source, reasons }` to the consultation JSON.

This consults agy without launching the Codex task. `--gemini` cannot be combined with `--route`, `--model`, `--effort`, `--doctor` or `--models`; `--gemini-model` requires `--gemini`.

The agy invocation is:

```sh
agy -p "<consultation prefix><role preamble><task>" --output-format json --mode plan --model gemini-4-neon-high --print-timeout 10m
```

The selected role preamble follows the prefix and precedes the task; without a role it is empty. The prefix is exactly the following text followed by two newline characters (`\n\n`):

```text
This is a read-only consultation, not an implementation task. Do NOT create an implementation plan or any artifact, do not modify any files, and do not ask for approval. Answer directly and completely in your reply.
```

`--mode plan` is mandatory; omitted or misspelled it falls back to auto mode, which edits files. Never add `--disable-slash-commands` (agy 1.5.18 silently disables plan mode). Without the prefix, agy writes an implementation plan and waits for approval.

agy JSON fields used are `response`, `status`, `conversation_id`, `usage`, `denied_actions`; the wrapper returns `model`, `response`, `status`, `conversationId`, `usage`, `deniedActions`, plus `tier` in CLI JSON. Success requires exit 0, `SUCCESS` and a nonempty response. The child environment drops names matching `/(KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL)/i` except `GEMINI_` and `GOOGLE_` prefixes, keeping Gemini credentials and PATH while withholding TypeSafe/OpenAI keys.

Require Antigravity CLI installed and signed in once in a terminal by the user; use `AGY_BIN` to override discovery. Gemini 4 Neon needs Google AI Pro; free accounts get Gemini 4 Hydrogen and 3.8 Flash. Slugs include `gemini-4-neon-high` (fallback default), `gemini-4-neon-xhigh`, `gemini-4-carbon-high`, `gemini-4-hydrogen-high`, `gemini-3.8-flash-low`. See [README](README.md#gemini-as-adviser) for installation and adapter details.

Outside an emergency, start at the route triage gives and move up one row only when the result is empty, shallow or self-contradictory. Do not escalate because the input is long. Recommend the selected frontier rows; keep dropped tiers for explicit overrides. Scores are general benchmark results, not a guarantee for a specific task, and actual plan usage may not scale with the cost column.

Reassess at each substantive task boundary and when difficulty materially changes. Suggest an upgrade or downgrade only when quality or cost would change meaningfully; give the target model, effort and reason once. Do not run a classifier on every turn. Continue the task while suggesting a switch.

Do not promise a switch will consume fewer tokens: actual usage and cost depend on the plan, model availability, reasoning effort, and response length. If the user sees no meaningful cost or quality difference, recommend staying with the current model rather than switching repeatedly.

In desktop chats, this skill cannot switch the active model. Point to the model picker or `/model` and `/reasoning`; never claim a switch happened. If the current model is unknown, make the recommendation conditional. Do not create chats or agents merely to route.

For a live CLI recommendation, run `node <skill-dir>/scripts/router.mjs --route --json "task"` only when requested. With `TYPESAFE_API_KEY` set it classifies the task with one Jev call (no Codex usage); otherwise, or if Jev fails, it uses a separate Codex call at gpt-6.1-terra / low (--router codex; legacy --router luna is an alias). For a new interactive CLI task, use `codex-smart`. Run `--models` to print the table. On auth, quota or access failure, report it and stop rather than silently downgrade. A malformed classification visibly falls back to gpt-6.2-sol / high with source fallback.
