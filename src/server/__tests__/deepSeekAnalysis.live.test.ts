/** @vitest-environment node */

import { readFile } from "node:fs/promises";
import { describe, it } from "vitest";
import { ExtractedDocumentIngestionService } from "@/modules/paper-ingestion/extractedDocumentIngestionService";
import { RawTextIngestionService } from "@/modules/paper-ingestion/rawTextIngestionService";
import { validateSourceAnchor } from "@/modules/paper-structure/anchors";
import type { AnalysisStage, PaperAnalysis } from "@/modules/paper-analysis/types";
import { createPaperAnalysisProvider } from "@/server/analysisComposition";
import { analyzePaper } from "@/server/use-cases/analyzePaper";

const liveEnabled = process.env.RUN_LIVE_DEEPSEEK_TESTS === "1";

function assertInvariant(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}

function groundedItems(analysis: PaperAnalysis) {
  const overviewItems =
    analysis.overview === null
      ? []
      : [
          analysis.overview.objective,
          analysis.overview.researchQuestion,
          ...analysis.overview.coreContributions,
          ...analysis.overview.methodSummary,
          ...analysis.overview.mainFindings,
          ...analysis.overview.limitations
        ];
  return [...overviewItems, ...analysis.concepts, ...analysis.argumentNodes];
}

describe.skipIf(!liveEnabled)("live DeepSeek analysis", () => {
  it("returns a complete, grounded synthetic-paper analysis in one full run", async () => {
    const apiKey = process.env.DEEPSEEK_API_KEY?.trim();
    assertInvariant(apiKey, "Live DeepSeek smoke requires DEEPSEEK_API_KEY.");
    const text = await readFile(
      new URL("../../../scripts/__fixtures__/synthetic-paper.txt", import.meta.url),
      "utf8"
    );
    const composed = createPaperAnalysisProvider({
      env: { ...process.env, PAPERLADDER_LLM_PROVIDER: "deepseek" }
    });
    const startedAt = Date.now();
    const analysis = await analyzePaper(
      { mode: "full", source: { kind: "raw_text", text } },
      {
        rawTextIngestionService: new RawTextIngestionService(),
        extractedDocumentIngestionService: new ExtractedDocumentIngestionService(),
        analysisProvider: composed.provider
      }
    );
    const elapsedMs = Date.now() - startedAt;
    const expectedModel = process.env.DEEPSEEK_MODEL?.trim() || "deepseek-v4-pro";

    assertInvariant(analysis.metadata.provider === "deepseek", "Unexpected live provider.");
    assertInvariant(analysis.metadata.model === expectedModel, "Unexpected live model.");
    assertInvariant(analysis.overview !== null, "Live overview was missing.");
    assertInvariant(analysis.overview.methodSummary.length > 0, "Live methods were missing.");
    assertInvariant(analysis.overview.mainFindings.length > 0, "Live findings were missing.");
    assertInvariant(analysis.overview.limitations.length > 0, "Live limitations were missing.");
    assertInvariant(
      analysis.validationWarnings.length === 0,
      "Live grounding warnings were returned."
    );
    assertInvariant(elapsedMs <= 120_000, "Live analysis exceeded 120 seconds.");

    const expectedStages: AnalysisStage[] = ["structure", "overview", "concepts", "arguments"];
    for (const stage of expectedStages) {
      const status = analysis.stageStatuses.find((candidate) => candidate.stage === stage);
      assertInvariant(status?.status === "completed", `Live ${stage} stage was incomplete.`);
      assertInvariant(status.retryable === false, `Live ${stage} stage remained retryable.`);
    }

    for (const item of groundedItems(analysis)) {
      assertInvariant(
        item.provenance.sourceAnchors.length > 0,
        "Live item lacked a source anchor."
      );
      for (const anchor of item.provenance.sourceAnchors) {
        assertInvariant(
          validateSourceAnchor(analysis.document, anchor).length === 0,
          "Live source anchor was invalid."
        );
      }
    }

    const serialized = JSON.stringify(analysis);
    assertInvariant(!serialized.includes(apiKey), "Live result exposed the API key.");
    assertInvariant(
      !serialized.includes("reasoning_content"),
      "Live result exposed reasoning content."
    );
  }, 130_000);
});
