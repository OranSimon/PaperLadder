import { NextResponse } from "next/server";
import { ingestPaperText } from "@/server/use-cases/ingestPaperText";
import { paperIngestionInputSchema } from "@/modules/paper-ingestion/schemas";

export async function POST(request: Request) {
  const body = (await request.json()) as { text?: unknown };
  const input = paperIngestionInputSchema.parse({ kind: "raw_text", text: body.text });
  const result = await ingestPaperText({ text: input.text });
  return NextResponse.json(result);
}
