# PaperLadder Phase 0 Design

## Context

PaperLadder is an AI-assisted research paper learning system focused on prerequisite-driven understanding. It should help a user move from a paper's surface content into the concepts, methods, formulas, and background knowledge required to make the paper readable.

Phase 0 is not the full product. It is a clean, maintainable, extensible skeleton that demonstrates the core loop with mock data:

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

The main goal is architectural clarity. The implementation should avoid premature infrastructure while making future database, LLM, vector storage, and Python worker integrations straightforward.

## Approved Approach

Use a single Next.js application at the repository root for Phase 0.

The app will use:

- Next.js, React, and TypeScript.
- Strict TypeScript configuration.
- Zod for runtime validation.
- Vitest for unit tests.
- ESLint and Prettier for code quality.
- In-memory repositories and mock services.

The future monorepo shape is intentionally deferred. Phase 0 will use clear internal module boundaries so the project can later move toward:

```text
apps/
  web/
  worker/
packages/
  shared/
  database/
```

without rewriting the UI or core domain workflows.

## Architecture

The Phase 0 codebase will be organized around explicit boundaries:

```text
src/
  app/
  components/
  modules/
  server/
    use-cases/
    repositories.ts
```

`src/app` owns Next.js routing, pages, and API route handlers.

`src/components` owns mostly presentational React components. Components may hold local interaction state, but they must not contain business workflows, repository access, or provider-specific logic.

`src/modules` owns domain modules. Each major module exposes types, schemas, service contracts, and repository contracts or implementations when relevant.

`src/server/use-cases` owns cross-module workflows. Use-cases coordinate modules and repositories. They are the place where the product loop is assembled.

`src/server/repositories.ts` wires Phase 0 dependencies together, including in-memory repositories and mock providers.

The guiding dependency direction is:

```text
React UI -> API routes/use-cases -> modules/services/repositories -> mock providers
```

UI code should not know whether concept extraction is performed by mock TypeScript, a future LLM provider, or a future Python worker.

## Module Boundaries

### paper-ingestion

Accepts paper inputs and produces a `PaperStructure`.

Phase 0 supports raw text only. PDF upload, arXiv links, and DOI links are future input types.

The module exposes a `PaperIngestionService` interface so a future Python-backed parser can replace the mock raw-text implementation.

### paper-structure

Defines paper metadata, sections, paragraphs, formulas, figures, citations, and source spans.

Source traceability is part of the model from the beginning. Phase 0 spans will use synthetic `sectionId`, `paragraphIndex`, `startOffset`, and `endOffset` values where exact offsets are not available, but the schema must support linking concepts back to paper sections or text ranges later.

### concept-extraction

Extracts structured concepts from paper sections and generated explanations.

Phase 0 uses a mock extractor. The interface must support future implementations backed by a TypeScript LLM provider, Python worker API, local model, or external service.

All extraction output is structured JSON and validated with Zod before use.

### concept-graph

Stores concepts and relationships.

Phase 0 uses an in-memory repository with simple operations for adding concepts, adding relationships, listing concepts, and listing child concepts. It should not introduce graph algorithms or graph database assumptions.

Supported relationship types include:

- `PREREQUISITE_OF`
- `RELATED_TO`
- `USED_IN_PAPER`
- `EXPLAINS_METHOD`
- `ALIAS_OF`
- `CHILD_CONCEPT_OF`

### user-knowledge

Tracks each user's familiarity state for each concept.

This module is central to PaperLadder and remains separate from paper parsing, concept extraction, tutoring, review scheduling, and UI state.

Supported Phase 0 states are:

- `unknown`
- `seen`
- `partially_known`
- `known`
- `mastered`
- `needs_review`

The Phase 0 app will use a fixed `demo-user` identity, while still passing `userId` through the domain and use-case layers.

### tutor-agent

Generates explanations for unfamiliar concepts.

Phase 0 uses a mock tutor agent. It returns a short explanation, optional examples, optional formulas, and child concepts extracted from the explanation.

The tutor agent must not mutate repositories, databases, or UI state. It must not call an LLM SDK directly. Future LLM-backed behavior should go through the `llm` module.

### review-system

Generates mock review cards and models review scheduling metadata.

Phase 0 does not implement a spaced-repetition algorithm. It creates simple preview cards for concepts that are unknown, partially known, or need review, with scheduling fields limited to mock metadata.

Supported card types include:

- definition
- paper context
- formula
- comparison
- prerequisite
- application

### llm

Provides an abstraction layer for future language model providers.

No Phase 0 feature module should call a real LLM SDK. The module will define provider contracts and a mock provider only.

All future structured LLM output must be validated before entering domain workflows.

### processing-jobs

Models paper processing work even though Phase 0 runs synchronously.

The module will include in-memory jobs with these states:

- `queued`
- `processing`
- `completed`
- `failed`

This prepares the codebase for future asynchronous PDF parsing, LLM extraction, embeddings, and worker execution.

### shared

Contains shared errors, ID helpers, result helpers, validation helpers, and test utilities.

Shared code should stay genuinely generic. Domain-specific logic belongs in its owning module.

## Use-Case Data Flow

Cross-module workflows live in explicit use-case files:

