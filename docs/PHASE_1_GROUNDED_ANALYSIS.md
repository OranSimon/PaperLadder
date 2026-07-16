# Phase 1 Grounded Analysis

Phase 1 turns pasted research-paper text into deterministic source blocks and validated, source-linked overview, concept, and argument analysis. The analysis endpoint is synchronous and supports a full run or retrying one failed stage.

## Local setup

Install dependencies and copy the example environment file:

```bash
npm install
cp .env.example .env.local
```

The four supported environment variables are:

```env
PAPERLADDER_LLM_PROVIDER=mock
DEEPSEEK_API_KEY=
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-v4-pro
```

Use `PAPERLADDER_LLM_PROVIDER=mock` for automated tests, offline development, UI work, and local evaluation without external model calls. To opt in to DeepSeek, set `PAPERLADDER_LLM_PROVIDER=deepseek` and provide `DEEPSEEK_API_KEY` in an uncommitted local environment file. `DEEPSEEK_BASE_URL` and `DEEPSEEK_MODEL` are optional overrides. Selecting DeepSeek without valid configuration fails safely; it never falls back silently to mock.

Start mock mode with:

```bash
PAPERLADDER_LLM_PROVIDER=mock npm run dev
```

## Provider and server boundary

The `StructuredGenerationProvider` in `src/modules/llm` is the provider-neutral boundary for real model generation. In mock mode, server composition returns `MockPaperAnalysisProvider` directly; it does not construct a structured-generation provider, the three stage analyzers, or the paper-analysis orchestrator, and it records `mock-v1` for every stage. In DeepSeek mode, server composition constructs the DeepSeek adapter, injects it into the overview, concept, and argument analyzers, and passes those analyzers to the paper-analysis orchestrator. Only server composition imports the DeepSeek adapter.

The browser calls `POST /api/papers/analyze`. React components never call providers, and the route contains no prompts, model configuration, retry policy, or grounding logic. DeepSeek calls use server-side native `fetch`; no OpenAI-compatible SDK was added because the transport is small, testable with injection, and requires no additional runtime dependency.

## Deterministic source contract

Raw text is parsed before any model call into an ordered `PaperStructure` containing sections and blocks. Paper, section, and block IDs are derived deterministically from normalized source content and structural identity, so a single-stage retry resolves to the same source IDs.

Every accepted analysis item has provenance containing at least one `SourceAnchor`. An anchor names the real paper, section, and block and may include paired block-local offsets plus exact `selectedText`. Precise spans are accepted only when offsets are in bounds and the selected text matches the source. A valid block-level anchor is used when precise offsets are unavailable; the UI does not fabricate a span.

## Analysis pipeline

Overview, concepts, and arguments are independent stages. A full analysis starts all three concurrently with `Promise.allSettled`, so one failed stage does not erase unrelated successful results. At least one useful model stage must succeed for a full response to be accepted; otherwise the API returns a typed upstream error. A retry request runs only the selected failed stage and merges only that stage's validated patch.

Accepted stage output follows this sequence:

```text
non-empty final content
-> JSON.parse
-> Zod schema validation
-> source-grounding validation
-> normalization
-> accepted domain result
```

Each stage permits at most three provider calls: the initial call, one retry for a transient failure or empty final content, and one schema- or grounding-focused repair. Authentication, invalid input, and missing configuration are not retried. Argument extraction enables thinking mode with `reasoning_effort: "high"`; it omits ineffective temperature-like sampling fields.

DeepSeek analyzer prompt versions are recorded in analysis metadata:

- Overview: `paper-overview-v1`
- Concepts: `paper-concepts-v1`
- Arguments: `paper-arguments-v1`

Mock analysis bypasses those analyzers and records `mock-v1` instead.

The Phase 1 input ceiling is an estimated 200,000 tokens using the provider-neutral conservative estimator. Each stage receives the complete structured paper. There is no chunking, map-reduce, streaming, queue, or asynchronous job execution in this phase. Three synchronous provider requests can exceed route-duration limits on some hosting platforms; deployment timeouts must be evaluated before enabling DeepSeek in production.

## Privacy and logging

Paper text is sent to DeepSeek only when an instance explicitly selects the DeepSeek provider. API keys, authorization headers, paper text, full prompts, raw model output, invalid raw output, complete responses, and `reasoning_content` stay out of browser bundles, HTTP responses, persistence, and normal logs. Normal operational logs may contain safe provider/model identifiers, stage names, timings, error codes, and counts.

Do not commit `.env.local`, evaluation papers, raw provider logs, prompts, responses, reasoning traces, or user attachments. Local evaluation inputs belong under the Git-ignored `.paperladder-eval/` directory.

## Local evaluation

The repository includes a synthetic, non-copyrighted paper fixture. With mock mode running locally:

```bash
mkdir -p .paperladder-eval
cp scripts/__fixtures__/synthetic-paper.txt .paperladder-eval/synthetic-paper.txt
npm run eval:analysis -- .paperladder-eval/synthetic-paper.txt http://localhost:3000
```

The command prints one JSON report containing overview, concept, argument-node, and relation counts; source-anchor coverage; invalid-anchor count; explicit-statement and inference counts; stage durations and statuses; and validation warnings. It exits nonzero on a non-success HTTP response and does not print the response body.

DeepSeek evaluation is opt-in only. Check for a pre-existing key without printing it:

```bash
test -n "$DEEPSEEK_API_KEY" && echo "DeepSeek key available" || echo "DeepSeek smoke skipped"
```

Ordinary automated tests always use mock or injected transports and never call the live DeepSeek API.

### Live DeepSeek smoke

Run one explicitly authorized live analysis with:

```bash
npm run test:live:deepseek
```

The command loads the ignored `.env.local` and performs one full synthetic-paper analysis. A normal run makes three provider calls: one each for overview, concepts, and arguments. Each stage permits at most one transient retry on its initial request plus at most one validation repair with no transient retry. The worst case is therefore three provider attempts per stage and nine provider attempts total. Ordinary `npm test` skips this test and never calls DeepSeek. The live test checks named-section overview completeness, source-anchor validity, warnings, model identity, stage status, privacy, and a 120-second latency ceiling without printing the key or full model response.

## Future worker replacement point

A future queue or Python worker can replace the synchronous provider orchestration behind the server use-case boundary. It must preserve the canonical `PaperStructure`, validated `PaperAnalysis`, stage-patch contracts, prompt-version metadata, grounding rules, and safe error behavior so the browser workspace remains provider- and worker-neutral.

## Non-goals and limitations

Phase 1 intentionally does not add PDF upload or rendering, page numbers, OCR, arXiv or DOI ingestion, robust table or figure extraction, a Python worker, Redis, a queue, PostgreSQL, durable retry sessions, a vector database, embeddings, authentication, billing, durable paper storage, real contextual inquiry, learning-ladder behavior, knowledge-state modeling, a cross-paper graph, or a mobile redesign.

Additional known limitations:

- Input is pasted text; deterministic structure detection is heuristic and records warnings when uncertain.
- Figure and table caption text is preserved as generic paragraph content; Phase 1 does not classify caption blocks or support PDF layout and scanned documents.
- Each stage sends the full paper once; there is no chunking or map-reduce.
- The synchronous endpoint is exposed to provider latency and hosting timeouts.
- Workspace and retry state remain in memory.
- Confidence is model-supplied metadata, not objective truth.
- Existing inquiry remains deterministic mock behavior and is not connected to DeepSeek.
