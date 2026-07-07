# PaperLadder

PaperLadder is an AI-assisted research paper learning system. Instead of only asking, "What does this paper say?", PaperLadder asks, "What do I need to understand before this paper becomes readable to me?"

Phase 0 is a small full-stack skeleton that demonstrates the core product loop with mock data:

```text
Paste paper text
-> create a mock paper structure
-> extract mock concepts
-> mark concepts as familiar or unfamiliar
-> explain unfamiliar concepts
-> extract child concepts from explanations
-> update personal knowledge state
-> preview review cards
```

## Current Status

This repository is the Phase 0 implementation. It is intentionally mock-first and architecture-first:

- Raw text input only.
- Mock paper ingestion, concept extraction, tutor explanations, review cards, jobs, and LLM provider.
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
  components/          # Presentational React components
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
- `concept-extraction`: extracts structured mock concepts from paper sections and explanations.
- `concept-graph`: stores concepts and relationships in memory.
- `user-knowledge`: tracks concept familiarity states per user.
- `tutor-agent`: returns mock explanations and child concepts.
- `review-system`: generates mock review cards.
- `processing-jobs`: models lightweight synchronous jobs for future async workflows.
- `llm`: defines a mock-only provider abstraction for future LLM integrations.

## Phase 0 Demo Flow

The first screen is the working PaperLadder loop:

1. Paste or use the default paper text.
2. Build the ladder.
3. Review extracted concepts.
4. Mark concepts as familiar, unknown, or needing review.
5. Explain a concept to reveal child concepts.
6. Refresh review cards.

For Phase 0, API routes use the fixed demo user ID `demo-user`.

## Architecture Notes

Business workflows live in `src/server/use-cases`, not React components. UI code talks to API routes and validates API responses before writing them into state. Domain modules expose interfaces and Zod schemas so future implementations can replace Phase 0 mocks without rewriting the product loop.

The active review scope is tracked in memory per user. This keeps the Phase 0 demo from leaking concepts between repeated paper builds while still avoiding persistent storage.

## Documentation

Start here:

- [Architecture](docs/ARCHITECTURE.md)
- [Architecture Rules](docs/ARCHITECTURE_RULES.md)
- [Development](docs/DEVELOPMENT.md)
- [Roadmap](docs/ROADMAP.md)
- [Future Python Worker](docs/FUTURE_PYTHON_WORKER.md)

The original Superpowers design and implementation plan are also available under `docs/superpowers/`.
