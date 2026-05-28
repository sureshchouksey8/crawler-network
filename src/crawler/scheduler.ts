import { redis } from "@/lib/redis";
import { getActiveSources, type CrawlSource } from "./sources";
import { extractDomain } from "./engine";

const LAST_CRAWL_PREFIX = "crawler:last_crawl:";
const CRAWL_LOCK_PREFIX = "crawler:lock:";

/**
 * 지금 크롤링해야 할 소스 목록 반환
 * 마지막 크롤링 시각 + 간격을 기준으로 판단하며, 피드백 통계에 따라 주기를 동적으로 조절합니다.
 */
export async function getDueSources(stats: any[] = []): Promise<CrawlSource[]> {
  const sources = getActiveSources();
  const dueSources: CrawlSource[] = [];
  const now = Date.now();

  for (const source of sources) {
    const domain = extractDomain(source.url);
    const stat = stats.find((s) => s.sourceSite === domain);

    let intervalMinutes = source.intervalMinutes;

    if (stat) {
      const { totalSubmissions, totalAdoptions, adoptionRate } = stat;

      if (totalSubmissions > 0) {
        if (totalAdoptions === 0) {
          // 보상이 없는 패턴 점진적 중단 (제출 횟수가 증가할수록 주기 급격히 증가)
          intervalMinutes = source.intervalMinutes * (1 + totalSubmissions);
          console.log(`[Scheduler] ${source.name} - 보상 없음. 주기 조정: ${source.intervalMinutes}분 -> ${intervalMinutes}분 (제출 건수: ${totalSubmissions})`);
          if (intervalMinutes >= 1440) {
            console.log(`[Scheduler] ${source.name} - 보상 없음으로 인한 크롤링 중단 (주기 ${intervalMinutes}분 >= 1440분)`);
            continue; // 24시간 이상인 경우 크롤링 대상에서 제외하여 실질적 중단
          }
        } else {
          // 채택률에 따른 주기 조절 (기준 채택률: 20%)
          const targetRate = 0.2;
          const diff = adoptionRate - targetRate;

          if (diff > 0) {
            // 높은 채택률 -> 빈도 증가 (주기 감소, 최대 50% 단축)
            const factor = Math.max(0.5, 1 - diff);
            intervalMinutes = Math.round(source.intervalMinutes * factor);
            console.log(`[Scheduler] ${source.name} - 높은 채택률 (${(adoptionRate * 100).toFixed(1)}%). 주기 단축: ${source.intervalMinutes}분 -> ${intervalMinutes}분`);
          } else {
            // 낮은 채택률 -> 빈도 감소 (주기 증가, 최대 2배 이상 지연)
            const factor = 1 + Math.abs(diff) * 2;
            intervalMinutes = Math.round(source.intervalMinutes * factor);
            console.log(`[Scheduler] ${source.name} - 낮은 채택률 (${(adoptionRate * 100).toFixed(1)}%). 주기 연장: ${source.intervalMinutes}분 -> ${intervalMinutes}분`);
          }

          // 최소 10분, 최대 1440분(24시간) 범위 제한
          intervalMinutes = Math.max(10, Math.min(1440, intervalMinutes));
        }
      }
    }

    const lastCrawl = await redis.get(`${LAST_CRAWL_PREFIX}${source.name}`);
    const lastCrawlTime = lastCrawl ? Number(lastCrawl) : 0;
    const intervalMs = intervalMinutes * 60 * 1000;

    if (now - lastCrawlTime >= intervalMs) {
      dueSources.push({
        ...source,
        intervalMinutes,
      });
    }
  }

  return dueSources;
}

/**
 * 소스의 마지막 크롤링 시각 업데이트
 */
export async function markCrawled(sourceName: string): Promise<void> {
  await redis.set(`${LAST_CRAWL_PREFIX}${sourceName}`, Date.now().toString());
}

/**
 * 도메인별 Rate Limiter
 * 같은 도메인에 대해 최소 간격을 보장
 */
export async function acquireDomainLock(
  domain: string,
  lockDurationMs: number = 3000
): Promise<boolean> {
  const lockKey = `${CRAWL_LOCK_PREFIX}${domain}`;
  // NX: 키가 없을 때만 설정, PX: 밀리초 만료
  const result = await redis.set(lockKey, "1", { nx: true, px: lockDurationMs });
  return result === "OK";
}

/**
 * 모든 서비스가 비활성인지 확인
 */
export async function shouldStopCrawling(apiBaseUrl: string, adminKey: string): Promise<boolean> {
  try {
    const response = await fetch(`${apiBaseUrl}/api/services`, {
      headers: { "x-api-key": adminKey },
    });
    const data = await response.json();
    
    if (!data.services || data.services.length === 0) return false;
    return data.services.every((s: { active: number }) => s.active === 0);
  } catch {
    return false;
  }
}

/**
 * 크롤러 스케줄러 상태 조회
 */
export async function getSchedulerStatus(): Promise<{
  sources: { name: string; lastCrawl: number | null; nextDue: number }[];
}> {
  const sources = getActiveSources();
  const status = [];

  for (const source of sources) {
    const lastCrawl = await redis.get(`${LAST_CRAWL_PREFIX}${source.name}`);
    const lastCrawlTime = lastCrawl ? Number(lastCrawl) : null;
    const intervalMs = source.intervalMinutes * 60 * 1000;
    const nextDue = lastCrawlTime ? lastCrawlTime + intervalMs : 0;

    status.push({
      name: source.name,
      lastCrawl: lastCrawlTime,
      nextDue,
    });
  }

  return { sources: status };
}
