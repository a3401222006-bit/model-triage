# model-triage
[English](README.md) | 简体中文

（原名 `codex-smart-router`；旧命令 `codex-smart` 仍可作为别名使用。）

为 Codex CLI 提供注重成本的路由，并通过 Antigravity CLI（`agy`）让 Gemini 担任军师，审阅非代码工作：Claude 主导并验证，Gemini 提建议，GPT/Codex 执行。低成本分类器会描述任务（类型、难度、风险等级、明确的完成条件、复杂决策和面向用户的文案），固定分诊规则选出最有可能完成任务且成本最低的模型和推理强度，然后以此选择启动交互式 Codex CLI。设置了 `TYPESAFE_API_KEY` 时，分类器使用 [Jev](https://docs.typesafe.ai)（一次 HTTP 调用，不消耗 Codex 用量）；否则通过 Codex 使用 GPT-6.1 Terra / low。项目还提供一个 Codex skill（`SKILL.md`），可在聊天中推荐模型。

## 路由表

来源：Artificial Analysis Intelligence Index v5.0.2，获取于 2026-11-27；成本是按 API 价格计算的每项指数任务美元费用，并非 Plus 配额。

分数是能力指数。幻觉率是 AA-Omniscience 幻觉率（小数）；分钟是每项指数任务所需时间。ChatGPT Plus 各档位的配额消耗尚未公开，也未得到验证。选出的性价比前沿中，分数和成本均严格递增。

| 路由 | 分数 | 美元/任务 | 幻觉率 | 分钟 |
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

已排除：GPT-6.1 Sol 和 GPT-6 Astra 系列（均被 6.2 Sol 支配；例如 6.2 Sol / medium 得分 52.4、成本 $0.41，而 6.1 Sol / xhigh 得分 52.4、成本 $0.76；6.2 Astra / xhigh 得分 61.8、成本 $2.52，而 6 Astra / max 得分 56.9、成本 $6.25）；Luna medium-max（Terra / low 得分 29.4、成本 $0.071，只多花 $0.03 就能超过或接近它们，幻觉率还只有一半）；Terra xhigh/max（6.2 Sol / medium 成本相同，得分更高）；6.2 Sol / low（得分 40.6、成本 $0.184，幻觉率 0.66、FrontierCode 0.31，低于 Terra / medium）；6.2 Astra low/medium（被 6.2 Sol 支配）；6.2 Astra / max（相比 xhigh 得分只高 0.4，成本却高 59%，耗时为 16.1 分钟而非 8.8 分钟）；GPT-6 Sol 和所有 GPT-5.6 档位。这些组合仍可通过显式指定使用。

## 分诊

分类器描述类型、难度（0 为极简单，4 为极难）和风险等级（0 为无风险，3 为危急紧急情况）。固定规则选择起始路由；以下阈值均不含边界值：

| 类型 | 按难度 d 选择的起始路由 |
| --- | --- |
| 机械操作、语言 | d<1: Luna / low; d<2: 6.1 Terra / low; d<2.5: 6.1 Terra / medium; d<3.5: 6.1 Terra / high; 否则: 6.2 Sol / medium |
| 知识 | d<1.5: 6.1 Terra / medium; d<2.5: 6.2 Sol / medium; d<3.5: 6.2 Sol / xhigh; 否则: 6.2 Astra / high |
| 编码、推理 | d<1.5: 6.1 Terra / high; d<2.5: 6.2 Sol / medium; d<3.5: 6.2 Sol / high; 否则: 6.2 Astra / high |
| 安全 | d<1.5: 6.2 Sol / medium; d<2.5: 6.2 Sol / xhigh; d<3.5: 6.2 Astra / high; 否则: 6.2 Astra / xhigh |

风险等级只会根据路由在性价比前沿中的排名提高路由档位：

- 风险等级至少为 1.6（账号、密钥、网络或系统配置、金钱、个人数据、需要提交或部署的工作）：非安全工作保底 6.2 Sol / high，安全工作保底 6.2 Sol / xhigh。
- 风险等级至少为 2.5（正在发生的安全事件、账号失陷、数据丢失、必需系统宕机）：非安全工作保底 6.2 Astra / high，安全工作保底 6.2 Astra / xhigh。紧急情况绝不会路由到 max 档位。
- 风险等级至少为 1.6 的知识类工作会增加：`high-stakes facts: verify against primary sources, do not rely on model memory`。

如果类型或难度的置信度低于 0.5，则使用 gpt-6.2-sol / medium；风险等级保底仍然生效。分类器输出格式错误时，风险等级视为未知，并使用故障安全默认值 gpt-6.2-sol / high、normal 模式，且不使用军师。

Astra 在安全方面的领先优势是在上一代模型上测得的（6 Astra 对比 6.1 Sol：ExploitBench 新漏洞移植 39.0% 对 21.5%，ExploitGym 42.4% 对 35.1%）；目前还没有 6.2 的安全数据。

Codex 分类器使用 gpt-6.1-terra / low；Luna 的能力不足以对风险等级进行分诊。使用 `--router jev` 或 `--router codex`；`--router luna` 仍是 `codex` 的向后兼容别名，来源会显示为 `codex`。设置 `TYPESAFE_API_KEY` 时默认使用 Jev，否则使用 Codex。

### Plan 和 goal 模式（交互式 Codex）

Codex 有两种交互模式：`/plan` 在行动前设计方案，`/goal` 持续朝固定目标工作，并在停止前核查证据。分诊也会返回一个 `mode`：

| 模式 | 何时使用 | 原因 |
| --- | --- | --- |
| normal | 难度低于 2，或风险等级为 2.5+ | 小任务两者都不需要。紧急情况应亲自逐步处理，而非自主运行。 |
| plan | 难度 2+，没有可检验的完成标准 | 先明确范围和完成条件（“优化代码”、“设计架构”、“登录按钮没反应”）。 |
| goal | 难度 2+，有可检验的完成标准（`clear_done` 0.7+） | 例如“……直到 pytest 通过”、“……由 tests/test_capture.py 验证”。 |
| plan-then-goal | 条件与 goal 相同，但风险等级为 1.6+ | 运行前先审阅计划。 |

`clear_done` 是 Jev 的 noul 值（或 Codex 的布尔值）：任务是否说明了可以客观验证的完成条件？每次请求只提交一个任务；将多个任务放在同一个状态中会让答案变得模糊。模式只是建议；此工具不会替你切换模式。

使用 Jev 的决策示例：

| 任务 | 路由 | 原因 |
| --- | --- | --- |
| 将 README 中的 “colour” 替换为 “color” | gpt-6-luna / low | 机械操作，难度 0.4 |
| 将简历翻译成英文 | gpt-6.1-terra / low | 语言，难度 1.4 |
| 毕业后我可以在英国待多久？ | gpt-6.2-sol / high | 知识，难度 1.0，风险等级 2.0 保底；核实一手来源 |
| 推导脉冲 PCM 单元的瞬态热方程 | gpt-6.2-astra / high | 推理，难度 3.8 |
| 检查明天要交的课程作业代码是否有 bug | gpt-6.2-sol / high | 风险等级 2.0 保底 |
| 收到未知地点登录警报，仓库中有 API 密钥 | gpt-6.2-astra / xhigh | 安全紧急情况，风险等级 2.9 |

Jev 调用失败时会发出警告并回退到 Codex。Codex 调用失败（认证、配额、网络）时会停止，不会启动任务。分类结果格式错误时会回退到 `gpt-6.2-sol / high`，来源为 `fallback`。

分数是通用基准测试结果，不能保证适用于任何特定任务；实际套餐用量也可能不与成本列成比例。新数据发布后，请同时更新 `scripts/router.mjs` 中的 `ROUTES` 和 `SKILL.md` 中的表格；有测试会检查两者是否一致。

## Gemini 作为军师

Claude 主导：负责思考、决策和验证。Gemini 对计划提出建议并审阅非代码工作；GPT/Codex 按现有路由表执行。Gemini 从不审阅代码，也不核查事实或数字；代码审查由 Claude 和 GPT/Codex 完成。它不写代码，也不编辑文件。

军师角色包括：

- **plan:** 为复杂决策提供独立方案：方案选择、架构、跨模块设计或规划。触发条件：`decision >= 0.7` 且难度至少为 2。
- **copy:** 对面向用户的文案和交互提出建议：更清晰、更简短的 UI 文本，以及符合用户意图的流程和消息。触发条件：`copy >= 0.7`。
- **review:** 对计划、设计或方案提供第二意见：找出疏漏、风险、遗漏情况和更简单的替代方案。触发条件：风险等级至少为 1.6 且难度至少为 2，并且尚未选中 plan。提供计划或设计供其审阅，切勿提供代码或需要核查的事实/数字。

`decision` 和 `copy` 是 0 到 1 之间的概率（默认为 0；Jev noul 值或 Codex 布尔值）。角色可以组合，顺序为 plan、copy、review。风险等级达到 2.5 或以上时不使用军师角色：紧急情况应亲自处理。分诊返回 `adviser: 'gemini' | null`、`adviserRoles` 和 `geminiModel`。GPT 模型、推理强度和模式路由保持不变。

对于 plan 角色：

1. 主导者先写出自己的计划，再看 Gemini 的计划：先看别人的计划会影响判断。
2. 只向 Gemini 提供问题、背景、约束和验收标准，绝不提供主导者的计划。
3. 比较 Gemini 提出而你没有想到的想法（说明采纳或拒绝的理由）、它提出的风险、存在的冲突及其解决方式。
4. 将发现合并到最终计划中；GPT/Codex 仍按路由表执行。
5. 说明 Gemini 做出了什么贡献；如果没有贡献，也要直说。Gemini 的输出只是有待验证的线索。

### Gemini 档位

来源：Artificial Analysis Intelligence Index v5.0.2，获取于 2026-11-27。成本是按 API 价格计算的每项指数任务美元费用，并非订阅配额。这是 Google 自身的性价比前沿，独立于 GPT 路由表。

| Gemini 模型 | 分数 | 成本（美元/任务） |
| --- | ---: | ---: |
| gemini-4-neon-low | 44.1 | 0.88 |
| gemini-4-neon-medium | 54.9 | 1.91 |
| gemini-4-neon-high | 59.8 | 3.74 |
| gemini-4-neon-xhigh | 61.5 | 6.45 |

已排除：所有 Carbon 和 Argon 档位（例如 Carbon high 得分 60.1、成本 $7.76，而 Neon high 得分 59.8、成本 $3.74）；Hydrogen xhigh（得分 54.1、成本 $3.16，比 Neon medium 更弱且更贵）；Hydrogen high（得分 51.0、成本 $1.87，只比 Neon medium 便宜 2%，但低 3.9 分）；Hydrogen low/medium（27/41，能力不足以担任军师）。Gemini 3.8 Flash 没有指数得分，只能显式指定。

难度低于 1.5 时选择 neon-low；低于 2.5 选择 neon-medium；低于 3.5 选择 neon-high；否则选择 neon-xhigh。风险等级至少为 1.6 时保底 neon-high，且绝不会降低 xhigh。风险等级至少为 2.5 时，停止自动调用军师并返回紧急情况错误。特征值非有限数或不可用时，使用默认的 neon-high 档位。

`model-triage --gemini --gemini-role plan "task"` 会输出独立计划；使用 `--gemini-role review` 配合计划/设计，或使用 `--gemini-role copy` 配合面向用户的文本/流程。角色标志要求同时使用 `--gemini`，且只接受 plan、review 或 copy。不指定角色时保留通用咨询提示词。

不指定 `--gemini-model` 时，任务会使用与路由相同的选择方式进行分类：设置了 `TYPESAFE_API_KEY` 时使用 Jev，否则通过 Codex CLI 使用 Codex 分类器（gpt-6.1-terra / low）（也可用 `--router` 强制选择）。Jev 失败时回退到 Codex；分类器失败或找不到 Codex CLI 时，发出警告并使用 neon-high。显式指定 `--gemini-model gemini-4-neon-xhigh` 会跳过分类。档位、来源和原因会在调用 agy 前输出到 stderr；`--json` 会在咨询结果的 JSON 中加入 `tier: { model, source, reasons }`。

这会咨询 agy，但不会启动 Codex 任务。`--gemini` 不能与 `--route`、`--model`、`--effort`、`--doctor` 或 `--models` 组合使用；`--gemini-model` 要求同时使用 `--gemini`。

实际调用 agy 的命令如下（将 `<consultation prefix>` 展开为下文，并在末尾加两个换行符）：

```sh
agy -p "<consultation prefix><role preamble><task>" --output-format json --mode plan --model gemini-4-neon-high --print-timeout 10m
```

选定角色的前导文字位于前缀之后、任务之前；不指定角色时为空。咨询前缀的确切内容为以下文本，后接 `\n\n`（两个换行符）：

```text
This is a read-only consultation, not an implementation task. Do NOT create an implementation plan or any artifact, do not modify any files, and do not ask for approval. Answer directly and completely in your reply.
```

`--mode plan` 是必需的：省略或拼错会回退到自动模式，导致文件被编辑。绝不要添加 `--disable-slash-commands`：agy 1.5.18 会在使用该标志时静默禁用 plan 模式。没有咨询前缀时，agy 会写出实施计划并等待批准。该前缀要求直接给出完整答复，不生成产物，也不需要批准步骤。

适配器会解析 stdout 中任何前导内容之后的 JSON。它要求退出码为 0、`status: "SUCCESS"` 且 `response` 非空。它使用 `response`、`status`、`conversation_id`、`usage` 和 `denied_actions`；包装后的 JSON 将其分别暴露为 `response`、`status`、`conversationId`、`usage` 和 `deniedActions`，另外还有 `model` 和 `tier`。被拒绝的操作也会列在文本输出中。认证错误会提示用户登录；超时、失败或输出格式错误时不会启动 Codex。包含前缀和角色前导文字的输入限制为 28,000 个字符；子进程超时时间为 12 分钟。

子进程环境会先复制再清理：删除名称匹配 `/(KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL)/i` 的所有变量，除非名称以 `GEMINI_` 或 `GOOGLE_` 开头。因此 `TYPESAFE_API_KEY` 和 OpenAI 密钥绝不会传给 agy；`PATH` 和 Google/Gemini 凭据会保留。agy 在当前目录运行，不使用 shell，stdin 为空。

安装 [Antigravity CLI](https://antigravity.google/docs/getting-started?tab=cli)，并让用户在终端中运行一次 `agy` 以登录。Gemini 4 Neon 需要 Google AI Pro；免费账号可使用 Gemini 4 Hydrogen 和 3.8 Flash。slug 示例：`gemini-4-neon-high`（默认回退值）、`gemini-4-neon-xhigh`、`gemini-4-carbon-high`、`gemini-4-hydrogen-high`、`gemini-3.8-flash-low`。`AGY_BIN` 可覆盖可执行文件的查找结果。否则，Windows 先检查 `%LOCALAPPDATA%/agy/bin/agy.exe`，再检查 `PATH`；其他平台先检查 `PATH`，再检查 `~/.local/bin/agy`。

## 环境要求

- Node.js 18 或更新版本，macOS/Linux 启动器（`bin/model-triage`）需要 `zsh`；Windows 使用 `bin/model-triage.cmd`
- `PATH` 中有 Codex CLI，或将 `CODEX_BIN` 设置为其可执行文件路径。GPT-6.2 需要 Codex CLI 0.167 或更新版本；较旧的 CLI 会返回 `model_not_in_accessible_catalog`。使用 `npm install -g @openai/codex@latest` 更新。
- 已登录的 Codex CLI 会话（`codex login`）
- 仅 Gemini 咨询需要：安装 Antigravity CLI（`agy`），并由用户在终端中登录一次；必要时设置 `AGY_BIN`。Gemini 4 Neon 需要 Google AI Pro；免费账号可使用 Gemini 4 Hydrogen 和 3.8 Flash。`--gemini` 不需要 Codex。

在 macOS 上，路由器也能找到 ChatGPT 或 Codex 桌面应用自带的 Codex CLI，位于 `/Applications/ChatGPT.app/Contents/Resources/codex-cli/`。

## 安装

### macOS / Linux（zsh 或 bash）

```sh
git clone https://github.com/a3401222006-bit/model-triage.git ~/model-triage
mkdir -p ~/.local/bin
ln -sf ~/model-triage/bin/model-triage ~/.local/bin/model-triage
model-triage --models
```

`~/.local/bin` 必须位于 `PATH` 中（例如，将 `export PATH="$HOME/.local/bin:$PATH"` 加入 `~/.zshrc` 或 `~/.bashrc`）。启动器需要 zsh（macOS 默认自带；Debian/Ubuntu 上可用 `sudo apt install zsh` 安装）。没有 zsh 时，可直接运行 `node ~/model-triage/scripts/router.mjs` 或为其设置别名。

### Windows（PowerShell）

```powershell
git clone https://github.com/a3401222006-bit/model-triage.git "$HOME\model-triage"
$bin = "$HOME\model-triage\bin"
$userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
if (($userPath -split ';') -notcontains $bin) { [Environment]::SetEnvironmentVariable('Path', "$userPath;$bin", 'User') }
```

打开一个新终端并运行 `model-triage --models`。`bin\model-triage.cmd` 是 Windows 启动器。请在自己的终端中执行 PATH 设置步骤；沙箱内或打包应用（如 MSIX 桌面应用）中的工具可能会重定向对用户 PATH 的写入，导致你的终端无法看到更改。

### Windows（cmd.exe）

```bat
git clone https://github.com/a3401222006-bit/model-triage.git "%USERPROFILE%\model-triage"
"%USERPROFILE%\model-triage\bin\model-triage.cmd" --models
```

通过“设置 → 系统 → 关于 → 高级系统设置 → 环境变量”将 `%USERPROFILE%\model-triage\bin` 加入用户 PATH，或使用上面的 PowerShell 代码片段。

### 不安装直接运行

在任何装有 Node 18+ 的操作系统上，从克隆的仓库中运行 `node scripts/router.mjs --models`。

### 作为 agent skill

- Codex：将仓库链接或复制到 `~/.agents/skills/model-triage`。在 macOS/Linux 上运行 `mkdir -p ~/.agents/skills && ln -s ~/model-triage ~/.agents/skills/model-triage`。在 Windows PowerShell 中，先创建 `$HOME\.agents\skills`，再运行 `New-Item -ItemType Junction -Path "$HOME\.agents\skills\model-triage" -Target "$HOME\model-triage"`。
- Claude Code：以同样的方式将仓库链接或复制到 `~/.claude/skills/model-triage`。入口是 `SKILL.md`。

### 更新

运行 `git -C ~/model-triage pull`（Windows：`git -C "$HOME\model-triage" pull`）。

### 让 AI agent 安装

将以下提示词粘贴到 Claude Code、Codex 或其他能在你的机器上运行 shell 命令的编码 agent 中。

```text
在这台机器上安装 model-triage：
1. 检测操作系统和 shell。检查 node --version 是否为 18 或更新版本，以及 git 是否存在。如果缺少任一要求，请停止并报告；未经我同意，不要安装 Node。
2. 将 https://github.com/a3401222006-bit/model-triage.git 克隆到 ~/model-triage；如果该目录已存在，则在其中运行 git pull。
3. 按克隆仓库的 README 中 Install 章节对应的步骤安装：在 macOS/Linux 上链接启动器，或在 Windows 上将 bin 目录加入用户 PATH。如果我提出要求，还要将仓库链接为 Codex 的 skill，路径为 ~/.agents/skills/model-triage，和/或 Claude Code 的 skill，路径为 ~/.claude/skills/model-triage。
4. 使用 model-triage --models 和 model-triage --doctor 验证；Windows 上请使用新 shell，并粘贴输出。
5. 报告是否安装了 Codex CLI 及其版本。GPT-6.2 需要 0.167 或更新版本；如有必要，建议运行 npm install -g @openai/codex@latest，但让我自己运行。报告是否已完成 codex login，以及是否存在用于可选 Gemini 功能的 agy。
6. 绝不要将 API 密钥或令牌写入文件。如果我想使用可选的 Jev 分类器，应将 TYPESAFE_API_KEY 设为环境变量。
7. 如果你运行在沙箱或打包应用中，对用户 PATH 或主目录的写入可能被重定向，请告诉我在自己的终端中执行 PATH 设置步骤。
```

## 用法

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

显式指定的 `--model`/`--effort` 组合即使不在性价比前沿上也能运行，但会发出警告，指出更便宜的组合。

## 重要限制

此工具启动的是 **Codex CLI**，无法更改已经打开的 ChatGPT/Codex 桌面会话中的模型或推理强度选择器。

## 安全与成本说明

- 路由只使用任务文本。路由调用以只读、临时方式运行，并被告知不要检查文件或使用工具。
- 使用 Jev 时，路由不消耗 Codex 配额；Jev 按输入 token 计费（每次路由约 600 token）。不使用 Jev 时，路由使用 GPT-6.1 Terra / low 作为 Codex 分类器。使用 `--model` 可跳过路由。
- `TYPESAFE_API_KEY` 从环境中读取，仅在 `Authorization` 头中发送。
- 模型可用性、配额和模型名称由你的 Codex 套餐决定，可能发生变化。

## 测试

```zsh
zsh tests/smoke.zsh
```

## 许可证

MIT。参见 [LICENSE](LICENSE)。
