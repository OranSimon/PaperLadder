import { MockInquiryAnswerProvider } from "@/modules/inquiry/mockInquiryAnswerProvider";
import type { InquiryAnswerProvider } from "@/modules/inquiry/service";
import type { PaperAnalysisSource } from "@/modules/paper-ingestion/analysisSource";
import type { PaperAnalysisErrorCode } from "@/modules/paper-analysis/errors";
import type {
  AnalysisStagePatch,
  PaperAnalysis,
  RetryableAnalysisStage
} from "@/modules/paper-analysis/types";
import {
  analysisErrorResponseSchema,
  fullAnalysisResponseSchema,
  stageAnalysisResponseSchema
} from "@/server/use-cases/validation";
import { makeId } from "@/modules/shared/ids";

export { bundledSamplePaperText as samplePaperText } from "@/modules/paper-analysis/mockPaperAnalysisData";

export interface PaperAnalysisClient {
  analyze(source: PaperAnalysisSource): Promise<PaperAnalysis>;
  retryStage(
    source: PaperAnalysisSource,
    stage: RetryableAnalysisStage
  ): Promise<AnalysisStagePatch>;
}

export class PaperAnalysisClientError extends Error {
  constructor(
    public readonly code: PaperAnalysisErrorCode,
    message: string,
    public readonly retryable: boolean
  ) {
    super(message);
    this.name = "PaperAnalysisClientError";
  }
}

export type PaperAnalysisFetch = (
  input: string | URL | Request,
  init?: RequestInit
) => Promise<Response>;

export interface WorkspaceDependencies {
  analysisClient: PaperAnalysisClient;
  inquiryAnswerProvider: InquiryAnswerProvider;
  makeId(prefix: string): string;
}

async function postAnalysis(
  fetcher: PaperAnalysisFetch,
  body:
    | { mode: "full"; source: PaperAnalysisSource }
    | { mode: "stage"; source: PaperAnalysisSource; stage: RetryableAnalysisStage }
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetcher("/api/papers/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
  } catch {
    throw new PaperAnalysisClientError(
      "PROVIDER_UPSTREAM",
      "Unable to reach the paper analysis service.",
      true
    );
  }

  if (!response.ok) {
    let responseBody: unknown;
    try {
      responseBody = await response.json();
    } catch {
      throw new PaperAnalysisClientError(
        "PROVIDER_UPSTREAM",
        "Paper analysis is temporarily unavailable.",
        true
      );
    }
    const errorResponse = analysisErrorResponseSchema.safeParse(responseBody);
    if (errorResponse.success) {
      throw new PaperAnalysisClientError(
        errorResponse.data.error.code,
        publicAnalysisErrorMessage(errorResponse.data.error.code),
        errorResponse.data.error.retryable
      );
    }
    throw new PaperAnalysisClientError(
      "PROVIDER_UPSTREAM",
      "Paper analysis is temporarily unavailable.",
      true
    );
  }

  try {
    return await response.json();
  } catch {
    throw new PaperAnalysisClientError(
      "SCHEMA_VALIDATION",
      "The paper analysis service returned an invalid response.",
      false
    );
  }
}

function publicAnalysisErrorMessage(code: string): string {
  switch (code) {
    case "INVALID_INPUT":
      return "The analysis request is invalid.";
    case "PAPER_TOO_SHORT":
      return "Paste at least 200 characters of paper text.";
    case "PAPER_TOO_LARGE":
      return "The paper exceeds the maximum analysis input size.";
    case "STRUCTURE_FAILURE":
      return "The paper could not be structured for analysis.";
    case "MISSING_PROVIDER_CONFIGURATION":
      return "The server analysis provider is not configured.";
    case "PROVIDER_AUTHENTICATION":
      return "The configured analysis provider rejected authentication.";
    case "PROVIDER_RATE_LIMIT":
      return "The analysis provider rate limit was reached.";
    case "PROVIDER_TIMEOUT":
      return "The analysis provider timed out.";
    case "EMPTY_MODEL_RESPONSE":
      return "The analysis provider returned no final content.";
    case "MALFORMED_JSON":
      return "The analysis provider returned malformed JSON.";
    case "SCHEMA_VALIDATION":
      return "The analysis provider response failed schema validation.";
    case "GROUNDING_VALIDATION":
      return "The analysis provider response failed grounding validation.";
    case "ALL_STAGES_FAILED":
      return "All paper analysis stages failed.";
    default:
      return "The analysis provider request failed.";
  }
}

