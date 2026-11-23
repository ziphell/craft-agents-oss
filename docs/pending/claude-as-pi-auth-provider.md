# 把 Claude 变成 Pi Auth Provider（待定方案）

> 状态：**待定，暂不实现**。本文只记录可行性、改动面、风险和迁移策略；代码未改。
> 一句话：让 `providerType: 'pi'` + `piAuthProvider: 'anthropic'` 承载 Claude 的 API Key / Claude Pro-Max OAuth，最终去掉独立的 `anthropic` backend 和打包的 Claude Code 二进制。
> 不在本文：Claude Code 二进制外置（保留 ClaudeAgent 行为，只移出安装包）、Codex harness、Linger 式外部 runtime。

---

## 0. 结论

1. **技术上可行，而且底层已经具备。** Pi 的 `anthropic` provider 同时支持 API Key 和 Claude Pro/Max OAuth；Craft 只是默认的 Claude 连接仍然走 `providerType: 'anthropic'`。
2. **不是“加一个 provider 选项”那么简单。** 需要处理连接迁移、OAuth refresh、旧 session 兼容、模型 ID 重置和行为对齐。
3. **API Key 路径已经基本可用。** `models-pi.ts` 的 Pi API Key provider 列表里已经包含 `anthropic`，也就是说用户今天就可以创建一个 `pi + anthropic + api_key` 连接；缺的是默认入口和 OAuth。
4. **OAuth 路径需要补两块代码**：`getPiAuth` 对 Anthropic OAuth 的凭据形状，以及 `refreshAndPushTokens` 的 Anthropic refresh 分支。
5. **最大的风险不是技术，是行为变化和旧 session。** ClaudeAgent 是 Claude Code harness，Pi 是另一套 agent loop；老 session 的 `sdkSessionId` 无法在 Pi 里 resume，跨 provider 的 branch 也会被拒绝。
6. **建议先做 opt-in 的 `Claude (via Pi)` 连接**，不强制迁移存量；验证 token、refresh、模型、工具和 session 后再决定是否切默认。
7. **如果目标只是减小安装包**，优先做“Claude 二进制外置”，不要同时切 backend。两件事可以分开评估。

---

## 1. 目标与非目标

### 目标

- 让 Claude 的两种认证方式都走 Pi：
  - Claude API Key（`sk-ant-...`）
  - Claude Pro/Max OAuth（`sk-ant-oat...`）
- 最终删除 `anthropic` backend、`ClaudeAgent`、`@anthropic-ai/claude-agent-sdk` 和 ~226MB 的 Claude Code 原生二进制。
- 统一到 Pi 一套 subprocess / tool / session 架构，减少两个 backend 的维护面。

### 非目标

- 不恢复 Codex harness。
- 不改变 Pi 的 agent loop 语义。
- 不保证 Claude Code 的所有行为 1:1（见 §3.7）。
- 本阶段不删除 `anthropic` backend；它要作为旧 session 和回滚路径保留。

---

## 2. 现状与证据