```text
src/server/use-cases/ingestPaperText.ts
src/server/use-cases/extractConceptsForPaper.ts
src/server/use-cases/explainUnfamiliarConcept.ts
src/server/use-cases/updateUserConceptFamiliarity.ts
src/server/use-cases/generateReviewCards.ts
```

### ingestPaperText

Validates raw text input, creates a lightweight processing job, invokes `PaperIngestionService`, and returns a mock `PaperStructure` with job state.

### extractConceptsForPaper

Reads paper sections, invokes `ConceptExtractor.extractFromPaperSection`, validates the result, stores concepts and `USED_IN_PAPER` relationships, and returns concepts with the current user's knowledge state.

### updateUserConceptFamiliarity

Updates the `user-knowledge` repository only. It does not mutate tutor state, review state, concept extraction state, or UI state directly.

### explainUnfamiliarConcept

Invokes `TutorAgent.explainConcept`, validates the explanation, stores child concepts, creates relationships such as `CHILD_CONCEPT_OF` or `PREREQUISITE_OF`, and returns the explanation plus child concepts with user states.

### generateReviewCards

Reads concept graph and user knowledge state, then creates mock review cards for concepts that are unknown, partially known, or marked as needing review.

## UI Design

The first screen is the working PaperLadder loop, not a marketing landing page.

The UI includes:

- `PaperInput`: raw text paste area and submit action.
- `ConceptList`: recursive display of extracted parent and child concepts.
- `ConceptCard`: concept title, description, source hint, and familiarity controls.
- `TutorPanel`: selected unfamiliar concept, mock explanation, examples, formulas, and extracted child concepts.
- `ReviewPreview`: generated review cards based on current knowledge state.

The UI should make the ladder visible by showing child concepts under the unfamiliar parent concept that produced them.

React components should call API routes or use-case facades. They should not instantiate repositories, directly call mock extractors, or contain cross-module product workflows.

## API Design

API route handlers are thin wrappers over server use-cases.

Planned Phase 0 routes:

```text
POST /api/papers
POST /api/concepts/extract
POST /api/concepts/state
POST /api/tutor/explain
POST /api/review
```

`POST /api/papers` ingests raw text and returns paper structure and processing job state.

`POST /api/concepts/extract` extracts concepts for a paper.

`POST /api/concepts/state` updates the current user's concept familiarity.

`POST /api/tutor/explain` explains one concept and returns child concepts.

`POST /api/review` generates review card previews.

For Phase 0, API routes will use `demo-user` as the user ID. The use-cases will still accept `userId` explicitly so authentication can replace the fixed value later.

## Validation Strategy

Zod schemas will validate boundary data and mock provider output.

Schemas will be created for:

- `Paper`
- `PaperSection`
- `PaperStructure`
- `PaperIngestionInput`
- `Concept`
- `ConceptRelation`
- `ConceptExtractionResult`
- `UserConceptState`
- `TutorExplanation`
- `ReviewCard`
- `ProcessingJob`
- LLM structured output

All user-generated, external, or provider-generated data must be parsed before entering domain workflows.

## Testing Strategy

Vitest will cover the core Phase 0 transformations and state changes:

- Paper ingestion input validation.
- Concept extraction output validation.
- User familiarity state update.
- Recursive child concept creation.
- Tutor explanation output validation.
- Review card generation.

Tests should be placed close to the modules they exercise under `__tests__` directories.

## Documentation

Phase 0 will include:

```text
docs/ARCHITECTURE.md
docs/ARCHITECTURE_RULES.md
docs/DEVELOPMENT.md
docs/ROADMAP.md
docs/FUTURE_PYTHON_WORKER.md
```

`docs/ARCHITECTURE.md` explains module boundaries, dependency direction, and the product loop.

`docs/ARCHITECTURE_RULES.md` captures project rules: no business logic in React components, no direct LLM calls outside `llm`, no direct database assumptions, and use-case orchestration boundaries.

`docs/DEVELOPMENT.md` explains installation, local development, linting, typechecking, tests, and formatting.

`docs/ROADMAP.md` outlines future phases: persistence, real paper parsing, real LLM extraction, embeddings, review scheduling, and multi-user support.

`docs/FUTURE_PYTHON_WORKER.md` explains how a Python worker can later handle PDF parsing, NLP, embeddings, and AI pipelines without changing UI or core TypeScript use-cases.

## Explicit Non-Goals For Phase 0

Phase 0 will not implement:

- Real PDF parsing.
- arXiv fetching.
- DOI fetching.
- Real LLM provider integration.
- Real OpenAI, Anthropic, Gemini, or local model SDK calls.
- Python worker execution.
- Redis, BullMQ, Celery, or another queue.
- PostgreSQL or ORM integration.
- Vector storage.
- Full spaced-repetition scheduling.
- Authentication.

## Success Criteria

Phase 0 succeeds when the repository contains a runnable Next.js app that:

- Demonstrates the PaperLadder loop with mock data.
- Keeps product workflows out of React components.
- Validates structured data with Zod.
- Provides replaceable service and repository interfaces.
- Uses in-memory implementations only.
- Includes tests for the core transformations and state updates.
- Documents architecture, rules, development workflow, roadmap, and the future Python worker boundary.
