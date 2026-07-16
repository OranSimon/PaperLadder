import { readFile } from "node:fs/promises";

const INVALID_ANCHOR_CODES = new Set([
  "UNKNOWN_SECTION",
  "UNKNOWN_BLOCK",
  "INVALID_OFFSET",
  "TEXT_MISMATCH"
]);

export function createAnalysisReport(analysis) {
  const groundedItems = [
    ...(analysis.overview
      ? [
          analysis.overview.objective,
          analysis.overview.researchQuestion,
          ...analysis.overview.coreContributions,
          ...analysis.overview.methodSummary,
          ...analysis.overview.mainFindings,
          ...analysis.overview.limitations
        ]
      : []),
    ...analysis.concepts,
    ...analysis.argumentNodes
  ];

  const sourceCount = (item) => item.provenance.sourceAnchors.length;
  return {
    overviewItems:
      analysis.overview === null
        ? 0
        : 2 +
          analysis.overview.coreContributions.length +
          analysis.overview.methodSummary.length +
          analysis.overview.mainFindings.length +
          analysis.overview.limitations.length,
    concepts: analysis.concepts.length,
    argumentNodes: analysis.argumentNodes.length,
    argumentRelations: analysis.argumentRelations.length,
    sourceAnchorCoverage:
      groundedItems.length === 0
        ? 0
        : groundedItems.filter((item) => sourceCount(item) > 0).length / groundedItems.length,
    invalidAnchorCount: analysis.validationWarnings.filter((issue) =>
      INVALID_ANCHOR_CODES.has(issue.code)
    ).length,
    explicitStatements: groundedItems.filter(
      (item) => item.provenance.basis === "explicit_statement"
    ).length,
    modelInferences: groundedItems.filter((item) => item.provenance.basis === "model_inference")
      .length,
    stageDurationsMs: analysis.metadata.stageDurationsMs ?? {},
    stageStatuses: analysis.stageStatuses,
    validationWarnings: analysis.validationWarnings
  };
}

export async function evaluatePaperAnalysis(paperFile, baseUrl = "http://localhost:3000") {
  const text = await readFile(paperFile, "utf8");
  const endpoint = new URL("/api/papers/analyze", baseUrl);
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode: "full", text })
  });

  if (!response.ok) {
    throw new Error(`Analysis request failed with HTTP ${response.status}.`);
  }

  const payload = await response.json();
  if (
    payload?.kind !== "full" ||
    typeof payload.analysis !== "object" ||
    payload.analysis === null
  ) {
    throw new Error("Analysis endpoint returned an invalid full-analysis response.");
  }

  return createAnalysisReport(payload.analysis);
}

async function main() {
  const [paperFile, baseUrl] = process.argv.slice(2);
  if (!paperFile) {
    throw new Error("Usage: node scripts/evaluate-paper-analysis.mjs <paper-file> [base-url]");
  }

  const report = await evaluatePaperAnalysis(paperFile, baseUrl);
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}

if (import.meta.url === new URL(process.argv[1], "file:").href) {
  main().catch((error) => {
    const message = error instanceof Error ? error.message : "Evaluation failed.";
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
  });
}
