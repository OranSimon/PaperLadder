import { MockConceptExtractor } from "@/modules/concept-extraction/mockConceptExtractor";
import { InMemoryConceptGraphRepository } from "@/modules/concept-graph/inMemoryConceptGraphRepository";
import { MockRawTextIngestionService } from "@/modules/paper-ingestion/mockRawTextIngestionService";
import { InMemoryProcessingJobRepository } from "@/modules/processing-jobs/inMemoryProcessingJobRepository";
import { MockReviewGenerator } from "@/modules/review-system/mockReviewGenerator";
import { MockTutorAgent } from "@/modules/tutor-agent/mockTutorAgent";
import { InMemoryUserKnowledgeRepository } from "@/modules/user-knowledge/inMemoryUserKnowledgeRepository";

function createRepositories() {
  return {
    ingestionService: new MockRawTextIngestionService(),
    conceptExtractor: new MockConceptExtractor(),
    conceptGraph: new InMemoryConceptGraphRepository(),
    userKnowledge: new InMemoryUserKnowledgeRepository(),
    tutorAgent: new MockTutorAgent(),
    reviewGenerator: new MockReviewGenerator(),
    processingJobs: new InMemoryProcessingJobRepository()
  };
}

function uniqueIds(ids: string[]): string[] {
  return [...new Set(ids)];
}

export const repositories = createRepositories();

type ActiveExtractionState = {
  activeTopLevelConceptIds: string[];
  childConceptIdsByParentId: Map<string, string[]>;
};

const activeExtractionStateByUserId = new Map<string, ActiveExtractionState>();

function getOrCreateActiveExtractionState(userId: string): ActiveExtractionState {
  const existingState = activeExtractionStateByUserId.get(userId);

  if (existingState) {
    return existingState;
  }

  const state: ActiveExtractionState = {
    activeTopLevelConceptIds: [],
    childConceptIdsByParentId: new Map<string, string[]>()
  };
  activeExtractionStateByUserId.set(userId, state);
  return state;
}

export function setActivePaperConceptIds(userId: string, conceptIds: string[]): void {
  const activeExtractionState = getOrCreateActiveExtractionState(userId);
  activeExtractionState.activeTopLevelConceptIds = uniqueIds(conceptIds);
  activeExtractionState.childConceptIdsByParentId.clear();
}

export function trackActiveChildConceptIds(
  userId: string,
  parentConceptId: string,
  childConceptIds: string[]
): void {
  const activeExtractionState = getOrCreateActiveExtractionState(userId);

  if (!activeExtractionState.activeTopLevelConceptIds.includes(parentConceptId)) {
    return;
  }

  activeExtractionState.childConceptIdsByParentId.set(parentConceptId, uniqueIds(childConceptIds));
}

export function listActiveReviewConceptIds(userId: string): string[] {
  const activeExtractionState = activeExtractionStateByUserId.get(userId);

  if (!activeExtractionState) {
    return [];
  }

  return uniqueIds([
    ...activeExtractionState.activeTopLevelConceptIds,
    ...[...activeExtractionState.childConceptIdsByParentId.values()].flat()
  ]);
}

export function resetRepositories(): void {
  Object.assign(repositories, createRepositories());
  activeExtractionStateByUserId.clear();
}
