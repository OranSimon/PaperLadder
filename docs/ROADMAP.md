# Roadmap

Current status: Phase 0, Phase UI-1, and Phase 1 are complete. Phase 2 is next.

## Phase 0 — Complete

Build the mock full-stack loop with clear module boundaries, in-memory repositories, Zod validation, and tests.

## Phase UI-1 — Complete

Add the document-first reading workspace, explicit inquiry flow, source navigation, interaction history, and in-memory knowledge capture.

## Phase 1 — Complete

Add text and PDF import, deterministic paper blocks and source anchors, and server-owned staged grounded analysis. PDF import now targets English-language research papers, enforces 50 MiB and 100-page limits, extracts provider-neutral pages and blocks with page provenance through mock or opt-in Mistral OCR 4, and keeps extraction separate from mock or DeepSeek analysis. Analysis supports bounded retry and repair, partial stage results, single-stage retry, prompt metadata, and source-linked overview, concepts, and arguments.

## Phase 2 — Next

Connect contextual inquiry to validated provider-backed analysis while retaining explicit user intent, source grounding, and safe provider boundaries.

## Phase 3 — Planned

Add durable PostgreSQL persistence behind repository and analysis-session interfaces, including durable paper, extraction, and retry state.

## Phase 4 — Planned

Introduce direct-to-object-storage PDF upload, durable jobs, a queue, and a worker for heavier extraction, chunking, embeddings, and throughput-sensitive pipelines behind existing TypeScript contracts. The current synchronous PDF/OCR path is implemented; durable storage and jobs remain future work.

## Later phases — Planned

Add authentication, billing, review scheduling, multi-user knowledge state, a learning ladder, cross-paper reuse, and broader learning features after their product and persistence contracts are designed.
