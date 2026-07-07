# Roadmap

## Phase 0

Build the mock full-stack loop with clear module boundaries, in-memory repositories, Zod validation, and tests.

## Phase 1

Add durable persistence with PostgreSQL behind repository interfaces. Keep UI and use-case contracts stable.

## Phase 2

Introduce a Python worker for PDF parsing, NLP, embeddings, and heavier AI pipelines through the processing job boundary.

## Phase 3

Add real LLM-backed concept extraction and tutoring through the `llm` abstraction or worker API.

## Phase 4

Add review scheduling, authentication, multi-user persistence, and cross-paper knowledge reuse.