| 能力 | 现状 | 证据 |
|---|---|---|
| Pi 的 Anthropic provider | 同时有 `auth.apiKey` 和 `auth.oauth`，OAuth 是 Claude Pro/Max（`isSubscription: true`） | `node_modules/@earendil-works/pi-ai/dist/providers/anthropic.js` |
| OAuth client | 与 Craft 的 Claude OAuth 使用**同一个 client ID、同一个 token endpoint** | `packages/shared/src/auth/claude-oauth-config.ts`；Pi 的 `auth/oauth/anthropic.js` |
| OAuth scope | Craft 较窄：`org:create_api_key user:profile user:inference`；Pi 额外包含 `user:sessions:claude_code user:mcp_servers user:file_upload` | `claude-oauth-config.ts`；Pi `auth/oauth/anthropic.js` |
| OAuth token 识别 | Pi 用 `sk-ant-oat` 前缀判断 OAuth，并使用 Bearer + Claude Code identity headers | `node_modules/@earendil-works/pi-ai/dist/api/anthropic-messages.js` 的 `isOAuthToken` / `createClient` |
| `pi + oauth` 合法 | 是 | `packages/shared/src/config/llm-connections.ts` 的 `isValidProviderAuthCombination` |
| Pi provider 列表 | 已包含 `anthropic`；只排除了 `github-copilot` / `openai-codex` / `google-vertex` | `packages/shared/src/config/models-pi.ts` |
| 默认 Claude 连接 | `claude-max` 仍是 `providerType: 'anthropic'`；`anthropic-api` 直连也仍是 `anthropic` | `packages/server-core/src/domain/connection-setup-logic.ts` 的 `BUILT_IN_CONNECTION_TEMPLATES` |
| Claude 模型走 Pi 的先例 | Bedrock / Vertex 上的 Claude 已经通过 Pi 运行 | `storage.ts` 的 Bedrock/Vertex 迁移 |
| Claude OAuth 凭据 | 同时按连接存了 `llm_oauth`（`getLlmOAuth(slug)`），也有旧的全局 `claude_oauth` | `packages/shared/src/credentials/manager.ts` |
| 当前 OAuth → Pi 传递 | 非 Copilot OAuth 统一按 `api_key` 传给 Pi | `packages/shared/src/agent/pi-agent.ts` 的 `getPiAuth` |
| 当前 refresh | 只有 `github-copilot` 和“其他（ChatGPT）”两个分支 | `pi-agent.ts` 的 `refreshAndPushTokens` |
| 凭据适配 | `adaptCredentialForPiSdk` 只把 `api_key` 重包成 `oauth` 给“仅 OAuth”的 provider；Anthropic 同时有 apiKey，所以不会重包 | `packages/pi-agent-server/src/adapt-credential.ts` |

**关键判断**：Claude 在 Pi 的 provider 层已经是一个 auth provider；缺的是 Craft 的连接模板、OAuth 凭据传递、refresh 分支和迁移策略。

---

## 3. 设计

### 3.1 连接模型

目标模板：

```ts
// Claude Pro/Max
'claude-max': {
  providerType: 'pi',
  authType: 'oauth',
  piAuthProvider: 'anthropic',
}

// Claude API Key
'anthropic-api': {
  providerType: 'pi',
  authType: 'api_key',
  piAuthProvider: 'anthropic',
}

// 自定义 Anthropic-compatible endpoint
'anthropic-api' + baseUrl: {
  providerType: 'pi_compat',
  authType: 'api_key_with_endpoint',
  piAuthProvider: 'anthropic',
  customEndpoint: { api: 'anthropic-messages' },
}
```

对应文件：`packages/server-core/src/domain/connection-setup-logic.ts`。

**注意**：`pi_compat` 的合法 auth 组合目前只有 `api_key_with_endpoint` / `none`，所以“自定义 endpoint + OAuth”不在本方案范围内；自定义 endpoint 继续用 API Key。

### 3.2 认证与凭据传递

保持 Craft 现有的 Claude OAuth 流程（浏览器授权 + 粘贴 code），不强制改用 Pi 自带的本地 callback server。理由是：

- Craft 的 OAuth 已经和 UI、凭据存储、refresh 打通；
- 同一个 client ID / token endpoint，token 可以直接复用；
- Pi 的 OAuth flow 需要额外适配它的 `interaction` 接口，收益不大。

需要改 `getPiAuth`：

```ts
if (piAuthProvider === 'anthropic' && this.config.authType === 'oauth') {
  const oauth = await credentialManager.getLlmOAuth(slug);
  if (oauth?.accessToken) {
    return {
      provider: 'anthropic',
      credential: {
        type: 'oauth',
        access: oauth.accessToken,
        refresh: oauth.refreshToken ?? '',
        expires: oauth.expiresAt ?? 0,
      },
    };
  }
}
```

当前通用分支把 OAuth token 当 `api_key` 传；如果 token 是 `sk-ant-oat...`，Pi 仍能识别成 OAuth，但这是隐式依赖。显式传 `oauth` 更稳。

**OAuth scope 决策**：

- 最小改动：保留现有 scope。基础对话/推理应该够用。
- 对齐 Pi：把 scope 扩到 `user:sessions:claude_code user:mcp_servers user:file_upload`。已有 token 不会自动获得新 scope，需要重新授权；作为迁移成本评估。

