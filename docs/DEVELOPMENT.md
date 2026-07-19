# Development

## Prerequisites

- Node.js `^20.19.0` or `>=22.12.0`
- npm

Install the exact dependency versions recorded in `package-lock.json`:

```bash
npm ci
```

Use `npm install` when intentionally updating dependencies or the lock file:

```bash
npm install
```

Start the app:

```bash
PAPERLADDER_LLM_PROVIDER=mock npm run dev
```

Mock is the default for both extraction and analysis in tests and offline development. Copy `.env.example` to the uncommitted `.env.local` before opting in to a live provider. Set `PAPERLADDER_DOCUMENT_EXTRACTION_PROVIDER=mistral` with `MISTRAL_API_KEY` to use Mistral OCR 4 for PDF extraction; set `PAPERLADDER_LLM_PROVIDER=deepseek` with `DEEPSEEK_API_KEY` to use DeepSeek for analysis. The provider choices are independent, so Mistral extraction can feed mock analysis and mock extraction can feed DeepSeek analysis. A selected live provider fails safely and never falls back to mock.

PDF import accepts English-language research-paper PDFs up to 50 MiB and 100 pages. The server rejects non-PDF, corrupt, encrypted, and empty files before calling the extraction provider. Keep keys, paper text, PDFs, raw provider responses, signed URLs, and provider file IDs out of commits and logs.

Run checks:

```bash
npm run lint
npm run typecheck
npm run test
npm run build
```

Run the local mock analysis evaluation in a second terminal after starting the app:

```bash
mkdir -p .paperladder-eval
cp scripts/__fixtures__/synthetic-paper.txt .paperladder-eval/synthetic-paper.txt
npm run eval:analysis -- .paperladder-eval/synthetic-paper.txt http://localhost:3000
```

`.paperladder-eval/` is ignored. The committed fixture is synthetic and contains no user or copyrighted paper content. Automated tests use mock providers or injected transports and never call live Mistral or DeepSeek.

Run the opt-in live Mistral OCR smoke test only with an explicitly configured `.env.local` containing `PAPERLADDER_DOCUMENT_EXTRACTION_PROVIDER=mistral` and `MISTRAL_API_KEY`:

```bash
npm run test:live:mistral-ocr
```

The test is skipped unless `RUN_LIVE_MISTRAL_OCR_TESTS=1` (set by the script) and required configuration is present. It uses a synthetic scanned PDF and does not print the key, PDF bytes, signed URL, Mistral file ID, or raw OCR response.

Format code:

```bash
npm run format
```

See [Phase 1 Grounded Analysis](PHASE_1_GROUNDED_ANALYSIS.md) for provider setup, pipeline behavior, privacy rules, evaluation metrics, and current limitations.
