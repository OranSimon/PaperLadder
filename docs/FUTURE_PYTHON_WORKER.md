# Future Python Worker

Phase 0 keeps paper ingestion, concept extraction, and tutoring behind TypeScript interfaces.

A future worker can plug in through this flow:

```text
User submits paper
-> TypeScript API creates ProcessingJob
-> queue dispatches job to Python worker
-> Python parses PDF, chunks text, extracts concepts, creates embeddings
-> worker writes results to PostgreSQL or returns typed results
-> TypeScript API serves structured data to the UI
```

The UI should not know whether results came from mock TypeScript, a TypeScript LLM provider, or a Python worker.

The worker boundary should preserve the existing domain shapes: `PaperStructure`, `ConceptExtractionResult`, `TutorExplanation`, and `ProcessingJob`.
