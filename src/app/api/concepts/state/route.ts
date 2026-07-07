import { NextResponse } from "next/server";
import { z } from "zod";
import { userConceptFamiliaritySchema } from "@/modules/user-knowledge/schemas";
import { updateUserConceptFamiliarity } from "@/server/use-cases/updateUserConceptFamiliarity";

const demoUserId = "demo-user";
const conceptStateRequestSchema = z.object({
  conceptId: z.string().min(1),
  state: userConceptFamiliaritySchema
});

export async function POST(request: Request) {
  const body = conceptStateRequestSchema.parse(await request.json());
  const result = await updateUserConceptFamiliarity({
    userId: demoUserId,
    conceptId: body.conceptId,
    state: body.state
  });
  return NextResponse.json(result);
}
