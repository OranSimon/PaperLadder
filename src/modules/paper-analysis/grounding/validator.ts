import { validateSourceAnchor } from "@/modules/paper-structure/anchors";
import type { PaperStructure, SourceAnchor } from "@/modules/paper-structure/types";
import type {
  RawArgumentOutput,
  RawConceptOutput,
  RawOverviewOutput,
  RawSourceReference
} from "../schemas";
import { validateOverviewCompleteness } from "./overviewCompleteness";
import type { GroundingIssue, GroundingIssueCode, GroundingValidationResult } from "./types";

const sourceIssueField: Record<
  Exclude<
    GroundingIssueCode,
    "UNKNOWN_ARGUMENT_NODE" | "DUPLICATE_ID" | "EMPTY_REQUIRED_FIELD" | "MISSING_SOURCE"
  >,
  string
> = {
  UNKNOWN_PAPER: "paperId",
  UNKNOWN_SECTION: "sectionId",
  UNKNOWN_BLOCK: "blockId",
  BLOCK_SECTION_MISMATCH: "blockId",
  INVALID_OFFSET: "startOffset",
  TEXT_MISMATCH: "selectedText"
};

function toAnchor(paper: PaperStructure, source: RawSourceReference): SourceAnchor {
  return { paperId: paper.id, ...source };
}

function isBlockLevelSource(source: RawSourceReference): boolean {
  return (
    source.startOffset === undefined &&
    source.endOffset === undefined &&
    source.selectedText === undefined
  );
}

function isOptionalPreciseIssue(code: GroundingIssueCode): boolean {
  return code === "INVALID_OFFSET" || code === "TEXT_MISMATCH";
}

function validateSources(
  paper: PaperStructure,
  sources: RawSourceReference[],
  path: string,
  issues: GroundingIssue[]
): RawSourceReference[] {
  const validations = sources.map((source) => ({
    source,
    sourceIssues: validateSourceAnchor(paper, toAnchor(paper, source))
  }));
  const hasValidBlockLevelSource = validations.some(
    ({ source, sourceIssues }) => sourceIssues.length === 0 && isBlockLevelSource(source)
  );
  let validSourceCount = 0;

  const acceptedSources = validations.flatMap(({ source, sourceIssues }, sourceIndex) => {
    if (sourceIssues.length === 0) {
      validSourceCount += 1;
      return [source];
    }

    const mayRemoveInvalidPreciseSource =
      hasValidBlockLevelSource &&
      !isBlockLevelSource(source) &&
      sourceIssues.every((issue) => isOptionalPreciseIssue(issue.code));
    const severity = mayRemoveInvalidPreciseSource ? "warning" : "error";

    for (const sourceIssue of sourceIssues) {
      issues.push({
        code: sourceIssue.code,
        path: `${path}.${sourceIndex}.${sourceIssueField[sourceIssue.code]}`,
        message: sourceIssue.message,
        severity
      });
    }

    return mayRemoveInvalidPreciseSource ? [] : [source];
  });

  if (validSourceCount === 0) {
    issues.push({
      code: "MISSING_SOURCE",
      path,
      message: "At least one valid source anchor is required",
      severity: "error"
    });
  }

  return acceptedSources;
}

function validateItemSources<T extends { provenance: { sources: RawSourceReference[] } }>(
  paper: PaperStructure,
  item: T,
  path: string,
  issues: GroundingIssue[]
): T {
  return {
    ...item,
    provenance: {
      ...item.provenance,
      sources: validateSources(paper, item.provenance.sources, `${path}.provenance.sources`, issues)
    }
  };
}

function addDuplicateIssues(ids: string[], pathPrefix: string, issues: GroundingIssue[]): void {
  const seen = new Set<string>();
  for (const [index, id] of ids.entries()) {
    if (seen.has(id)) {
      issues.push({
        code: "DUPLICATE_ID",
        path: `${pathPrefix}.${index}.localId`,
        message: `Duplicate local ID: ${id}`,
        severity: "error"
      });
    } else {
      seen.add(id);
    }
  }
}

export function validateOverviewGrounding(
  paper: PaperStructure,
  raw: RawOverviewOutput
): GroundingValidationResult<RawOverviewOutput> {
  const issues: GroundingIssue[] = [];

  for (const field of ["objective", "researchQuestion"] as const) {
    if (raw[field].text.trim().length === 0) {
      issues.push({
        code: "EMPTY_REQUIRED_FIELD",
        path: `${field}.text`,
        message: `${field} must not be empty`,
        severity: "error"
      });
    }
  }

  issues.push(...validateOverviewCompleteness(paper, raw));

  return {
    value: {
      objective: validateItemSources(paper, raw.objective, "objective", issues),
      researchQuestion: validateItemSources(
        paper,
        raw.researchQuestion,
        "researchQuestion",
        issues
      ),
      coreContributions: raw.coreContributions.map((item, index) =>
        validateItemSources(paper, item, `coreContributions.${index}`, issues)
      ),
      methodSummary: raw.methodSummary.map((item, index) =>
        validateItemSources(paper, item, `methodSummary.${index}`, issues)
      ),
      mainFindings: raw.mainFindings.map((item, index) =>
        validateItemSources(paper, item, `mainFindings.${index}`, issues)
      ),
      limitations: raw.limitations.map((item, index) =>
        validateItemSources(paper, item, `limitations.${index}`, issues)
      )
    },
    issues
  };
}

export function validateConceptGrounding(
  paper: PaperStructure,
  raw: RawConceptOutput
): GroundingValidationResult<RawConceptOutput> {
  const issues: GroundingIssue[] = [];
  addDuplicateIssues(
    raw.concepts.map((concept) => concept.localId),
    "concepts",
    issues
  );

  return {
    value: {
      concepts: raw.concepts.map((concept, index) =>
        validateItemSources(paper, concept, `concepts.${index}`, issues)
      )
    },
    issues
  };
}

export function validateArgumentGrounding(
  paper: PaperStructure,
  raw: RawArgumentOutput
): GroundingValidationResult<RawArgumentOutput> {
  const issues: GroundingIssue[] = [];
  const nodeIds = raw.nodes.map((node) => node.localId);
  addDuplicateIssues(nodeIds, "nodes", issues);
  const knownNodeIds = new Set(nodeIds);

  for (const [index, relation] of raw.relations.entries()) {
    for (const field of ["sourceLocalId", "targetLocalId"] as const) {
      if (!knownNodeIds.has(relation[field])) {
        issues.push({
          code: "UNKNOWN_ARGUMENT_NODE",
          path: `relations.${index}.${field}`,
          message: `Unknown argument node: ${relation[field]}`,
          severity: "error"
        });
      }
    }
  }

  return {
    value: {
      nodes: raw.nodes.map((node, index) =>
        validateItemSources(paper, node, `nodes.${index}`, issues)
      ),
      relations: raw.relations.map((relation) => ({ ...relation }))
    },
    issues
  };
}

export function hasGroundingErrors(issues: GroundingIssue[]): boolean {
  return issues.some((issue) => issue.severity === "error");
}
