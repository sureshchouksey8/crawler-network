import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { crawlers, crawlerStats, submissions } from "@/db/schema";
import { eq, desc, sql, isNotNull, and } from "drizzle-orm";
import { authenticate } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const auth = await authenticate(request);
  if (auth instanceof NextResponse) return auth;
  if (auth.type !== "admin") {
    return NextResponse.json({ error: "Admin only" }, { status: 403 });
  }

  try {
    const activeCrawlers = await db
      .select()
      .from(crawlers)
      .where(eq(crawlers.status, "active"));

    // Get speed (avg delay in seconds) for each crawler
    const speedStats = await db
      .select({
        crawlerId: submissions.crawlerId,
        avgDelay: sql<number>`AVG(EXTRACT(EPOCH FROM (${submissions.discoveredAt} - ${submissions.publishedAt})))`,
      })
      .from(submissions)
      .where(isNotNull(submissions.publishedAt))
      .groupBy(submissions.crawlerId);

    const speedMap = new Map(speedStats.map(s => [s.crawlerId, Number(s.avgDelay) || 0]));

    // Get stats
    const statsList = await db.select().from(crawlerStats);
    const statsMap = new Map<string, { adoptionRate: number, avgReward: number }>();
    
    for (const stat of statsList) {
      if (!statsMap.has(stat.crawlerId)) {
        statsMap.set(stat.crawlerId, { adoptionRate: 0, avgReward: 0 });
      }
      const existing = statsMap.get(stat.crawlerId)!;
      // Simple average if multiple versions exist, though realistically we might want the latest
      existing.adoptionRate = Math.max(existing.adoptionRate, stat.adoptionRate || 0);
      existing.avgReward = Math.max(existing.avgReward, stat.avgReward || 0);
    }

    const rankedCrawlers = activeCrawlers.map(crawler => {
      const stats = statsMap.get(crawler.id) || { adoptionRate: 0, avgReward: 0 };
      const avgDelay = speedMap.get(crawler.id) || 3600; // default 1 hour if unknown
      
      // Calculate speed score: lower delay -> higher score. 
      // max 100 points for 0 delay, decreasing as delay increases
      const speedScore = Math.max(0, 100 - (avgDelay / 60)); 
      
      const adoptionScore = stats.adoptionRate * 100; // if adoptionRate is 0.0 ~ 1.0, wait, it might be 0 ~ 100
      const adoptionRateNormalized = stats.adoptionRate > 1 ? stats.adoptionRate : stats.adoptionRate * 100;
      
      const performanceScore = stats.avgReward * 10; 

      // weights: Adoption 40%, Speed 30%, Performance 30%
      const totalScore = (adoptionRateNormalized * 0.4) + (speedScore * 0.3) + (performanceScore * 0.3);

      return {
        id: crawler.id,
        name: crawler.name,
        version: crawler.currentVersion,
        strategy: crawler.strategy,
        adoptionRate: stats.adoptionRate,
        avgReward: stats.avgReward,
        avgDelay,
        speedScore,
        totalScore,
      };
    });

    // Sort descending by totalScore
    rankedCrawlers.sort((a, b) => b.totalScore - a.totalScore);

    return NextResponse.json({ ranking: rankedCrawlers });
  } catch (error) {
    console.error("Ranking fetch error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await authenticate(request);
  if (auth instanceof NextResponse) return auth;
  if (auth.type !== "admin") {
    return NextResponse.json({ error: "Admin only" }, { status: 403 });
  }

  try {
    const { action } = await request.json(); // e.g. "optimize"

    if (action !== "optimize") {
      return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }

    // Recalculate ranking
    const activeCrawlers = await db
      .select()
      .from(crawlers)
      .where(eq(crawlers.status, "active"));

    if (activeCrawlers.length < 2) {
      return NextResponse.json({ message: "Not enough crawlers to optimize" });
    }

    const statsList = await db.select().from(crawlerStats);
    const statsMap = new Map<string, { adoptionRate: number, avgReward: number }>();
    for (const stat of statsList) {
      if (!statsMap.has(stat.crawlerId)) {
        statsMap.set(stat.crawlerId, { adoptionRate: 0, avgReward: 0 });
      }
      const existing = statsMap.get(stat.crawlerId)!;
      existing.adoptionRate = Math.max(existing.adoptionRate, stat.adoptionRate || 0);
      existing.avgReward = Math.max(existing.avgReward, stat.avgReward || 0);
    }

    const rankedCrawlers = activeCrawlers.map(crawler => {
      const stats = statsMap.get(crawler.id) || { adoptionRate: 0, avgReward: 0 };
      const adoptionRateNormalized = stats.adoptionRate > 1 ? stats.adoptionRate : stats.adoptionRate * 100;
      const totalScore = (adoptionRateNormalized * 0.4) + (stats.avgReward * 10 * 0.6);
      return { ...crawler, totalScore };
    });

    rankedCrawlers.sort((a, b) => b.totalScore - a.totalScore);

    const topCrawler = rankedCrawlers[0];
    const bottomCrawler = rankedCrawlers[rankedCrawlers.length - 1];

    if (!topCrawler.strategy) {
      return NextResponse.json({ message: "Top crawler has no strategy to clone" });
    }

    let parsedStrategy;
    try {
      parsedStrategy = JSON.parse(topCrawler.strategy);
    } catch {
      parsedStrategy = { base: topCrawler.strategy };
    }

    // Mutate strategy
    const mutatedStrategy = {
      ...parsedStrategy,
      mutatedAt: new Date().toISOString(),
      clonedFrom: topCrawler.name,
      mutationFactor: Math.random().toFixed(2),
    };

    // Update bottom crawler
    await db
      .update(crawlers)
      .set({
        strategy: JSON.stringify(mutatedStrategy),
        currentVersion: `\${bottomCrawler.currentVersion}-mutated`
      })
      .where(eq(crawlers.id, bottomCrawler.id));

    return NextResponse.json({
      message: "Optimization complete",
      optimized: bottomCrawler.name,
      clonedFrom: topCrawler.name,
      newStrategy: mutatedStrategy
    });
  } catch (error) {
    console.error("Ranking optimization error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
