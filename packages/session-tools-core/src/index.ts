/**
 * Session Tools Core
 *
 * Shared utilities for session-scoped tools used by both
 * Claude (in-process) and Codex (subprocess) implementations.
 *
 * @packageDocumentation
 */

// Types
export type {
  // Credential types
  CredentialInputMode,

  // Service types
  GoogleService,
  SlackService,
  MicrosoftService,

  // Auth request types
  AuthRequestType,
  BaseAuthRequest,
  CredentialAuthRequest,
  McpOAuthAuthRequest,
  GoogleOAuthAuthRequest,
  SlackOAuthAuthRequest,
  MicrosoftOAuthAuthRequest,
  AuthRequest,
  AuthResult,

  // IPC types
  CallbackMessage,

  // Tool result types
  TextContent,
  ToolResult,

  // Developer feedback
  DeveloperFeedback,

  // Validation types
  ValidationIssue,
  ValidationResult,

  // Source config types
  SourceType,
  McpTransport,
  McpAuthType,
  ApiAuthType,
  McpSourceConfig,
  ApiSourceConfig,
  LocalSourceConfig,
  SourceConfig,
  ConnectionStatus,
} from './types.ts';

// Response helpers
export {
  successResponse,
  errorResponse,
  textContent,
  multiBlockResponse,
} from './response.ts';

// Source helpers
export {
  getSourcePath,
  getSourceConfigPath,
  getSourceGuidePath,
  sourceExists,
  sourceConfigExists,
  loadSourceConfig,
  listSourceSlugs,
  getSkillPath,
  getSkillMdPath,
  skillExists,
  skillMdExists,
  listSkillSlugs,
  generateRequestId,
  // Multi-header credential helpers
  detectCredentialMode,
  getEffectiveHeaderNames,
} from './source-helpers.ts';

// API credential parsing and request-auth assembly (shared with @craft-agent/shared)
export {
  isBasicAuthCredential,
  isMultiHeaderCredential,
  parseJsonHeaderMap,
  apiAuthSpecFromConfig,
  parseStoredApiCredential,
  serializeHeaderCredential,
  buildAuthorizationHeader,
  buildApiAuthHeaders,
  appendQueryAuth,
  describeApiAuth,
} from './api-auth.ts';
export type {
  ApiCredential,
  BasicAuthCredential,
  MultiHeaderCredential,
  ApiAuthKind,
  ApiAuthSpec,
  StoredCredentialShape,
} from './api-auth.ts';

// Validation
export {
  // Result helpers
  validResult,
  invalidResult,
  mergeResults,

  // Formatting
  formatValidationResult,

  // JSON utilities
  readJsonFile,
  validateJsonFileHasFields,
  zodErrorToIssues,

  // Slug validation
  SLUG_REGEX,
  validateSlug,

  // Skill validation
  SkillMetadataSchema,
  validateSkillContent,

  // Source validation
  SOURCE_CONFIG_REQUIRED_FIELDS,
  SOURCE_TYPES,
  validateSourceConfigBasic,
} from './validation.ts';

// Context interface
export type {
  SessionToolContext,
  SessionToolCallbacks,
  FileSystemInterface,
  CredentialManagerInterface,
  ValidatorInterface,
  LoadedSource,
  // MCP validation types
  StdioMcpConfig,
  HttpMcpConfig,
  StdioValidationResult,
  McpValidationResult,
  ApiTestResult,
  // Session self-management types
  SessionInfo,
  SessionListItem,
  ListSessionsOptions,
  ListSessionsResult,
  BackgroundTaskInfo,
  SendAgentMessageResult,
  ResolvedLabelsResult,
  ResolvedStatusResult,
  CreateTaskInput,
  CreateTaskResult,
  // MCP source resources & prompts types
  McpSourceToolCallbacks,
  McpSourceResource,
  McpSourceResourceTemplate,
  McpSourceResourceList,
  McpSourcePrompt,
  McpSourcePromptArgument,
  McpSourcePromptList,
  // Tweaks types
  TweakToolCallbacks,
  TweakToolSummary,
  TweakToolDetails,
  TweakToolTarget,
  CreateTweakToolInput,
  UpdateTweakToolPatch,
  DeleteTweakToolResult,
  // Decision tool types
  DecisionToolCallbacks,
  DecisionToolQuestionType,
  DecisionToolInstructions,
  DecisionToolCriteria,
  DecisionToolQuestion,
  DecisionToolState,
  DecisionToolRequest,
  DecisionToolAnswer,
  DecisionToolUsage,
  DecisionToolError,
  DecisionToolResult,
} from './context.ts';

export { createNodeFileSystem } from './context.ts';

export {
  OFFICE_DOMAINS,
  OFFICE_TOOL_NAMES,
  officeDomainForCommand,
  officeDomainOf,
  type OfficeDomain,
  type OfficeDomainDef,
} from './office-domains.ts';

