import { NextResponse } from "next/server";
import { conceptSchema } from "@/modules/concept-extraction/schemas";
import { explainUnfamiliarConcept } from "@/server/use-cases/explainUnfamiliarConcept";

const demoUserId = "demo-user";

export async function POST(request: Request) {
  const body = (await request.json()) as { concept?: unknown };
  const concept = conceptSchema.parse(body.concept);
  const result = await explainUnfamiliarConcept({ userId: demoUserId, concept });
  return NextResponse.json(result);
}
