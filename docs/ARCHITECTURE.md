# PaperLadder Architecture

PaperLadder is a single Next.js application. Phase 1 adds server-owned PDF extraction and grounded paper analysis to the paper-primary Phase UI-1 workspace while retaining the Phase 0 domain services and API surface.

The dependency direction is:

```text
React UI -> text/PDF import and analysis HTTP clients -> thin API routes/use-cases
-> document-extraction domain -> mock or Mistral OCR adapter
-> paper-ingestion domain -> canonical PaperStructure
-> paper-analysis domain -> provider-neutral LLM boundary -> mock or DeepSeek adapter
```

`src/app` owns pages and thin API routes. `src/components/workspace` owns presentational reading-workspace components. `src/features/paper-import` owns source selection, the browser-safe PDF extraction client, and truthful extraction/import orchestration; `src/features/paper-workspace` owns analysis state, view models, and reading, inquiry, and analysis transitions. `src/modules/document-extraction` owns PDF limits, preflight, provider-neutral extracted pages and blocks, and extraction adapters. `src/modules/paper-structure` owns canonical sections, blocks, and anchors; `src/modules/paper-analysis` owns prompts, stage analyzers, grounding, normalization, orchestration, and patch merging; `src/modules/llm` owns provider-neutral analysis generation and transport adapters. `src/server/use-cases` owns HTTP-independent workflows, while `src/server/documentExtractionComposition.ts` and `src/server/analysisComposition.ts` are the only composition boundaries that select and construct their respective providers.

The active flow is:

```text
Paste text -> deterministic text structuring
or upload a PDF -> preflight -> extraction into provider-neutral pages and blocks
-> deterministic sections and source blocks, preserving PDF page numbers
-> concurrent overview, concept, and argument analysis
-> JSON, Zod, grounding, and normalization gates
-> source-linked reading
-> explicit contextual inquiry
-> recursive follow-up path
-> in-memory knowledge capture
```

## Workspace boundaries

- `features/paper-import` sends pasted text directly to analysis. For a PDF it validates the selected file locally, posts exactly one multipart file to `POST /api/papers/extract`, receives a validated extracted document, then makes a separate request to `POST /api/papers/analyze`. Its `uploading` phase ends only on the browser upload-complete event; `extracting` lasts until the extraction response arrives. These are two requests, so the progress labels intentionally do not imply server work that has not happened.
- `document-extraction` rejects non-PDF, oversized (over 50 MiB), over-100-page, encrypted, corrupt, and empty PDFs before the configured extraction provider is called. The UI scopes PDF import to English-language research papers. The Mistral mapper orders provider pages by page index, and extracted-document ingestion orders pages by page number before deterministic structuring. The extracted-document schema validates page counts and unique page numbers while preserving typed blocks, warnings, safe provider metadata, and provider-neutral page provenance.
- `paper-ingestion` has separate raw-text and extracted-document ingestion services. The latter preserves `pageNumber` on canonical paper blocks, so source anchors retain page provenance while remaining stable block- and offset-based references.
- `paper-analysis` produces complete or useful partial results whose overview, arguments, and concepts point to stable paper blocks.
- `inquiry` produces validated, contextual answers and suggested follow-ups rooted in a concept, argument, or selected passage.
- `features/paper-workspace` calls only the analysis endpoint and coordinates stage retry, source focus, inquiry trees, interaction history, and in-memory saved knowledge. React components render its state and dispatch user intent; they do not implement transitions or call providers.

Overview, concept, and argument stages run concurrently. A failed stage preserves unrelated accepted data, and a single-stage retry returns a validated patch. Accepted model output must pass non-empty content, JSON parsing, Zod validation, grounding validation, and normalization. Prompt versions and safe provider/model/timing metadata are recorded with each analysis.

Mistral OCR and DeepSeek have independent provider composition and configuration. Mistral receives a temporary server-side PDF upload, obtains a short-lived signed URL, and performs OCR; the service then makes a best-effort deletion attempt for the temporary upload. If the operation deadline is reached, it starts separately bounded best-effort cleanup, so deletion is never guaranteed. DeepSeek configuration, native `fetch` calls, authorization, prompts, raw output, and reasoning content also stay server-only. API keys, PDF bytes, raw extraction responses, signed URLs, and provider file IDs never enter browser bundles, API responses, persistence, or normal logs. A selected live provider never falls back silently to mock. Native `fetch` keeps the Mistral and DeepSeek transports injectable in tests without an additional provider SDK.

The paper reader is the primary workspace surface. Analysis and interaction navigation are secondary columns that can collapse at narrower desktop and tablet widths without replacing the reader.

## Retained Phase 0 services

The `tutor-agent`, `review-system`, `user-knowledge`, `concept-graph`, `concept-extraction`, and `processing-jobs` modules remain part of the architecture, along with their server use-cases and API routes. They are not removed merely because the familiarity-first dashboard is no longer mounted. Phase 1 analysis does not pretend its synchronous stage statuses are durable processing jobs.

The former `PaperInput`, `ConceptList`, `ConceptCard`, `TutorPanel`, and `ReviewPreview` components were removed because they encoded that superseded dashboard. Their removal is a presentation cleanup, not a removal of domain capability.

## Future durable-work boundary

The current PDF path is synchronous and sends the browser's bytes to the application route. If size, latency, or throughput requires it, a future migration can move uploads directly to object storage and create a durable extraction/analysis job without changing browser-facing source, provenance, or analysis contracts:

```text
Browser receives a signed object-storage upload target
-> browser uploads PDF directly and requests a durable job
-> queue dispatches extraction and analysis work
-> worker produces the same provider-neutral extracted document and typed stage patches
-> TypeScript boundary validates document, PaperStructure, anchors, and analysis metadata
-> browser receives durable progress and validated results
```

The future object-storage upload target is a narrowly scoped, time-limited browser-visible capability: the browser may hold it together with the reader-selected PDF bytes solely to upload the intended object. It is distinct from Mistral's server-only signed download URL and provider file ID. The UI must remain unaware of whether results came from mock TypeScript, live TypeScript providers, or a worker. The migration replaces server orchestration, not the domain contracts: page provenance, `PaperStructure`, `PaperAnalysis`, `AnalysisStagePatch`, `ConceptExtractionResult`, `TutorExplanation`, and `ProcessingJob` remain validated; provider responses, Mistral signed URLs and file IDs, prompts, secrets, and reasoning content remain server-side.

See [Phase 1 Grounded Analysis](PHASE_1_GROUNDED_ANALYSIS.md) for configuration, validation, retries, privacy, evaluation, and limitations.
