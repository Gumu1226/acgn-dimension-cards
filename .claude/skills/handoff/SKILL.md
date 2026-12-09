---
name: handoff
description: 本仓库开工接续或收工交接时使用：读当前进度、操作日志、待做任务单和对方未合并分支；收工时改写当前进度并记日志。项目方说“开工”“接上”“收工”“交接”或“我在 Codex/Gemini 那边定了…”时用。
---

# 开工接续 ／ 收工交接

规则原文在 AGENTS.md「多 AI 分工与交接」。Codex 照 AGENTS.md 做同样的事，这份 skill 只是 Claude Code 的快捷入口。

## 开工（参数为空或“开工”）

1. `git fetch origin && git pull`（在分支上则先看 main 比本分支新多少）。
2. 读 `docs/project/当前进度.md` 全文，`docs/project/操作日志.md` 最上面 3 条。
3. 列出 `docs/project/任务单/` 里状态为“待做”“进行中”的单子。
4. 查对方动静：
   - `git branch -r --sort=-committerdate | head`，看有无未合并的 `codex/` 分支；
   - `gh api 'repos/Gumu1226/acgn-dimension-cards/pulls?state=open'` 看未合并 PR；
   - `git log origin/main --format='%h %ad %(trailers:key=Agent,valueonly,separator=) %s' --date=short -10`。
5. 对照：日志或 git 里有、当前进度没反映的，指出来。
6. 用三五句话告诉项目方：线上是哪个版本、谁在做什么、下一步建议做哪件，并问一句“有没有在别处定了、这里还不知道的事”。

## 项目方转述别处定的事

当场写进当前进度「只在对话里定了、尚未落仓库的决定」，注明日期和是在哪边定的；能马上落实成规则或代码的，落实后删掉这一条。

## 收工（参数“收工”）

1. 改写 `docs/project/当前进度.md`：最后更新日期与 Claude、线上版本、进行中、待办、只在本机的东西、只在对话里定的事。整页改写，不追加。
2. 在操作日志顶部加一条（格式见日志开头），提交说明末尾 `Agent: Claude`。
3. 给 Codex 的活写成任务单（`docs/project/任务单/模板.md`），给 Gemini／Grok 的活用 `python3 scripts/ai-pack.py make` 生成提示词放进 `/mnt/project-files/` 或回复里。
4. 推送分支、开 PR；合并前问项目方。
