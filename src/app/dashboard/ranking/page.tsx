"use client";

import { useEffect, useState } from "react";

interface CrawlerRanking {
  id: string;
  name: string;
  version: string;
  strategy: string | null;
  adoptionRate: number;
  avgReward: number;
  avgDelay: number;
  speedScore: number;
  totalScore: number;
}

export default function RankingDashboard() {
  const [rankings, setRankings] = useState<CrawlerRanking[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [loading, setLoading] = useState(false);
  const [optimizing, setOptimizing] = useState(false);

  const fetchRankings = async () => {
    if (!apiKey) return;
    setLoading(true);
    try {
      const res = await fetch("/api/crawlers/ranking", {
        headers: { "x-api-key": apiKey },
      });
      if (!res.ok) {
        setError(`Error: \${res.status}`);
        return;
      }
      const json = await res.json();
      setRankings(json.ranking || []);
      setError(null);
    } catch (e) {
      setError("Failed to fetch ranking data");
    } finally {
      setLoading(false);
    }
  };

  const handleOptimize = async () => {
    if (!apiKey) return;
    setOptimizing(true);
    try {
      const res = await fetch("/api/crawlers/ranking", {
        method: "POST",
        headers: { 
          "x-api-key": apiKey,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ action: "optimize" })
      });
      if (!res.ok) {
        setError(`Optimization Error: \${res.status}`);
        return;
      }
      await fetchRankings();
    } catch (e) {
      setError("Failed to optimize");
    } finally {
      setOptimizing(false);
    }
  };

  useEffect(() => {
    if (apiKey) {
      fetchRankings();
      const interval = setInterval(fetchRankings, 30000);
      return () => clearInterval(interval);
    }
  }, [apiKey]);

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 p-8">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-3xl font-bold mb-2">🏆 Crawler Ranking System</h1>
          <p className="text-gray-400">크롤러 간 성과 비교 및 전략 최적화 대시보드</p>
        </div>
        <a href="/dashboard" className="text-blue-400 hover:text-blue-300">
          ← 메인 대시보드로 돌아가기
        </a>
      </div>

      {!apiKey ? (
        <div className="max-w-md mb-8">
          <label className="block text-sm text-gray-400 mb-2">Admin API Key</label>
          <div className="flex gap-2">
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="Admin API Key 입력"
              className="flex-1 bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm"
            />
            <button
              onClick={fetchRankings}
              disabled={loading}
              className="bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded text-sm font-medium"
            >
              {loading ? "로딩..." : "연결"}
            </button>
          </div>
          {error && <p className="text-red-400 mt-2 text-sm">{error}</p>}
        </div>
      ) : (
        <>
          <div className="mb-6 flex justify-between items-center">
            <h2 className="text-xl font-semibold">실시간 랭킹</h2>
            <button
              onClick={handleOptimize}
              disabled={optimizing || rankings.length < 2}
              className="bg-purple-600 hover:bg-purple-700 disabled:opacity-50 px-4 py-2 rounded text-sm font-medium transition-colors"
            >
              {optimizing ? "최적화 중..." : "🚀 하위 크롤러 전략 재학습/변이"}
            </button>
          </div>
          
          {error && <p className="text-red-400 mb-4 text-sm">{error}</p>}

          <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-gray-400 border-b border-gray-800 bg-gray-900/50">
                  <th className="text-left py-4 px-6 font-medium">순위</th>
                  <th className="text-left py-4 px-6 font-medium">크롤러 (버전)</th>
                  <th className="text-right py-4 px-6 font-medium">채택률</th>
                  <th className="text-right py-4 px-6 font-medium">평균 속도(초)</th>
                  <th className="text-right py-4 px-6 font-medium">평균 성과</th>
                  <th className="text-right py-4 px-6 font-medium text-purple-400">종합 점수</th>
                </tr>
              </thead>
              <tbody>
                {rankings.map((c, idx) => (
                  <tr key={c.id} className="border-b border-gray-800/50 hover:bg-gray-800/20 transition-colors">
                    <td className="py-4 px-6">
                      <span className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold
                        \${idx === 0 ? 'bg-yellow-500/20 text-yellow-500' : 
                          idx === 1 ? 'bg-gray-300/20 text-gray-300' :
                          idx === 2 ? 'bg-orange-500/20 text-orange-500' :
                          'bg-gray-800 text-gray-500'}`}>
                        {idx + 1}
                      </span>
                    </td>
                    <td className="py-4 px-6">
                      <div className="font-medium text-gray-200">{c.name}</div>
                      <div className="text-xs text-gray-500 mt-1">{c.version}</div>
                    </td>
                    <td className="text-right py-4 px-6 text-gray-300">
                      {c.adoptionRate > 1 ? c.adoptionRate.toFixed(1) : (c.adoptionRate * 100).toFixed(1)}%
                    </td>
                    <td className="text-right py-4 px-6 text-gray-300">
                      {c.avgDelay.toFixed(1)}s
                    </td>
                    <td className="text-right py-4 px-6 text-green-400 font-mono">
                      +{c.avgReward.toFixed(2)}
                    </td>
                    <td className="text-right py-4 px-6">
                      <span className="font-bold text-lg text-purple-400">
                        {c.totalScore.toFixed(1)}
                      </span>
                    </td>
                  </tr>
                ))}
                {rankings.length === 0 && !loading && (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-gray-500">
                      활성화된 크롤러가 없습니다.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
