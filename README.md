# PaperLadder

PaperLadder is an AI-assisted research paper reading system. It keeps the paper primary, grounds analysis and questions in stable source blocks, and lets a reader save useful conclusions as personal knowledge.

The current product flow is:

```text
Paste paper text
-> deterministic sections and source blocks
-> staged grounded paper analysis
-> source-linked reading
-> explicit contextual inquiry
-> recursive follow-up path
-> in-memory knowledge capture
```

## Current Status

This repository contains Phase 1 grounded analysis in the Phase UI-1 reading workspace, on top of the Phase 0 domain foundation. It remains mock-first for tests and local development while supporting an explicitly configured server-side DeepSeek provider:

- Deterministic raw-text structuring with stable sections, blocks, and source anchors.
- Concurrent overview, concept, and argument stages with validated complete or useful partial results.
- Source-linked annotations, stage status, and targeted retry of a failed stage.
- A provider-neutral structured-generation boundary with mock and DeepSeek adapters.
- Mock contextual inquiry, tutor explanations, review cards, and legacy Phase 0 services.
- In-memory repositories only.
- No PDF/OCR, arXiv/DOI fetching, durable database, vector store, queue, Python worker, authentication, billing, or real provider-backed inquiry yet.

## Tech Stack

- Next.js App Router
- React
- TypeScript strict mode
- Zod
- Vitest
- ESLint
- Prettier

## Getting Started

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
PAPERLADDER_LLM_PROVIDER=mock npm run dev
```

Then open the local URL printed by Next.js, usually:

```text
http://localhost:3000
```

## Useful Commands

```bash
npm run lint
npm run typecheck
npm run test
npm run build
npm run eval:analysis -- <paper-file> [base-url]
npm run format
```

## Project Structure

```text
src/
  app/                 # Next.js pages and API routes
  components/
    workspace/         # Reading-workspace React components
  features/
    paper-workspace/   # Workspace state, transitions, dependencies, and view models
  modules/             # Domain modules, schemas, services, repositories
  server/
    use-cases/         # Cross-module product workflows
    analysisComposition.ts # Server-only analysis provider composition
    repositories.ts    # Phase 0 dependency wiring

scripts/
  evaluate-paper-analysis.mjs
  __fixtures__/        # Synthetic, non-sensitive evaluation paper

docs/
  ARCHITECTURE.md
  ARCHITECTURE_RULES.md
  DEVELOPMENT.md
  ROADMAP.md
  FUTURE_PYTHON_WORKER.md
```

The main dependency direction is:

```text
React UI -> analysis HTTP client -> API routes/use-cases -> analysis domain -> mock/DeepSeek
```

## Core Modules

- `paper-ingestion`: deterministically structures pasted paper text.
- `paper-structure`: owns canonical papers, sections, blocks, and source anchors.
- `paper-analysis`: owns prompts, staged analysis, grounding, normalization, annotations, orchestration, and patches.
- `inquiry`: validates contextual questions and source-grounded answers, including follow-ups.
- `concept-extraction`: extracts structured mock concepts from paper sections and explanations.
- `concept-graph`: stores concepts and relationships in memory.
- `user-knowledge`: tracks concept familiarity states per user.
- `tutor-agent`: returns mock explanations and child concepts.
- `review-system`: generates mock review cards.
- `processing-jobs`: models lightweight synchronous jobs for future async workflows.
- `llm`: defines provider-neutral structured generation plus server-side mock and DeepSeek adapters.
- `features/paper-workspace`: calls the unified analysis endpoint and orchestrates import, stage retry, source focus, inquiries, interaction history, and in-memory knowledge capture outside React components.

## Reading Workspace

The first screen imports paper text. Analysis starts automatically when the reader submits it, then opens a three-column workspace. Overview, Concepts, and Arguments remain usable when an unrelated stage fails, and failed stages can be retried independently.

1. Read the paper in the primary center column.
2. Use Overview, Arguments, and Concepts to inspect analysis and focus linked source blocks.
3. Ask explicit questions from a concept, argument, or selected passage.
4. Confirm or submit follow-ups to create intentional recursive inquiry branches.
5. Revisit questions, context, resolutions, and saved state in Interactions.
6. Save resolved knowledge in memory for the current process.

The five former `PaperInput`, `ConceptList`, `ConceptCard`, `TutorPanel`, and `ReviewPreview` components were superseded because they encoded the familiarity-first dashboard. Phase 0 tutor, review, user-knowledge, concept-graph, use-case, and API-route code remains available as domain infrastructure. API routes continue to use the fixed demo user ID `demo-user`.

## Architecture Notes

Business workflows live in `src/server/use-cases` and workspace transitions live in `src/features/paper-workspace`, not React components. UI code talks through a browser-safe HTTP client. Provider output passes non-empty content, JSON parsing, Zod validation, grounding validation, and normalization before it reaches workspace state. DeepSeek configuration, prompts, native `fetch` transport, keys, raw output, and reasoning content stay server-only, and DeepSeek failure never silently falls back to mock.

In DeepSeek mode, the overview, concept, and argument analyzers use prompt versions `paper-overview-v1`, `paper-concepts-v1`, and `paper-arguments-v1`. Each analyzer allows an initial provider call, at most one transient or empty-content retry, and at most one validation repair. Mock mode bypasses the structured-generation provider and all three analyzers: server composition uses `MockPaperAnalysisProvider` directly and records `mock-v1`. The Phase 1 estimated input limit is 200,000 tokens; there is no chunking, streaming, queue, or worker yet.

The active review scope is tracked in memory per user. This keeps the Phase 0 demo from leaking concepts between repeated paper builds while still avoiding persistent storage.

## Documentation

Start here:

- [Architecture](docs/ARCHITECTURE.md)
- [Architecture Rules](docs/ARCHITECTURE_RULES.md)
- [Phase 1 Grounded Analysis](docs/PHASE_1_GROUNDED_ANALYSIS.md)
- [Development](docs/DEVELOPMENT.md)
- [Roadmap](docs/ROADMAP.md)
- [Future Python Worker](docs/FUTURE_PYTHON_WORKER.md)

The original Superpowers design and implementation plan are also available under `docs/superpowers/`.
