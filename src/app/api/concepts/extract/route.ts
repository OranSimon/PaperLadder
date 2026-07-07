import { NextResponse } from "next/server";
import { paperStructureSchema } from "@/modules/paper-structure/schemas";
import { extractConceptsForPaper } from "@/server/use-cases/extractConceptsForPaper";

const demoUserId = "demo-user";

export async function POST(request: Request) {
  const body = (await request.json()) as { paper?: unknown };
  const paper = paperStructureSchema.parse(body.paper);
  const result = await extractConceptsForPaper({ userId: demoUserId, paper });
  return NextResponse.json(result);
}
