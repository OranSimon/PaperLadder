# Future Python Worker

Phase 1 keeps deterministic paper ingestion, grounded analysis, concept extraction, and tutoring behind TypeScript interfaces. The current grounded-analysis route is intentionally synchronous; hosting timeout or throughput requirements may justify a worker later.

A future worker can plug in through this flow:

```text
User submits paper
-> TypeScript API validates input and creates a durable job
-> queue dispatches job to Python worker
-> Python parses PDF or text and emits canonical sections and blocks
-> worker performs staged analysis, chunking, OCR, or embeddings as required
-> TypeScript boundary validates PaperStructure, PaperAnalysis, anchors, and metadata
-> worker writes durable results or returns typed stage patches
-> TypeScript API serves validated structured data to the UI
```

The UI should not know whether results came from mock TypeScript, a TypeScript LLM provider, or a Python worker. A worker replaces orchestration behind server use-cases; it does not move provider calls, prompts, secrets, or retry logic into React or API routes.

The worker boundary must preserve deterministic source identity and the existing domain shapes: `PaperStructure`, `PaperAnalysis`, `AnalysisStagePatch`, `ConceptExtractionResult`, `TutorExplanation`, and `ProcessingJob`. Accepted worker results still pass Zod, grounding, and normalization checks, preserve successful stages, record prompt or pipeline versions, and exclude raw output and reasoning content.
