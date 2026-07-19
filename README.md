# PaperLadder

PaperLadder is an AI-assisted research paper reading system. It keeps the paper primary, grounds analysis and questions in stable source blocks, and lets a reader save useful conclusions as personal knowledge.

The current product flow is:

```text
Paste paper text or upload a PDF
-> raw-text structuring or PDF extraction with page provenance
-> deterministic sections and source blocks
-> staged grounded paper analysis
-> source-linked reading
-> explicit contextual inquiry
-> recursive follow-up path
-> in-memory knowledge capture
```

## Current Status

This repository contains Phase 1 grounded analysis in the Phase UI-1 reading workspace, on top of the Phase 0 domain foundation. It remains mock-first for tests and local development while supporting explicitly configured server-side extraction and analysis providers:

- Text paste and PDF import. PDFs are limited to English-language research papers, 50 MiB, and 100 pages; invalid, corrupt, and encrypted files are rejected before extraction.
- Deterministic raw-text and extracted-document structuring with stable sections, blocks, source anchors, and PDF page provenance.
- Provider-neutral document extraction with a local mock default and opt-in Mistral OCR 4 (`mistral-ocr-4-0`).
- Concurrent overview, concept, and argument stages with validated complete or useful partial results.
- Source-linked annotations, stage status, and targeted retry of a failed stage.
- A provider-neutral structured-generation boundary with mock and DeepSeek adapters.
- Mock contextual inquiry, tutor explanations, review cards, and legacy Phase 0 services.
- In-memory repositories only.
- No arXiv/DOI fetching, durable database, vector store, queue, Python worker, authentication, billing, or real provider-backed inquiry yet.

## Tech Stack

- Next.js App Router
- React
- TypeScript strict mode
- Zod
- Vitest
- ESLint
- Prettier

## Getting Started

Prerequisites: Node.js `^20.19.0` or `>=22.12.0`, plus npm.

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
    paper-import/      # Text/PDF source selection and import orchestration
    paper-workspace/   # Workspace state, transitions, dependencies, and view models
  modules/             # Domain modules, schemas, services, repositories
  server/
    use-cases/         # Cross-module product workflows
    analysisComposition.ts # Server-only analysis provider composition
    documentExtractionComposition.ts # Server-only extraction provider composition
    repositories.ts    # Phase 0 dependency wiring

scripts/
  evaluate-paper-analysis.mjs
  __fixtures__/        # Synthetic, non-sensitive evaluation paper

docs/
  ARCHITECTURE.md
  ARCHITECTURE_RULES.md
  DEVELOPMENT.md
  PHASE_1_GROUNDED_ANALYSIS.md
  ROADMAP.md
```

The main dependency direction is:

```text
React UI -> import/analysis HTTP clients -> API routes/use-cases
-> document extraction domain -> mock/Mistral OCR
-> analysis domain -> mock/DeepSeek
```

## Core Modules

- `paper-ingestion`: deterministically structures raw text or a provider-neutral extracted document.
- `document-extraction`: validates PDF ingress and defines extracted pages, blocks, warnings, and provider-neutral extraction contracts.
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
- `features/paper-import`: coordinates text or PDF import, truthful upload/extraction/analysis progress, cancellation, and analysis retry without re-extracting a successful PDF.
- `features/paper-workspace`: calls the analysis endpoint and orchestrates stage retry, source focus, inquiries, interaction history, and in-memory knowledge capture outside React components.

## Reading Workspace

The first screen accepts pasted text or an English-language research-paper PDF. Pasted text goes directly to analysis. A PDF is validated, uploaded to the server, extracted, and then sent in a separate analysis request; the interface advances from uploading to extracting only when the browser upload finishes, not when OCR finishes. Analysis starts automatically once the selected source is ready, then opens a three-column workspace. Overview, Concepts, and Arguments remain usable when an unrelated stage fails, and failed stages can be retried independently. After a successful PDF extraction, an analysis failure can retry analysis without uploading or extracting the PDF again.

1. Read the paper in the primary center column.
2. Use Overview, Arguments, and Concepts to inspect analysis and focus linked source blocks.
3. Ask explicit questions from a concept, argument, or selected passage.
4. Confirm or submit follow-ups to create intentional recursive inquiry branches.
5. Revisit questions, context, resolutions, and saved state in Interactions.
6. Save resolved knowledge in memory for the current process.

The five former `PaperInput`, `ConceptList`, `ConceptCard`, `TutorPanel`, and `ReviewPreview` components were superseded because they encoded the familiarity-first dashboard. Phase 0 tutor, review, user-knowledge, concept-graph, use-case, and API-route code remains available as domain infrastructure. API routes continue to use the fixed demo user ID `demo-user`.

## Architecture Notes

Business workflows live in `src/server/use-cases`, import transitions live in `src/features/paper-import`, and workspace transitions live in `src/features/paper-workspace`, not React components. UI code talks through browser-safe HTTP clients. PDF extraction and analysis are separate provider boundaries: a provider-neutral extracted document is validated before deterministic ingestion, and analysis output passes non-empty content, JSON parsing, Zod validation, grounding validation, and normalization before it reaches workspace state. Mistral and DeepSeek configuration, prompts, native `fetch` transport, keys, raw output, signed URLs, Mistral file IDs, and PDF bytes stay server-only. Neither selected live provider silently falls back to mock.

Mistral OCR uses a temporary upload, short-lived signed URL, OCR request, and deletion attempt; a timed-out request triggers bounded best-effort cleanup. In DeepSeek mode, the overview, concept, and argument analyzers use prompt versions `paper-overview-v1`, `paper-concepts-v1`, and `paper-arguments-v1`. Each analyzer allows an initial provider call, at most one transient or empty-content retry, and at most one validation repair. Mock mode bypasses the structured-generation provider and all three analyzers: server composition uses `MockPaperAnalysisProvider` directly and records `mock-v1`. The Phase 1 estimated input limit is 200,000 tokens after either import path; there is no chunking, streaming, durable job, or worker yet.

The active review scope is tracked in memory per user. This keeps the Phase 0 demo from leaking concepts between repeated paper builds while still avoiding persistent storage.

## Documentation

Start here:

- [Architecture](docs/ARCHITECTURE.md)
- [Architecture Rules](docs/ARCHITECTURE_RULES.md)
- [Phase 1 Grounded Analysis](docs/PHASE_1_GROUNDED_ANALYSIS.md)
- [Development](docs/DEVELOPMENT.md)
- [Roadmap](docs/ROADMAP.md)

The original Superpowers design and implementation plan are also available under `docs/superpowers/`.
