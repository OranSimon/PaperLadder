import { DocumentExtractionError } from "@/modules/document-extraction/errors";
import { MockDocumentExtractionProvider } from "@/modules/document-extraction/mockDocumentExtractionProvider";
import { loadMistralOcrConfig } from "@/modules/document-extraction/providers/mistral/mistralOcrConfig";
import { MistralOcrProvider } from "@/modules/document-extraction/providers/mistral/mistralOcrProvider";
import {
  MistralOcrHttpTransport,
  type MistralFetch,
  type MistralOcrTransport
} from "@/modules/document-extraction/providers/mistral/mistralOcrTransport";
import type { DocumentExtractionProvider } from "@/modules/document-extraction/types";

export interface DocumentExtractionCompositionDependencies {
  env?: NodeJS.ProcessEnv;
  transport?: MistralOcrTransport;
  fetch?: MistralFetch;
}

export interface ComposedDocumentExtractionProvider {
  providerName: "mock" | "mistral";
  provider: DocumentExtractionProvider;
}

function missingProviderConfiguration(): DocumentExtractionError {
  return new DocumentExtractionError(
    "MISSING_PROVIDER_CONFIGURATION",
    "The server document extraction provider is not configured.",
    false
  );
}

export function createDocumentExtractionProvider(
  dependencies: DocumentExtractionCompositionDependencies = {}
): ComposedDocumentExtractionProvider {
  const env = dependencies.env ?? process.env;
  const configuredName = env.PAPERLADDER_DOCUMENT_EXTRACTION_PROVIDER?.trim() || "mock";

  if (configuredName === "mock") {
    return { providerName: "mock", provider: new MockDocumentExtractionProvider() };
  }
  if (configuredName !== "mistral") throw missingProviderConfiguration();

  try {
    const config = loadMistralOcrConfig(env);
    return {
      providerName: "mistral",
      provider: new MistralOcrProvider(config, {
        transport:
          dependencies.transport ??
          new MistralOcrHttpTransport(config, {
            ...(dependencies.fetch === undefined ? {} : { fetch: dependencies.fetch })
          })
      })
    };
  } catch {
    throw missingProviderConfiguration();
  }
}
