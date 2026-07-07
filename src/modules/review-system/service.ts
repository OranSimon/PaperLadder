import type { ReviewCard, ReviewGenerationInput } from "./types";

export interface ReviewGenerator {
  generate(input: ReviewGenerationInput): Promise<ReviewCard[]>;
}
