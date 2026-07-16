# PaperLadder Architecture

PaperLadder is a single Next.js application. Phase 1 adds server-owned grounded paper analysis to the paper-primary Phase UI-1 workspace while retaining the Phase 0 domain services and API surface.

The dependency direction is:

```text
React UI -> analysis HTTP client -> API routes/use-cases -> analysis domain -> provider-neutral LLM boundary
                                                                -> mock or DeepSeek adapter
```

`src/app` owns pages and thin API routes. `src/components/workspace` owns presentational reading-workspace components. `src/features/paper-workspace` owns the browser-safe HTTP client, workspace state, view models, injected dependencies, and transitions. `src/modules/paper-structure` owns canonical sections, blocks, and anchors; `src/modules/paper-analysis` owns prompts, stage analyzers, grounding, normalization, orchestration, and patch merging; `src/modules/llm` owns provider-neutral generation and transport adapters. `src/server/use-cases` owns HTTP-independent workflows, while `src/server/analysisComposition.ts` is the only composition boundary that selects and constructs a provider.

The active flow is:

```text
Paste paper text
-> deterministic sections and source blocks
-> concurrent overview, concept, and argument analysis
-> JSON, Zod, grounding, and normalization gates
-> source-linked reading
-> explicit contextual inquiry
-> recursive follow-up path
-> in-memory knowledge capture
```

## Workspace boundaries

- `paper-analysis` produces complete or useful partial results whose overview, arguments, and concepts point to stable paper blocks.
- `inquiry` produces validated, contextual answers and suggested follow-ups rooted in a concept, argument, or selected passage.
- `features/paper-workspace` calls only the unified server analysis endpoint and coordinates import, stage retry, source focus, inquiry trees, interaction history, and in-memory saved knowledge. React components render its state and dispatch user intent; they do not implement transitions or call providers.

Overview, concept, and argument stages run concurrently. A failed stage preserves unrelated accepted data, and a single-stage retry returns a validated patch. Accepted model output must pass non-empty content, JSON parsing, Zod validation, grounding validation, and normalization. Prompt versions and safe provider/model/timing metadata are recorded with each analysis.

DeepSeek configuration, native `fetch` calls, authorization, prompts, raw output, and reasoning content stay server-only. A selected DeepSeek provider never falls back silently to mock. Native `fetch` avoids an additional OpenAI-compatible SDK dependency and keeps the transport injectable in tests.

The paper reader is the primary workspace surface. Analysis and interaction navigation are secondary columns that can collapse at narrower desktop and tablet widths without replacing the reader.

## Retained Phase 0 services

The `tutor-agent`, `review-system`, `user-knowledge`, `concept-graph`, `concept-extraction`, and `processing-jobs` modules remain part of the architecture, along with their server use-cases and API routes. They are not removed merely because the familiarity-first dashboard is no longer mounted. Phase 1 analysis does not pretend its synchronous stage statuses are durable processing jobs.

The former `PaperInput`, `ConceptList`, `ConceptCard`, `TutorPanel`, and `ReviewPreview` components were removed because they encoded that superseded dashboard. Their removal is a presentation cleanup, not a removal of domain capability.

See [Phase 1 Grounded Analysis](PHASE_1_GROUNDED_ANALYSIS.md) for configuration, validation, retries, privacy, evaluation, and limitations.