function invalidResponse(): Error {
  return new PaperAnalysisClientError(
    "SCHEMA_VALIDATION",
    "The paper analysis service returned an invalid response.",
    false
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

type StrictObjectContract = { readonly [field: string]: StrictFieldContract };
type StrictArrayContract = readonly [StrictFieldContract];
type StrictFieldContract = true | StrictObjectContract | StrictArrayContract;

const scalar = true;
const sourceAnchorContract = {
  paperId: scalar,
  sectionId: scalar,
  blockId: scalar,
  startOffset: scalar,
  endOffset: scalar,
  selectedText: scalar,
  originId: scalar
} as const;
const provenanceContract = {
  sourceAnchors: [sourceAnchorContract],
  basis: scalar,
  confidence: scalar
} as const;
const groundedTextContract = {
  id: scalar,
  text: scalar,
  provenance: provenanceContract
} as const;
const overviewContract = {
  objective: groundedTextContract,
  researchQuestion: groundedTextContract,
  coreContributions: [groundedTextContract],
  methodSummary: [groundedTextContract],
  mainFindings: [groundedTextContract],
  limitations: [groundedTextContract]
} as const;
const conceptContract = {
  id: scalar,
  canonicalName: scalar,
  aliases: [scalar],
  category: scalar,
  paperSpecificDescription: scalar,
  importance: scalar,
  provenance: provenanceContract
} as const;
const argumentNodeContract = {
  id: scalar,
  kind: scalar,
  statement: scalar,
  provenance: provenanceContract
} as const;
const argumentRelationContract = {
  id: scalar,
  sourceNodeId: scalar,
  targetNodeId: scalar,
  type: scalar,
  explanation: scalar,
  confidence: scalar
} as const;
const annotationContract = {
  id: scalar,
  type: scalar,
  label: scalar,
  source: sourceAnchorContract,
  target: { kind: scalar, itemId: scalar }
} as const;
const stageStatusContract = {
  stage: scalar,
  status: scalar,
  message: scalar,
  retryable: scalar
} as const;
const groundingIssueContract = {
  code: scalar,
  path: scalar,
  message: scalar,
  severity: scalar
} as const;
const documentContract = {
  id: scalar,
  title: scalar,
  abstract: scalar,
  sections: [
    {
      id: scalar,
      paperId: scalar,
      title: scalar,
      normalizedTitle: scalar,
      order: scalar,
      level: scalar,
      blockIds: [scalar]
    }
  ],
  blocks: [
    {
      id: scalar,
      paperId: scalar,
      sectionId: scalar,
      order: scalar,
      kind: scalar,
      text: scalar,
      pageNumber: scalar
    }
  ],
  parseWarnings: [{ code: scalar, message: scalar }],
  createdAt: scalar
} as const;
const analysisMetadataContract = {
  provider: scalar,
  model: scalar,
  generatedAt: scalar,
  pipelineVersion: scalar,
  promptVersions: { overview: scalar, concepts: scalar, arguments: scalar },
  durationMs: scalar,
  stageDurationsMs: { overview: scalar, concepts: scalar, arguments: scalar }
} as const;
const paperAnalysisContract = {
  id: scalar,
  paperId: scalar,
  document: documentContract,
  overview: overviewContract,
  concepts: [conceptContract],
  argumentNodes: [argumentNodeContract],
  argumentRelations: [argumentRelationContract],
  annotations: [annotationContract],
  metadata: analysisMetadataContract,
  stageStatuses: [stageStatusContract],
  validationWarnings: [groundingIssueContract]
} as const;
const stagePatchMetadataContract = {
  provider: scalar,
  model: scalar,
  generatedAt: scalar,
  durationMs: scalar,
  promptVersion: scalar
} as const;
const stagePatchBaseContract = {
  stage: scalar,
  paperId: scalar,
  status: stageStatusContract,
  warnings: [groundingIssueContract],
  annotations: [annotationContract],
  metadata: stagePatchMetadataContract
} as const;

function hasOnlyContractFields(value: unknown, contract: StrictFieldContract): boolean {
  if (contract === true) return true;
  if (isArrayContract(contract)) {
    return !Array.isArray(value) || value.every((item) => hasOnlyContractFields(item, contract[0]));
  }
  if (!isRecord(value)) return true;
  return Object.entries(value).every(([field, nestedValue]) => {
    if (!Object.prototype.hasOwnProperty.call(contract, field)) return false;
    const nestedContract = contract[field];
    return hasOnlyContractFields(nestedValue, nestedContract);
  });
}

function isArrayContract(contract: StrictFieldContract): contract is StrictArrayContract {
  return Array.isArray(contract);
}

function hasStrictFullAnalysisShape(response: unknown): boolean {
  return hasOnlyContractFields(response, { kind: scalar, analysis: paperAnalysisContract });
}

function hasStrictStagePatchShape(response: unknown, stage: RetryableAnalysisStage): boolean {
  const stageFields: StrictObjectContract =
    stage === "overview"
      ? { overview: overviewContract }
      : stage === "concepts"
        ? { concepts: [conceptContract] }
        : {
            argumentNodes: [argumentNodeContract],
            argumentRelations: [argumentRelationContract]
          };
  return hasOnlyContractFields(response, {
    kind: scalar,
    patch: { ...stagePatchBaseContract, ...stageFields }
  });
}

export function createHttpPaperAnalysisClient(fetcher: PaperAnalysisFetch): PaperAnalysisClient {
  return {
    async analyze(source) {
      const response = await postAnalysis(fetcher, { mode: "full", source });
      if (!hasStrictFullAnalysisShape(response)) throw invalidResponse();
      const parsed = fullAnalysisResponseSchema.safeParse(response);
      if (!parsed.success || parsed.data.analysis.paperId !== parsed.data.analysis.document.id) {
        throw invalidResponse();
      }
      return parsed.data.analysis;
    },
    async retryStage(source, stage) {
      const response = await postAnalysis(fetcher, { mode: "stage", source, stage });
      if (!hasStrictStagePatchShape(response, stage)) throw invalidResponse();
      const parsed = stageAnalysisResponseSchema.safeParse(response);
      if (
        !parsed.success ||
        parsed.data.patch.stage !== stage ||
        parsed.data.patch.status.stage !== stage
      ) {
        throw invalidResponse();
      }
      return parsed.data.patch;
    }
  };
}

export const httpPaperAnalysisClient = createHttpPaperAnalysisClient((input, init) =>
  globalThis.fetch(input, init)
);

export const defaultWorkspaceDependencies: WorkspaceDependencies = {
  analysisClient: httpPaperAnalysisClient,
  inquiryAnswerProvider: new MockInquiryAnswerProvider(),
  makeId
};
