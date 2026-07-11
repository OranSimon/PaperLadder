# PaperLadder

PaperLadder is an AI-assisted research paper reading system. It keeps the paper primary, grounds analysis and questions in stable source passages, and lets a reader save useful conclusions as personal knowledge.

The current product flow is:

```text
Paste or load paper text
-> automatic paper analysis
-> source-linked reading
-> explicit contextual inquiry
-> recursive follow-up path
-> in-memory knowledge capture
```

## Current Status

This repository contains the Phase UI-1 reading workspace on top of the Phase 0 domain foundation. It remains intentionally mock-first and architecture-first:

- Raw text input with a bundled paper sample.
- Mock paper ingestion, automatic paper analysis, contextual inquiry, concept extraction, tutor explanations, review cards, jobs, and LLM provider.
- In-memory repositories only.
- No real PDF parsing, arXiv/DOI fetching, database, vector store, queue, Python worker, authentication, or real LLM SDK integration yet.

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
npm run dev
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
    repositories.ts    # Phase 0 dependency wiring

docs/
  ARCHITECTURE.md
  ARCHITECTURE_RULES.md
  DEVELOPMENT.md
  ROADMAP.md
  FUTURE_PYTHON_WORKER.md
```

The main dependency direction is:

```text
React UI -> API routes/use-cases -> modules/services/repositories -> mock providers
```

## Core Modules

- `paper-ingestion`: accepts raw paper text and returns a mock paper structure.
- `paper-structure`: models papers, sections, paragraphs, and source spans.
- `paper-analysis`: validates and returns source-linked overview, arguments, and concepts.
- `inquiry`: validates contextual questions and source-grounded answers, including follow-ups.
- `concept-extraction`: extracts structured mock concepts from paper sections and explanations.
- `concept-graph`: stores concepts and relationships in memory.
- `user-knowledge`: tracks concept familiarity states per user.
- `tutor-agent`: returns mock explanations and child concepts.
- `review-system`: generates mock review cards.
- `processing-jobs`: models lightweight synchronous jobs for future async workflows.
- `llm`: defines a mock-only provider abstraction for future LLM integrations.
- `features/paper-workspace`: orchestrates import, analysis, source focus, inquiries, interaction history, and in-memory knowledge capture outside React components.

## Reading Workspace

The first screen imports paper text. Analysis starts automatically when the reader submits it, then opens a three-column workspace:

1. Read the paper in the primary center column.
2. Use Overview, Arguments, and Concepts to inspect analysis and focus linked source blocks.
3. Ask explicit questions from a concept, argument, or selected passage.
4. Confirm or submit follow-ups to create intentional recursive inquiry branches.
5. Revisit questions, context, resolutions, and saved state in Interactions.
6. Save resolved knowledge in memory for the current process.

The five former `PaperInput`, `ConceptList`, `ConceptCard`, `TutorPanel`, and `ReviewPreview` components were superseded because they encoded the familiarity-first dashboard. Phase 0 tutor, review, user-knowledge, concept-graph, use-case, and API-route code remains available as domain infrastructure. API routes continue to use the fixed demo user ID `demo-user`.

## Architecture Notes

Business workflows live in `src/server/use-cases` and workspace transitions live in `src/features/paper-workspace`, not React components. UI code talks through injected workspace dependencies, and provider output is validated at the module boundary before it reaches workspace state. Domain modules expose interfaces and Zod schemas so future implementations can replace mocks without rewriting the product loop.

The active review scope is tracked in memory per user. This keeps the Phase 0 demo from leaking concepts between repeated paper builds while still avoiding persistent storage.

## Documentation

Start here:

- [Architecture](docs/ARCHITECTURE.md)
- [Architecture Rules](docs/ARCHITECTURE_RULES.md)
- [Development](docs/DEVELOPMENT.md)
- [Roadmap](docs/ROADMAP.md)
- [Future Python Worker](docs/FUTURE_PYTHON_WORKER.md)

The original Superpowers design and implementation plan are also available under `docs/superpowers/`.
