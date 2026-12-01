# automation 里能引用哪些变量（2026-12-01）

> 结论：**提示词动作只能看到事件自己的 `CRAFT_*`**，看不到进程环境；`CRAFT_WH_*` webhook 密钥永远为空；认不出来的变量**保持原样**（不展开、不清空）。

## 为什么改

`prompt` 动作以前把**整个 `process.env`** 展开进提示词。桌面端的环境里装着连接用的 `CLAUDE_CODE_OAUTH_TOKEN` / API key —— 于是一条写着 `$CLAUDE_CODE_OAUTH_TOKEN` 的提示词会把**真 token 送给模型**，`$CRAFT_WH_SLACK_URL` 也会把 webhook 密钥解析出来。这既是泄密，也是把“文本”当“秘密存储”用。

## 现在三种动作各自能读到什么

| 动作 | 能引用的变量 | 值的形态 | 出处 |
| --- | --- | --- | --- |
| `prompt` | 事件的 `CRAFT_*` | **原文**，不做 shell 转义（提示词不是 shell） | `buildPromptEnv()` |
| `webhook` | 事件的 `CRAFT_*` + `CRAFT_WH_*`（来自真实环境） | 同上；JSON body 按**值**展开，不再 `JSON.parse(expand(JSON.stringify(body)))` | `buildWebhookEnv()` + `expandEnvVarsInJson()` |
| `script` | 事件的 `CRAFT_*` | 作为**环境变量**交给进程；经 `resolveScriptRuntime` argv spawn，**从不过 shell** | `buildScriptEnv()` |

常见的事件变量：`CRAFT_EVENT_TYPE`、`CRAFT_SESSION_ID`、`CRAFT_SESSION_NAME`、`CRAFT_PROMPT`、`CRAFT_MESSAGE`、`CRAFT_TITLE`、`CRAFT_TOOL_INPUT`、`CRAFT_TOOL_RESPONSE`、`CRAFT_ERROR` 等。

## 三条规则

1. **只展开一次**：`$A` 的展开结果里若还含 `$B`，`$B` **不会**再被展开。所以把会话名写成 `$CRAFT_WH_SLACK_URL` 也拉不出密钥。
2. **`CRAFT_WH_*` 在 `prompt` 里一律置空**：写进去也拿不到值，作者立刻能看出没生效（不是“悄悄保留成字面量”让人以为有值）。
3. **认不出来的变量保持原样**（`$UA`、`$HOME`、`$5` 都原样留着）。这是**与上游 0.15.8 的有意差异**：上游把它们清空，会把提示词里的 shell 片段（`curl -H "User-Agent: $UA"`）吃掉。真正的密钥不靠“清空未知变量”保护，而是靠第 2 条。

## 迁移（写给已有自动化）

- 以前依赖 `$HOME` / `$USER` / 自定义环境变量的提示词，现在会看到**字面量**。两条路：把值直接写进提示词，或改用事件的 `CRAFT_*`。
- webhook 的 `url` / `headers` / `body` 照旧可以引用 `CRAFT_WH_*`（那是 webhook 动作的正当用途）。
- 需要“跑一段带环境变量的命令”，用 `script` 动作（`command` 类型已被移除，校验会明确提示改用 `script`）。

## 代码位置

| 位置 | 内容 |
| --- | --- |
| `packages/shared/src/automations/utils.ts` | `buildPromptEnv` / `buildWebhookEnv` / `expandEnvVars` / `expandEnvVarsInJson` |
| `packages/shared/src/automations/handlers/prompt-handler.ts` | 提示词、标签、Telegram 话题名的展开 |
| `packages/shared/src/automations/handlers/webhook-handler.ts` | URL / headers / body 的展开与签名 |
| `packages/shared/src/automations/security.ts` | `sanitizeForShell` —— 现在只用于 `sdk-bridge` 的事件值，不再进提示词 |
| `packages/shared/src/automations/validation-lenient.ts` | 运行时宽松加载：坏 matcher 跳过并报 `事件[下标] (名字)` |
