import { DeepSeekProvider } from "@/modules/llm/providers/deepseek/deepSeekProvider";
import type { DeepSeekTransport } from "@/modules/llm/providers/deepseek/deepSeekTransport";
import { loadDeepSeekConfig } from "@/modules/llm/providers/deepseek/deepSeekConfig";
import { getConfiguredLLMProviderName } from "@/modules/llm/providerRegistry";
import { ArgumentAnalyzer } from "@/modules/paper-analysis/analyzers/argumentAnalyzer";
import { ConceptAnalyzer } from "@/modules/paper-analysis/analyzers/conceptAnalyzer";
import { OverviewAnalyzer } from "@/modules/paper-analysis/analyzers/overviewAnalyzer";
import { PaperAnalysisError } from "@/modules/paper-analysis/errors";
import { MockPaperAnalysisProvider } from "@/modules/paper-analysis/mockPaperAnalysisProvider";
import { PaperAnalysisOrchestrator } from "@/modules/paper-analysis/orchestrator";
import type { PaperAnalysisProvider } from "@/modules/paper-analysis/service";

export interface AnalysisCompositionDependencies {
  env?: NodeJS.ProcessEnv;
  transport?: DeepSeekTransport;
  sleep?: (milliseconds: number) => Promise<void>;
  now?: () => string;
}

export interface ComposedPaperAnalysisProvider {
  providerName: "mock" | "deepseek";
  provider: PaperAnalysisProvider;
}

function missingProviderConfiguration(): PaperAnalysisError {
  return new PaperAnalysisError(
    "MISSING_PROVIDER_CONFIGURATION",
    "The server analysis provider is not configured.",
    { retryable: false }
  );
}

export function createPaperAnalysisProvider(
  dependencies: AnalysisCompositionDependencies = {}
): ComposedPaperAnalysisProvider {
  const env = dependencies.env ?? process.env;
  let providerName: "mock" | "deepseek";

  try {
    providerName = getConfiguredLLMProviderName(env);
  } catch {
    throw missingProviderConfiguration();
  }

  if (providerName === "mock") {
    return { providerName, provider: new MockPaperAnalysisProvider() };
  }

  let config;
  try {
    config = loadDeepSeekConfig(env);
  } catch {
    throw missingProviderConfiguration();
  }

  const llmProvider = new DeepSeekProvider(config, {
    ...(dependencies.transport === undefined ? {} : { transport: dependencies.transport }),
    ...(dependencies.sleep === undefined ? {} : { sleep: dependencies.sleep })
  });

  return {
    providerName,
    provider: new PaperAnalysisOrchestrator({
      providerName,
      model: config.model,
      overviewAnalyzer: new OverviewAnalyzer(llmProvider),
      conceptAnalyzer: new ConceptAnalyzer(llmProvider),
      argumentAnalyzer: new ArgumentAnalyzer(llmProvider),
      ...(dependencies.now === undefined ? {} : { now: dependencies.now })
    })
  };
}
