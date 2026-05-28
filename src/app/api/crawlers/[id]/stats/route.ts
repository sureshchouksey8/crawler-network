import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { crawlerStats } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { authenticate } from "@/lib/auth";

// GET /api/crawlers/[id]/stats — 크롤러 통계 조회
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await authenticate(request);
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;

  // 크롤러는 자기 통계만 조회 가능
  if (auth.type === "crawler" && auth.id !== id) {
    return NextResponse.json(
      { error: "Can only view own stats" },
      { status: 403 }
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const version = searchParams.get("version");

    const conditions = [eq(crawlerStats.crawlerId, id)];
    if (version) {
      conditions.push(eq(crawlerStats.crawlerVersion, version));
    }

    const stats = await db
      .select()
      .from(crawlerStats)
      .where(and(...conditions));

    return NextResponse.json({ stats });
  } catch (error) {
    console.error("Stats fetch error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