### 3.3 Token refresh

现在 `refreshAndPushTokens` 的非 Copilot 分支调用 `refreshChatGptTokens`，对 Anthropic 是错的。需要加：

```ts
if (piAuthProvider === 'anthropic') {
  // 复用 Craft 的 Claude refresh，或 Pi 的 anthropicOAuth.refresh
}
```

两种实现二选一：

1. 复用 `getValidClaudeOAuthToken(slug)`（Craft 已有 mutex、过期判断、refresh 持久化）；
2. 直接调用 Pi 的 `anthropicOAuth.refresh`，成功后 `setLlmOAuth` 并 `token_update` 给 subprocess。

建议选 1，避免两套 refresh 逻辑。

### 3.4 模型与默认值

- 迁移时重置 `models` / `defaultModel`，让 `getPiModelsForAuthProvider('anthropic')` 回填。
- `models-pi.ts` 返回的模型 ID 是 `pi/${m.id}`；`resolveModelForProvider` 会用 `getModelProvider` 做跨 provider 守卫，所以不能把裸 `claude-*` 直接留给 Pi 连接。
- session 上已有的裸 Claude model ID 需要迁移或清空，否则可能被判定为跨 provider 而回退到默认模型。
- 现有 ClaudeAgent 的默认模型/思考等级/effort 需要和 Pi 的 Anthropic provider 对齐测试。

### 3.5 旧 session 兼容（最重要的设计约束）

现有 Claude session 的 `sdkSessionId` 是 Claude Code SDK 的 session ID；Pi 不能 resume 它。并且 `SessionManager` 的分支校验会拒绝跨 provider：

- `providerMismatch`
- `providerTypeMismatch`
- `piAuthProviderMismatch`

因此直接改连接会导致：

- 老 session resume 失败，可能只能新开；
- 老 session 的 branch/fork 失效；
- 正在运行的 Claude session 不能无缝切换。

可选策略：

| 策略 | 行为 | 代价 |
|---|---|---|
| A. 只迁移新连接 | 老连接/老 session 继续走 `anthropic`；新连接走 Pi | 两套 backend 长期并存，但最安全 |
| B. 接受老 session 新开 | 迁移后老 session 从新会话开始 | 用户感知明显，branch 丢失 |
| C. 按 session 快照 backend | 每个 session 记录创建时的 provider/backend，不跟随连接迁移 | 需要改 session 模型，工作量最大 |

建议：**A 起步，B 作为后续可选提示，C 只在产品明确要求无缝迁移时做。**

### 3.6 UI / Onboarding

- `claude_oauth` 继续复用现有 OAuth UI，只改它创建的连接模板（`claude-max`）。
- `anthropic_api_key` 继续复用现有 API Key UI，只改模板的 `providerType` / `piAuthProvider`。
- 设置页显示 “Claude (via Pi)” 可选；也可以先不加新入口，只切模板。
- 迁移提示：如果存量连接被迁移，明确告诉用户“新会话走 Pi，旧会话保留在原 backend”。

### 3.7 行为差异（必须显式接受）

| 维度 | 现在（ClaudeAgent） | 改成 Pi auth provider |
|---|---|---|
| Agent loop | Claude Code SDK / Claude Code harness | Pi 自己的 agent loop |
| 工具集 | Claude Code 内置工具 + SDK MCP | Pi 工具 + proxy tools |
| MCP | SDK 进程内 MCP | Pi subprocess / proxy |
| 权限 | Claude Code hook / permission mode | Pi 权限策略 |
| Session | Claude Code `sdkSessionId`，支持 resume/fork | Pi session，语义不同 |
| Plan / steer | Claude Code 实现 | Pi 实现，行为不完全一致 |
| 系统提示 | Claude Code 提示 + Craft 追加 | Pi 提示 + Craft 追加 |
| Skills / plugins | Claude Code 发现机制 | Pi 机制 |
| 包体 | SDK + ~226MB 二进制 | 无 Claude Code |

结论：这是“换 harness”，不是“换认证方式”。如果产品必须保留 Claude Code 的具体行为，本方案不适用。

---

## 4. 文件级改动清单

