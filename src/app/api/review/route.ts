import { NextResponse } from "next/server";
import { generateReviewCards } from "@/server/use-cases/generateReviewCards";

const demoUserId = "demo-user";

export async function POST() {
  const result = await generateReviewCards({ userId: demoUserId });
  return NextResponse.json(result);
}
