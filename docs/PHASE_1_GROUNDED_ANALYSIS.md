# Phase 1 Grounded Analysis

Phase 1 accepts pasted research-paper text or an English-language research-paper PDF, turns either source into deterministic source blocks, and returns validated, source-linked overview, concept, and argument analysis. PDF extraction and analysis are separate synchronous requests; analysis supports a full run or retrying one failed stage.

## Local setup

Install dependencies and copy the example environment file:

```bash
npm install
cp .env.example .env.local
```

The extraction and analysis providers have independent configuration:

```env
PAPERLADDER_LLM_PROVIDER=mock
DEEPSEEK_API_KEY=
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-v4-pro
PAPERLADDER_DOCUMENT_EXTRACTION_PROVIDER=mock
MISTRAL_API_KEY=
MISTRAL_OCR_BASE_URL=https://api.mistral.ai
MISTRAL_OCR_MODEL=mistral-ocr-4-0
```

Use the default `PAPERLADDER_LLM_PROVIDER=mock` and `PAPERLADDER_DOCUMENT_EXTRACTION_PROVIDER=mock` for automated tests, offline development, UI work, and local evaluation without external model calls. To opt in to DeepSeek analysis, set `PAPERLADDER_LLM_PROVIDER=deepseek` and provide `DEEPSEEK_API_KEY`; `DEEPSEEK_BASE_URL` and `DEEPSEEK_MODEL` are optional overrides. To opt in to PDF OCR, set `PAPERLADDER_DOCUMENT_EXTRACTION_PROVIDER=mistral` and provide `MISTRAL_API_KEY`; `MISTRAL_OCR_BASE_URL`, `MISTRAL_OCR_MODEL`, and the positive-integer `MISTRAL_OCR_TIMEOUT_MS` are optional overrides. Mistral defaults to HTTPS `https://api.mistral.ai`, `mistral-ocr-4-0`, and a 120-second operation timeout. Selecting either live provider without valid configuration fails safely; it never falls back silently to mock.

Start mock mode with:

```bash
PAPERLADDER_LLM_PROVIDER=mock npm run dev
```

## Import, provider, and server boundaries

Pasted text is sent directly to `POST /api/papers/analyze`. A PDF follows two independent requests: the browser validates its file selection and sends exactly one multipart `file` field to `POST /api/papers/extract`; when that endpoint returns a validated provider-neutral extracted document, the browser sends that document to `POST /api/papers/analyze`. The import UI moves from `uploading` to `extracting` only after the browser upload completes, then to `analyzing` only after extraction succeeds. It does not display estimated server progress, so the labels remain truthful at each request boundary. A successful extraction is retained if analysis fails, allowing analysis retry without uploading or OCR again.

PDF import is for English-language research papers. The route accepts only a single PDF no larger than 50 MiB and preflights its bytes before extraction. It rejects a wrong MIME type, invalid PDF signature or corruption, encryption, an empty document, and more than 100 pages. These ingress checks are independent of, and happen before, the selected extraction provider.

`DocumentExtractionProvider` in `src/modules/document-extraction` is the provider-neutral boundary for PDF extraction. The default mock provider makes local and ordinary test runs deterministic without network calls. In Mistral mode, only `src/server/documentExtractionComposition.ts` constructs the Mistral OCR adapter. Mistral receives a temporary server-side file upload, the server obtains a short-lived signed URL, requests OCR with `mistral-ocr-4-0`, and attempts to delete the temporary upload in all normal completion paths. If the overall operation times out, bounded best-effort cleanup runs separately. Mistral file IDs, signed URLs, raw OCR responses, and PDF bytes do not leave the server.

The `StructuredGenerationProvider` in `src/modules/llm` is the provider-neutral boundary for real analysis generation. In mock mode, server composition returns `MockPaperAnalysisProvider` directly; it does not construct a structured-generation provider, the three stage analyzers, or the paper-analysis orchestrator, and it records `mock-v1` for every stage. In DeepSeek mode, server composition constructs the DeepSeek adapter, injects it into the overview, concept, and argument analyzers, and passes those analyzers to the paper-analysis orchestrator. Only server composition imports the DeepSeek adapter. Extraction and analysis configuration are intentionally independent: mock or Mistral extraction can feed mock or DeepSeek analysis.

React components never call providers, and routes contain no prompts, model configuration, retry policy, or grounding logic. Mistral and DeepSeek calls use server-side native `fetch`; no provider SDK was added because each transport is small, testable with injection, and requires no additional runtime dependency.

## Deterministic source contract

Raw text is parsed before analysis into an ordered `PaperStructure` containing sections and blocks. The Mistral mapper orders provider pages by page index. The validated `ExtractedDocument` retains typed blocks, extraction warnings, safe provider metadata, and page provenance; extracted-document ingestion orders its pages by page number, converts typed blocks into canonical paper blocks, and retains page numbers on those blocks. Warnings and extraction metadata stay on the `ExtractedDocument`; raw-text blocks have no page number. Paper, section, and block IDs are derived deterministically from normalized source content and structural identity, so a single-stage retry resolves to the same source IDs.