### 必改

- `packages/server-core/src/domain/connection-setup-logic.ts`
  - `claude-max` / `anthropic-api` 模板改为 `pi` + `piAuthProvider: 'anthropic'`。
- `packages/shared/src/config/storage.ts`
  - 新增 `migrateAnthropicToPi`，参考现有 `migrateCodexCopilotToPi`。
  - 保留 `authType`、slug、凭据；重置 `models` / `defaultModel`。
- `packages/shared/src/agent/pi-agent.ts`
  - `getPiAuth` 增加 Anthropic OAuth 分支。
  - `refreshAndPushTokens` 增加 Anthropic refresh 分支。
- `packages/shared/src/auth/claude-oauth-config.ts`
  - 评估是否扩展 OAuth scope。
- `packages/server-core/src/sessions/SessionManager.ts`
  - 如果采用策略 C，增加 session backend/provider 快照；否则至少补迁移提示和错误文案。

### 可能需要

- `packages/shared/src/config/llm-connections.ts`
  - `pi_compat` + Anthropic 自定义 endpoint 的合法组合/显示名。
- `packages/shared/src/config/models-pi.ts`
  - 确认 `anthropic` 模型显示、默认模型和 `PI_EXCLUDED_PROVIDERS` 行为。
- `apps/electron/src/renderer/hooks/useOnboarding.ts`
  - 如新增 “Claude (via Pi)” 入口，补 `ApiSetupMethod` 和映射。
- `packages/pi-agent-server/src/adapt-credential.ts`
  - 如果显式传 `oauth`，确认 Pi 的 resolve 路径；Anthropic 不是 oauth-only，不会自动重包。

### 最终删除（Phase 4，不在本阶段）

- `packages/shared/src/agent/claude-agent.ts`
- `packages/shared/src/agent/backend/internal/drivers/anthropic.ts`
- `packages/shared/src/config/llm-validation.ts` 中对 Anthropic SDK 的依赖（如果只剩 Pi）
- `factory.ts` 的 `anthropic` provider
- `electron-builder.yml` 中的 Claude SDK / 二进制 extraResources
- `scripts/build/*`、`scripts/build-server.ts`、`stage-claude-sdk-binaries.ts` 中的 Claude 二进制 staging

---

## 5. 迁移与灰度

### Phase 0：PoC（不做产品改动）

- 手动创建一个 `pi + anthropic` 连接，复用现有 Claude OAuth token。
- 验证：token 被识别为 OAuth、refresh 成功、模型列表正确、一轮对话成功、工具/权限/MCP 可用。
- 不做默认切换，不迁移存量。

### Phase 1：opt-in

- 增加 `Claude (via Pi)` 连接选项，或把 `claude_oauth` 的目标模板切到 Pi，但保留旧连接。
- 补单元测试和集成测试。
- 观察错误率、refresh 成功率、用户反馈。

### Phase 2：新连接默认走 Pi

- `claude-max` / `anthropic-api` 新建时默认 `pi + anthropic`。
- 存量连接不自动迁移，提示用户可手动切换。
- 保留 `anthropic` backend。

### Phase 3：存量迁移（可选）

- 按策略 A/B/C 处理旧 session。
- 增加迁移提示和回滚入口。

### Phase 4：删除 ClaudeAgent / Anthropic backend / 二进制打包

- 只有在前三阶段稳定后才做。
- 删除后安装包不再包含 Claude Code SDK 和 ~226MB 二进制。

### 回滚

- 保留 `anthropic` backend 和旧连接配置。
- 迁移逻辑可配置开关；出问题时可切回 `anthropic`。
- 不要删除旧凭据（`llm_oauth` / `claude_oauth`），直到确认不再需要。

---

## 6. 风险与缓解

