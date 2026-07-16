# Development

Install dependencies:

```bash
npm install
```

Start the app:

```bash
PAPERLADDER_LLM_PROVIDER=mock npm run dev
```

Mock is the default for tests and offline development. To opt in to DeepSeek, copy `.env.example` to the uncommitted `.env.local`, select `deepseek`, and set a valid `DEEPSEEK_API_KEY`. Never commit local keys or paper inputs. A failed DeepSeek request does not fall back to mock.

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

`.paperladder-eval/` is ignored. The committed fixture is synthetic and contains no user or copyrighted paper content. Automated tests use mock providers or injected transports and never call live DeepSeek.

Format code:

```bash
npm run format
```

See [Phase 1 Grounded Analysis](PHASE_1_GROUNDED_ANALYSIS.md) for provider setup, pipeline behavior, privacy rules, evaluation metrics, and current limitations.
