export const demoUserId = "user_demo";

export function samplePaperText(): string {
  return [
    "Abstract",
    "We study transformer attention for retrieval augmented generation.",
    "Method",
    "The model uses embeddings, cosine similarity, and a cross entropy objective."
  ].join("\n\n");
}
