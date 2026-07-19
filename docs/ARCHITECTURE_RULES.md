# Architecture Rules

These are normative guardrails for current and future implementation work.

- React components do not directly access repositories.
- React components may not call LLM providers.
- React components do not contain cross-module product workflows.
- API routes may not contain prompts or retry logic; handlers stay thin and call use-cases.
- Cross-module workflows live in `src/server/use-cases`.
- `src/features/paper-workspace` owns reading, inquiry, and analysis transitions; `src/features/paper-import` owns source selection, extraction, and import orchestration. Both stay outside React components.
- Feature modules validate user-generated and external data with Zod.
- Only provider composition may import the DeepSeek adapter.
- Only document-extraction composition may import the Mistral OCR adapter.
- Extraction and analysis are separate provider boundaries; Mistral OCR must not become an analysis dependency, and DeepSeek must not become an extraction dependency.
- Accepted analysis-provider output passes non-empty-content, JSON parsing, Zod validation, grounding validation, and normalization gates before it enters application state.
- Extracted documents pass PDF preflight and Zod validation before deterministic paper ingestion; extraction output remains provider-neutral and preserves page provenance.
- Raw model output and reasoning content are not accepted, persisted, returned, or normally logged.
- Source anchors reference real paper sections and blocks; precise offsets must match selected source text.
- Failed analysis stages preserve unrelated successful stages.
- DeepSeek failure never falls back silently to mock.
- Mistral OCR failure never falls back silently to mock.
- Prompt versions are recorded in analysis metadata.
- Canonical paper and extracted-document text intentionally returns to the browser in validated extraction and analysis responses. API keys, raw provider responses, full prompts, reasoning content, Mistral signed URLs and file IDs, and uploaded PDF bytes remain out of browser bundles, HTTP responses, persistence, and normal logs.
- Provider-specific transport belongs in `src/modules/llm`; domain types remain provider-neutral.
- Provider-specific document-extraction transport belongs in `src/modules/document-extraction`; paper-ingestion and paper-analysis consume only validated provider-neutral shapes.
- New dependencies require a documented reason. DeepSeek currently uses native server-side `fetch`, so no OpenAI-compatible SDK is required.
- Phase 0 repositories are in-memory only.
- Python worker assumptions stay outside UI components and core React state.
- Import progress reflects request boundaries honestly: `uploading` ends on browser upload completion, `extracting` ends on extraction completion, and `analyzing` is a separate request.