// Handlers
export {
  // SubmitPlan
  handleSubmitPlan,
  // Config Validate
  handleConfigValidate,
  // Skill Validate
  handleSkillValidate,
  // Mermaid Validate
  handleMermaidValidate,
  // Source Test
  handleSourceTest,
  // OAuth Triggers
  handleSourceOAuthTrigger,
  handleGoogleOAuthTrigger,
  handleSlackOAuthTrigger,
  handleMicrosoftOAuthTrigger,
  // Credential Prompt
  handleCredentialPrompt,
  handleSourceListResources,
  handleSourceReadResource,
  handleSourceListPrompts,
  handleSourceGetPrompt,
  // Update Preferences
  handleUpdatePreferences,
  // Transform Data
  handleTransformData,
  // Script Sandbox
  handleScriptSandbox,
  // Render Template
  handleRenderTemplate,
  // Send Developer Feedback
  handleSendDeveloperFeedback,
  handleListTweaks,
  handleGetTweak,
  handleCreateTweak,
  handleUpdateTweak,
  handleDeleteTweak,
  // Decision model
  handleDecide,
} from './handlers/index.ts';

export type {
  SubmitPlanArgs,
  ConfigValidateArgs,
  SkillValidateArgs,
  MermaidValidateArgs,
  SourceTestArgs,
  SourceOAuthTriggerArgs,
  GoogleOAuthTriggerArgs,
  SlackOAuthTriggerArgs,
  MicrosoftOAuthTriggerArgs,
  CredentialPromptArgs,
  UpdatePreferencesArgs,
  TransformDataArgs,
  ScriptSandboxArgs,
  RenderTemplateArgs,
  SendDeveloperFeedbackArgs,
  GetTweakArgs,
  CreateTweakArgs,
  UpdateTweakArgs,
  DeleteTweakArgs,
  DecideArgs,
} from './handlers/index.ts';

// Tool definitions — single source of truth
export {
  // Individual Zod schemas
  ComputerToolSchema,
  AndroidToolSchema,
  SubmitPlanSchema,
  ConfigValidateSchema,
  SkillValidateSchema,
  MermaidValidateSchema,
  SourceTestSchema,
  SourceOAuthTriggerSchema,
  CredentialPromptSchema,
  CallLlmSchema,
  DecideSchema,
  UpdatePreferencesSchema,
  TransformDataSchema,
  ScriptSandboxSchema,
  RenderTemplateSchema,
  // Browser tool schema
  BrowserToolSchema,
  // Device meta-tool schema
  DeviceToolSchema,
  // Developer feedback schema
  SendDeveloperFeedbackSchema,
  ListTweaksSchema,
  GetTweakSchema,
  CreateTweakSchema,
  UpdateTweakSchema,
  DeleteTweakSchema,
  // Descriptions
  TOOL_DESCRIPTIONS,
  TOOL_BRIEF_CAPABILITY,
  TOOL_BRIEF_CAPABILITIES,
  composeToolDescription,
  // Registry
  SESSION_TOOL_DEFS,
  SESSION_TOOL_NAMES,
  SESSION_BACKEND_TOOL_NAMES,
  SESSION_REGISTRY_TOOL_NAMES,
  SESSION_SAFE_ALLOWED_TOOL_NAMES,
  SESSION_SAFE_BLOCKED_TOOL_NAMES,
  SESSION_TOOL_REGISTRY,
  sessionToolEgress,
  // Filtered helper views
  getSessionToolDefs,
  getSessionToolNames,
  getSessionBackendToolNames,
  getSessionRegistryToolNames,
  getSessionToolRegistry,
  getSessionSafeAllowedToolNames,
  getSessionSafeBlockedToolNames,
  // JSON Schema converter
  getToolDefsAsJsonSchema,
} from './tool-defs.ts';

export type {
  SessionToolExecutionMode,
  SessionToolSafeMode,
  SessionToolEgressTarget,
  SessionToolDef,
  RegistrySessionToolDef,
  BackendSessionToolDef,
  SessionToolHandler,
  JsonSchemaToolDef,
  SessionToolFilterOptions,
  SessionToolNameOptions,
} from './tool-defs.ts';

// Script runtime resolution + path containment (also used by the shared
// automations script action — keep these exports runtime-only, no zod)
export {
  resolveScriptRuntime,
  resolveBundledPython,
} from './runtime/resolve-script-runtime.ts';
export type {
  ResolvedScriptRuntime,
  ResolveScriptRuntimeContext,
} from './runtime/resolve-script-runtime.ts';
export {
  isPathWithinDirectory,
  isPathWithinDirectoryForCreation,
} from './runtime/path-security.ts';
export { killProcessTree } from './runtime/process-tree.ts';