| 风险 | 影响 | 缓解 |
|---|---|---|
| Claude Code 行为不可替代 | 用户感知到的工具/计划/steering 行为变化 | 先 opt-in；建立 parity 测试矩阵；明确不支持项 |
| 旧 session 无法 resume | 历史会话打不开或只能新开 | 策略 A：旧连接继续用 `anthropic`；或按 session 快照 backend |
| Branch/fork 跨 provider 被拒 | 旧会话 branch 失效 | 保留旧 backend；迁移提示 |
| OAuth token 不能被 Pi 识别 | 认证失败 | 显式传 `oauth`；实测 `sk-ant-oat` 前缀；补 refresh |
| Refresh 竞争/失效 | 长时间会话中断 | 复用 `getValidClaudeOAuthToken` 的 mutex；补测试 |
| Scope 不足 | 部分 Claude Code 能力不可用 | 扩展 scope 或明确能力边界 |
| 模型 ID 不匹配 | 默认模型回退/空模型 | 迁移时重置 `models`/`defaultModel`；用 `pi/claude-*` |
| 自定义 Anthropic endpoint 回归 | 企业用户连接失败 | 保留 `pi_compat` + `anthropic-messages` 路径；单独测试 |
| OAuth 合规 | 订阅账号在第三方产品中使用 | 产品/法务确认；保留 API Key 路径 |
| 迁移不可逆 | 用户配置丢失 | 保留旧连接/凭据；提供回滚 |

---

## 7. 测试与验收

### 单元测试

- `migrateAnthropicToPi`：oauth / api_key / custom endpoint 三类。
- `getPiAuth`：Anthropic OAuth 返回 `oauth` 凭据。
- `refreshAndPushTokens`：Anthropic refresh 成功、失败、并发。
- 模型解析：`pi/claude-*` 不被跨 provider 守卫清空。

### 集成测试

- Claude Pro/Max OAuth 新建连接 → 对话成功。
- OAuth 过期 → refresh → 继续对话。
- Claude API Key → 对话成功。
- 自定义 Anthropic endpoint → API Key → 对话成功。
- Bedrock / Vertex / Copilot / OpenAI 不回归。
- 老 session：resume/branch 的行为符合选定策略。

### 打包验收（Phase 4）

- 安装包中不再包含 `@anthropic-ai/claude-agent-sdk-*` 和 `claude` 二进制。
- 全新安装后可以用 Claude 登录并完成一轮对话。
- 没有 Claude Code CLI 的机器也能工作。

### 明确不承诺

- Claude Code 的所有内部工具/技能/插件行为 1:1。
- 旧 session 的无损 resume/branch（除非采用策略 C）。

---

## 8. 未决问题

1. 产品是否接受“Claude 不再使用 Claude Code harness”？
2. 存量连接是 opt-in、自动迁移，还是永久并存？
3. 旧 session 采用 A/B/C 哪种策略？
4. 是否扩展 OAuth scope？扩展意味着存量用户需要重新授权。
5. Claude Pro/Max OAuth 在 Pi 中使用是否符合 Anthropic 条款？
6. 是否保留 `anthropic` backend 作为企业/自定义 endpoint 的兼容层？
7. 是否需要同时支持 Pi 自带的 Anthropic OAuth 浏览器 flow，还是继续用 Craft 的 flow？

---

## 9. 参考

- Pi Anthropic provider：`node_modules/@earendil-works/pi-ai/dist/providers/anthropic.js`
- Pi Anthropic OAuth：`node_modules/@earendil-works/pi-ai/dist/auth/oauth/anthropic.js`
- Pi OAuth token 识别：`node_modules/@earendil-works/pi-ai/dist/api/anthropic-messages.js`
- Craft Claude OAuth 配置：[claude-oauth-config.ts](../../packages/shared/src/auth/claude-oauth-config.ts)
- Pi provider 列表：[models-pi.ts](../../packages/shared/src/config/models-pi.ts)
- Provider/auth 组合：[llm-connections.ts](../../packages/shared/src/config/llm-connections.ts)
- 连接模板：[connection-setup-logic.ts](../../packages/server-core/src/domain/connection-setup-logic.ts)
- Pi 凭据获取：[pi-agent.ts](../../packages/shared/src/agent/pi-agent.ts)
- 凭据适配：[adapt-credential.ts](../../packages/pi-agent-server/src/adapt-credential.ts)
- 现有迁移模式：[storage.ts](../../packages/shared/src/config/storage.ts)
- Session 分支校验：[SessionManager.ts](../../packages/server-core/src/sessions/SessionManager.ts)
