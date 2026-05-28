import { db } from "@/db";
import { submissions, rewards, crawlerStats } from "@/db/schema";
import { eq, and, count, sum } from "drizzle-orm";

/**
 * 특정 크롤러, 버전, 소스 사이트의 통계를 집계하여 crawler_stats 테이블에 업데이트합니다.
 */
export async function updateCrawlerStats(
  crawlerId: string,
  crawlerVersion: string,
  sourceSite: string
): Promise<void> {
  try {
    // 1. 해당 조건의 총 제출 수 집계
    const [subCountResult] = await db
      .select({ count: count() })
      .from(submissions)
      .where(
        and(
          eq(submissions.crawlerId, crawlerId),
          eq(submissions.crawlerVersion, crawlerVersion),
          eq(submissions.sourceSite, sourceSite)
        )
      );
    const totalSubmissions = subCountResult?.count ?? 0;

    // 2. 해당 조건의 총 채택 수 집계
    const [adoptCountResult] = await db
      .select({ count: count() })
      .from(submissions)
      .where(
        and(
          eq(submissions.crawlerId, crawlerId),
          eq(submissions.crawlerVersion, crawlerVersion),
          eq(submissions.sourceSite, sourceSite),
          eq(submissions.status, "adopted")
        )
      );
    const totalAdoptions = adoptCountResult?.count ?? 0;

    // 채택률 계산
    const adoptionRate = totalSubmissions > 0 ? totalAdoptions / totalSubmissions : 0;

    // 3. 해당 조건의 총 보상 금액 집계
    const [rewardSumResult] = await db
      .select({ sum: sum(rewards.amount) })
      .from(rewards)
      .innerJoin(submissions, eq(rewards.submissionId, submissions.id))
      .where(
        and(
          eq(rewards.crawlerId, crawlerId),
          eq(rewards.crawlerVersion, crawlerVersion),
          eq(submissions.sourceSite, sourceSite)
        )
      );
    const totalRewardsAmount = Number(rewardSumResult?.sum ?? 0);
    const avgReward = totalSubmissions > 0 ? totalRewardsAmount / totalSubmissions : 0;

    // 4. 기존 통계 레코드 삭제 후 새 레코드 삽입 (중복 방지 및 Upsert 효과)
    await db
      .delete(crawlerStats)
      .where(
        and(
          eq(crawlerStats.crawlerId, crawlerId),
          eq(crawlerStats.crawlerVersion, crawlerVersion),
          eq(crawlerStats.sourceSite, sourceSite)
        )
      );

    await db.insert(crawlerStats).values({
      crawlerId,
      crawlerVersion,
      sourceSite,
      adoptionRate,
      avgReward,
      totalSubmissions,
      totalAdoptions,
      lastUpdated: new Date(),
    });

    console.log(
      `[Stats] Updated stats for Crawler ${crawlerId} (${crawlerVersion}) - Source: ${sourceSite}. Submissions: ${totalSubmissions}, Adoptions: ${totalAdoptions}, Rate: ${(adoptionRate * 100).toFixed(1)}%, Avg Reward: ${avgReward.toFixed(1)}`
    );
  } catch (error) {
    console.error(`[Stats] Failed to update crawler stats:`, error);
  }
}
