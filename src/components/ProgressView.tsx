import { useMemo, useState } from "react";
import { CheckCircle2, Clock, RotateCcw, Sparkles, Volume2 } from "lucide-react";
import { CHUNK_CATEGORIES } from "../data/chunks";
import {
  AudioSettings,
  ChunkCategory,
  ChunkItem,
  StudyProgress,
} from "../types/chunk";
import { speakAmericanText } from "../utils/audioPlayer";

interface ProgressViewProps {
  allChunks: ChunkItem[];
  progress: StudyProgress;
  audioSettings: AudioSettings;
  onStartCategory: (category: ChunkCategory) => void;
  onStartReviewQueue: () => void;
  onStartFromChunk: (id: number) => void;
  onResetProgress: () => void;
}

export function ProgressView({
  allChunks,
  progress,
  audioSettings,
  onStartCategory,
  onStartReviewQueue,
  onStartFromChunk,
  onResetProgress,
}: ProgressViewProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  const summary = useMemo(() => {
    let mastered = 0;
    let learning = 0;
    let review = 0;
    let untouched = 0;

    const byCategory = new Map<
      ChunkCategory,
      { total: number; mastered: number; learning: number; review: number }
    >();

    for (const cat of CHUNK_CATEGORIES) {
      byCategory.set(cat, { total: 0, mastered: 0, learning: 0, review: 0 });
    }

    const reviewItems: ChunkItem[] = [];

    for (const chunk of allChunks) {
      const m = progress.mastery[chunk.id] ?? "new";
      const catEntry = byCategory.get(chunk.category);
      if (catEntry) {
        catEntry.total += 1;
        if (m === "mastered") catEntry.mastered += 1;
        else if (m === "learning") catEntry.learning += 1;
        else if (m === "review") catEntry.review += 1;
      }

      if (m === "mastered") mastered += 1;
      else if (m === "learning") learning += 1;
      else if (m === "review") {
        review += 1;
        reviewItems.push(chunk);
      } else {
        untouched += 1;
      }
    }

    return {
      mastered,
      learning,
      review,
      untouched,
      total: allChunks.length,
      byCategory,
      reviewItems,
    };
  }, [allChunks, progress.mastery]);

  const masteryRate = Math.round((summary.mastered / summary.total) * 100);

  return (
    <div className="space-y-8">
      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>習得済み</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-3xl font-bold font-mono tabular-nums text-slate-900">
            {summary.mastered}
            <span className="text-sm font-normal text-slate-500 ml-1">
              / {summary.total}
            </span>
          </div>
          <div className="text-xs text-emerald-700 font-medium">
            達成率 {masteryRate}%
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>要復習 (苦手)</span>
            <RotateCcw className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-3xl font-bold font-mono tabular-nums text-slate-900">
            {summary.review}
          </div>
          <div className="text-xs text-amber-700 font-medium">
            優先して復習するカード
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>学習中</span>
            <Clock className="w-4 h-4 text-[#0284C7]" />
          </div>
          <div className="text-3xl font-bold font-mono tabular-nums text-slate-900">
            {summary.learning}
          </div>
          <div className="text-xs text-sky-700 font-medium">
            あと少しで定着
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>累計レビュー回数</span>
            <Sparkles className="w-4 h-4 text-slate-500" />
          </div>
          <div className="text-3xl font-bold font-mono tabular-nums text-slate-900">
            {progress.studiedCount}
          </div>
          <div className="text-xs text-slate-500 font-medium">
            未学習残り {summary.untouched} 件
          </div>
        </div>
      </div>

      {/* Category Breakdown & Weak Items */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              カテゴリ別の習得状況
            </h2>
            <span className="text-xs text-slate-500">
              全6カテゴリ · 250チャンク
            </span>
          </div>

          <div className="space-y-4">
            {CHUNK_CATEGORIES.map((cat) => {
              const data = summary.byCategory.get(cat)!;
              const pct = data.total > 0 ? Math.round((data.mastered / data.total) * 100) : 0;

              return (
                <div key={cat} className="space-y-2 pb-4 border-b border-slate-100 last:border-b-0 last:pb-0">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <span className="text-sm font-semibold text-slate-900">
                        {cat}
                      </span>
                      <span className="ml-2 text-xs font-mono tabular-nums text-slate-500">
                        {data.mastered}/{data.total} 習得 ({pct}%)
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onStartCategory(cat)}
                      className="text-xs font-semibold text-[#0284C7] hover:text-[#0369A1] hover:underline whitespace-nowrap cursor-pointer"
                    >
                      このカテゴリを学習
                    </button>
                  </div>

                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden flex">
                    <div
                      className="h-full bg-emerald-600 transition-all"
                      style={{
                        width: `${(data.mastered / data.total) * 100}%`,
                      }}
                    />
                    <div
                      className="h-full bg-[#0284C7] transition-all"
                      style={{
                        width: `${(data.learning / data.total) * 100}%`,
                      }}
                    />
                    <div
                      className="h-full bg-amber-500 transition-all"
                      style={{
                        width: `${(data.review / data.total) * 100}%`,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Review Queue & Reset */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                要復習チャンク ({summary.reviewItems.length})
              </h2>
              {summary.reviewItems.length > 0 && (
                <button
                  type="button"
                  onClick={onStartReviewQueue}
                  className="px-3 py-1.5 text-xs font-semibold bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors whitespace-nowrap cursor-pointer"
                >
                  まとめて復習
                </button>
              )}
            </div>

            {summary.reviewItems.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">
                現在「要復習」にマークされたチャンクはありません。フラッシュカードで「まだ曖昧 (1)」を押すとここに溜まります。
              </p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                {summary.reviewItems.map((item) => (
                  <div
                    key={item.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2">
                        <span className="text-sm font-bold text-slate-900 truncate">
                          {item.english}
                        </span>
                        <span className="text-xs text-[#0369A1] shrink-0">
                          {item.katakana}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 truncate">
                        {item.meaning}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void speakAmericanText(item.english, {
                            voice: audioSettings.voice,
                            speed: audioSettings.speed,
                            mode: "chunk",
                            preferBrowserSpeech: audioSettings.preferBrowserSpeech,
                          })
                        }
                        aria-label={`${item.english} を発音`}
                        className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onStartFromChunk(item.id)}
                        className="px-2.5 py-1.5 text-xs font-medium text-[#0284C7] hover:bg-[#0284C7]/10 rounded-lg cursor-pointer"
                      >
                        開く
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                学習履歴のリセット
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                習得状況とお気に入りを初期状態に戻します。
              </p>
            </div>

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="px-3.5 py-2 text-xs font-semibold border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                リセット
              </button>
            ) : (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onResetProgress();
                    setConfirmReset(false);
                  }}
                  className="px-3 py-1.5 text-xs font-semibold bg-red-600 text-white rounded-lg hover:bg-red-700 whitespace-nowrap cursor-pointer"
                >
                  確定
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                >
                  取消
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