Every accepted analysis item has provenance containing at least one `SourceAnchor`. An anchor names the real paper, section, and block and may include paired block-local offsets plus exact `selectedText`. For PDF imports, the referenced canonical block also carries its original page number. Precise spans are accepted only when offsets are in bounds and the selected text matches the source. A valid block-level anchor is used when precise offsets are unavailable; the UI does not fabricate a span.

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

The Phase 1 input ceiling is an estimated 200,000 tokens using the provider-neutral conservative estimator after either import path. Each stage request sends the complete structured paper; transient retries and validation repair may resend it. There is no chunking, map-reduce, streaming, queue, durable job, or asynchronous execution in this phase. Synchronous extraction and three synchronous analysis-provider requests can exceed route-duration limits on some hosting platforms; deployment timeouts must be evaluated before enabling live providers in production.

## Privacy and logging

Paper text is sent to DeepSeek only when an instance explicitly selects the DeepSeek provider. PDF bytes are sent to Mistral only when an instance explicitly selects Mistral extraction. Canonical paper and extracted-document text intentionally returns to the browser in validated extraction and analysis responses. API keys, authorization headers, uploaded PDF bytes, full prompts, raw model or OCR provider output, invalid raw output, complete provider responses, `reasoning_content`, Mistral signed URLs, and provider file IDs stay out of browser bundles, HTTP responses, persistence, and normal logs. Normal operational logs may contain safe provider/model identifiers, stage names, timings, error codes, and counts.

Do not commit `.env.local`, evaluation papers, raw provider logs, prompts, responses, reasoning traces, signed URLs, file IDs, or user attachments. Local evaluation inputs belong under the Git-ignored `.paperladder-eval/` directory.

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

Ordinary automated tests always use mock providers or injected transports and never call live Mistral or DeepSeek APIs.

### Live Mistral OCR smoke

Run one explicitly authorized live OCR extraction with:

```bash
npm run test:live:mistral-ocr
```

The script sets `RUN_LIVE_MISTRAL_OCR_TESTS=1`, loads the ignored `.env.local`, and is skipped unless Mistral extraction is selected and configured. It sends one synthetic scanned PDF through the live adapter, verifies validated page/block output and page provenance, and does not print keys, PDF bytes, signed URLs, file IDs, or raw OCR responses. Ordinary `npm test` skips it.

### Live DeepSeek smoke

Run one explicitly authorized live analysis with:

```bash
npm run test:live:deepseek
```

The command loads the ignored `.env.local` and performs one full synthetic-paper analysis. A normal run makes three provider calls: one each for overview, concepts, and arguments. Each stage permits at most one transient retry on its initial request plus at most one validation repair with no transient retry. The worst case is therefore three provider attempts per stage and nine provider attempts total. Ordinary `npm test` skips this test and never calls DeepSeek. The live test checks named-section overview completeness, source-anchor validity, warnings, model identity, stage status, privacy, and a 120-second latency ceiling without printing the key or full model response.

## Future durable-work replacement point

A future direct-to-object-storage upload and durable job can replace the synchronous PDF route and provider orchestration behind the server use-case boundary. The browser may temporarily hold its selected PDF bytes and a narrowly scoped, time-limited object-storage upload target to upload the intended object directly. That browser-visible upload capability is distinct from Mistral's server-only signed download URL and provider file ID. A queue or worker may then perform extraction, chunking, analysis, embeddings, or heavier pipeline steps. The migration must preserve the provider-neutral extracted document, canonical `PaperStructure` including page provenance, validated `PaperAnalysis`, stage-patch contracts, prompt-version metadata, grounding rules, and safe error behavior so the browser workspace remains provider- and worker-neutral. It must not expose Mistral provider file IDs or signed URLs, raw provider responses, prompts, or secrets to browser state or normal logs.

## Non-goals and limitations

Phase 1 intentionally does not add PDF rendering, arXiv or DOI ingestion, robust table or figure extraction, a Python worker, Redis, a queue, PostgreSQL, durable retry sessions, a vector database, embeddings, authentication, billing, durable paper storage, real contextual inquiry, learning-ladder behavior, durable multi-user knowledge-state modeling, a cross-paper graph, or a mobile redesign.

Additional known limitations:

- Text paste and PDF extraction both use heuristic deterministic structure detection and record warnings when uncertain. PDF OCR output is not a visual PDF renderer or a full layout-preservation system.
- Extracted captions, formulas, lists, references, and text become typed provider-neutral blocks, but robust figure/table semantics and layout reconstruction remain out of scope.
- PDF import is synchronous: browser upload, server extraction, and analysis are separate request boundaries with no durable resume or background job.
- Each stage request sends the complete structured paper; there is no chunking or map-reduce.
- Synchronous extraction and analysis remain exposed to provider latency and hosting timeouts.
- Workspace and retry state remain in memory.
- Confidence is model-supplied metadata, not objective truth.
- Existing inquiry remains deterministic mock behavior and is not connected to DeepSeek.
