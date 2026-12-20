# LLM Tool (`call_llm`)

Invoke a secondary LLM for focused subtasks. The tool loads file content automatically from paths you provide.

There is no per-call model parameter: answers come from the session's **fast model**, configured on the LLM connection. Calls that carry images are routed to the connection's **vision model** (falling back through the small model to the main model); when no vision model is resolvable, image attachments are refused.

## When to Use

| Use Case | Features |
|----------|----------|
| Summarize large file | `attachments` |
| Classify content | `outputFormat: "classification"` |
| Extract structured data | `outputSchema` |
| Parallel processing | Multiple calls in one message |
| Read an image your own model cannot see | `attachments` + a vision-capable connection |

## Parameters

| Parameter | Type | Description |
|-----------|------|-------------|
| `prompt` | string | Instructions for the LLM (required) |
| `attachments` | array | File/image paths to include |
| `systemPrompt` | string | Optional system prompt |
| `maxTokens` | number | Max output tokens (1-64000, default 4096) |
| `temperature` | number | Sampling temperature 0-1 |
| `outputFormat` | enum | Predefined output format |
| `outputSchema` | object | Custom JSON Schema |
| `thread` | string | Handle from an earlier result to continue from (or branch from); when the question needs that earlier context |

## Continuing a Conversation

Every result ends with a handle for **that answer**:

```
The answer.

— thread llm-3f2a
```

Pass it back as `thread` with the next `prompt` when the new question needs that thread's earlier
context — it refers to or builds on the earlier answer, or takes a different direction from an
earlier answer (pass that earlier handle to branch from it, leaving the other branches as they
were). The model then has the earlier prompts, answers and attachments in view, and you can leave
out `attachments` you already gave. New `attachments` are added to the new turn. Each follow-up
returns a new handle of its own.

A thread is not the default: it replays the whole earlier conversation on every turn, so tokens
grow with the thread and the request can eventually exceed the model's body limit. For a question
that needs none of the earlier context — even about the same files — make a fresh call without
`thread` and pass the attachments again. Parallel calls without `thread` stay separate.

- `systemPrompt` is fixed for a thread: leave it out on a follow-up, or start a new call without `thread`.
- `outputFormat` / `outputSchema`, `maxTokens` and `temperature` can change per turn.
- If a handle no longer works, the error says so; call again without `thread`.

## Attachments

```typescript
// Simple file
attachments: ["/src/auth.ts"]

// Large file - use line range (required for files >2000 lines or >500KB)
attachments: [{ path: "/logs/app.log", startLine: 1000, endLine: 1500 }]

// Mix of files and images
attachments: ["/src/component.tsx", "/designs/mockup.png"]
```

### Line Ranges

For files larger than 2000 lines or 500KB, you must specify a line range:

```typescript
{ path: "/path/to/large-file.log", startLine: 100, endLine: 600 }
```

The tool will tell you the file structure if you try to load a file that's too large.

### Supported Formats

- **Text files**: Any UTF-8 encoded file (`.ts`, `.js`, `.py`, `.md`, `.json`, etc.)
- **Images**: `.png`, `.jpg`/`.jpeg`, `.gif`, `.webp` (max 5MB each). `.heic`/`.heif`/`.avif` are converted to JPEG first when the bundled image tool is available.

Images require a resolvable vision model on the session's connection; otherwise the call is refused with an explanation.

## Audio, Video and Recordings

`call_llm` reads text and pictures only — audio and video files are not attachments it can load.

- Words spoken in an audio file: `asr_tool transcribe`.
- One answer about a whole recording (video or screen capture): `understand_tool`.
- Only the pictures inside a recording: `recording_tool frames`, then pass those images here.
- A still image is fine here (`attachments`), including several; `understand_tool` also accepts
  images when the configured multimodal provider should read them.

## Output Formats

| Format | Returns |
|--------|---------|
| `summary` | `{ summary, key_points[], word_count }` |
| `classification` | `{ category, confidence, reasoning }` |
| `extraction` | `{ items[], count }` |
| `analysis` | `{ findings[], issues[], recommendations[] }` |
| `comparison` | `{ similarities[], differences[], verdict }` |
| `validation` | `{ valid, errors[], warnings[] }` |

Structured output is enforced natively by backends that support JSON-schema output; otherwise the schema is injected into the prompt as an instruction.

## Parallel Processing

Call multiple times in a single message for parallel execution:

```
call_llm(prompt: "Summarize", attachments: ["/file1.ts"])
call_llm(prompt: "Summarize", attachments: ["/file2.ts"])
call_llm(prompt: "Summarize", attachments: ["/file3.ts"])
// All run simultaneously - ~3x faster than sequential!
```

Use cases for parallel calls:
- Analyze multiple files at once
- Get multiple perspectives on the same code
- Process batch data
- Generate variations

## Examples

### Summarize a File (Cheap)

```typescript
call_llm({
  prompt: "Summarize the main functionality",
  attachments: ["/src/auth/handler.ts"]
})
```

### Extract Structured Data

```typescript
call_llm({
  prompt: "Extract all API endpoints from this file",
  attachments: ["/src/routes.ts"],
  outputSchema: {
    type: "object",
    properties: {
      endpoints: {
        type: "array",
        items: {
          type: "object",
          properties: {
            method: { type: "string" },
            path: { type: "string" },
            handler: { type: "string" }
          }
        }
      }
    },
    required: ["endpoints"]
  }
})
```

### Classify Content

```typescript
call_llm({
  prompt: "Classify this support ticket by urgency and category",
  attachments: ["/tickets/latest.txt"],
  outputFormat: "classification"
})
// Returns: { category: "billing", confidence: 0.92, reasoning: "..." }
```

### Analyze a Screenshot

```typescript
call_llm({
  prompt: "Describe the UI issues in this screenshot",
  attachments: ["/screenshots/bug-report.png"]
})
```

## Constraints

| Constraint | Limit |
|------------|-------|
| Max attachments | 20 per call |
| Max text file size | 2000 lines or 500KB |
| Max line range | 2000 lines |
| Max image size | 5MB each, 20MB total |
| Max total content | 2MB across all text attachments |
| `outputFormat` + `outputSchema` | Mutually exclusive |

## Error Handling

The tool provides detailed error messages with recovery suggestions. Common errors:

### Attachment Errors

| Error | Cause | Solution |
|-------|-------|----------|
| File not found | Path doesn't exist | Check path spelling, use absolute paths |
| File too large | >2000 lines or >500KB | Use line range: `{ path, startLine, endLine }` |
| Line range too large | Range exceeds 2000 lines | Reduce range or split into multiple calls |
| Binary file detected | Non-text file without image extension | Use only text files or supported images |
| Permission denied | Cannot read file | Check file permissions |
| Empty file | File has no content | Skip empty files |
| Broken symlink | Symlink target missing | Fix or remove symlink |
| Image attachments not supported | No vision model on the connection | Configure a vision model or use text files |

### Parameter Errors

| Error | Cause | Solution |
|-------|-------|----------|
| `outputFormat` + `outputSchema` | Incompatible modes | Remove one option |
| Invalid line range | startLine > endLine | Fix range values |

## When NOT to Use

- You can reason through it yourself without needing a cheaper model
- The task requires your conversation context
- You need tools (Read, Bash, Glob) - use Task tool with subagents instead
- Simple one-liner responses that don't need isolation
