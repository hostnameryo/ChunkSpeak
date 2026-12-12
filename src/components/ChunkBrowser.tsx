import { useMemo, useState } from "react";
import { Bookmark, Play, Search, Volume2 } from "lucide-react";
import { CHUNK_CATEGORIES } from "../data/chunks";
import {
  AudioSettings,
  ChunkCategory,
  ChunkItem,
  MasteryLevel,
  StudyProgress,
} from "../types/chunk";
import { speakAmericanText } from "../utils/audioPlayer";
import { HighlightChunk } from "./HighlightChunk";

interface ChunkBrowserProps {
  allChunks: ChunkItem[];
  progress: StudyProgress;
  audioSettings: AudioSettings;
  onStartFromChunk: (id: number) => void;
  onToggleFavorite: (id: number) => void;
  onSetMastery: (id: number, level: MasteryLevel) => void;
}

const MASTERY_TEXT: Record<MasteryLevel, { label: string; cls: string }> = {
  new: { label: "未学習", cls: "text-slate-500" },
  review: { label: "要復習", cls: "text-amber-700" },
  learning: { label: "学習中", cls: "text-sky-700" },
  mastered: { label: "習得済み", cls: "text-emerald-700" },
};

export function ChunkBrowser({
  allChunks,
  progress,
  audioSettings,
  onStartFromChunk,
  onToggleFavorite,
  onSetMastery,
}: ChunkBrowserProps) {
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<ChunkCategory | "all">("all");
  const [pageFilter, setPageFilter] = useState<number | "all">("all");
  const [statusFilter, setStatusFilter] = useState<MasteryLevel | "all" | "favorites">("all");
  const [playingKey, setPlayingKey] = useState<string | null>(null);

  const filteredChunks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allChunks.filter((item) => {
      if (categoryFilter !== "all" && item.category !== categoryFilter) {
        return false;
      }
      if (pageFilter !== "all" && item.page !== pageFilter) {
        return false;
      }
      const level = progress.mastery[item.id] ?? "new";
      if (statusFilter === "favorites") {
        if (!progress.favorites.includes(item.id)) return false;
      } else if (statusFilter !== "all" && level !== statusFilter) {
        return false;
      }

      if (!q) return true;
      return (
        item.english.toLowerCase().includes(q) ||
        item.katakana.includes(q) ||
        item.meaning.includes(q) ||
        item.exampleEn.toLowerCase().includes(q) ||
        item.exampleJa.includes(q)
      );
    });
  }, [allChunks, query, categoryFilter, pageFilter, statusFilter, progress.mastery, progress.favorites]);

  const handlePlay = async (item: ChunkItem, mode: "chunk" | "example") => {
    const key = `${item.id}:${mode}`;
    setPlayingKey(key);
    await speakAmericanText(mode === "chunk" ? item.english : item.exampleEn, {
      voice: audioSettings.voice,
      speed: audioSettings.speed,
      mode,
      preferBrowserSpeech: audioSettings.preferBrowserSpeech,
      onEnd: () => setPlayingKey((prev) => (prev === key ? null : prev)),
    });
    setPlayingKey((prev) => (prev === key ? null : prev));
  };

  return (
    <div className="space-y-6">
      {/* Search & Filter Controls */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="英語チャンク・聞こえ方・日本語意味・例文を検索..."
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="カテゴリ絞り込み"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as ChunkCategory | "all")}
              className="text-xs font-medium bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
            >
              <option value="all">全カテゴリ</option>
              {CHUNK_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              aria-label="PDFページ絞り込み"
              value={pageFilter}
              onChange={(e) =>
                setPageFilter(e.target.value === "all" ? "all" : Number(e.target.value))
              }
              className="text-xs font-medium bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
            >
              <option value="all">PDF 全ページ (1–7)</option>
              {[1, 2, 3, 4, 5, 6, 7].map((p) => (
                <option key={p} value={p}>
                  PDF ページ {p}
                </option>
              ))}
            </select>

            <select
              aria-label="習得状況絞り込み"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as MasteryLevel | "all" | "favorites")
              }
              className="text-xs font-medium bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
            >
              <option value="all">すべての状態</option>
              <option value="new">未学習</option>
              <option value="review">要復習</option>
              <option value="learning">学習中</option>
              <option value="mastered">習得済み</option>
              <option value="favorites">お気に入り</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500">
          <span className="font-mono tabular-nums">
            表示中: {filteredChunks.length} / {allChunks.length} チャンク
          </span>
          {(query || categoryFilter !== "all" || pageFilter !== "all" || statusFilter !== "all") && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setCategoryFilter("all");
                setPageFilter("all");
                setStatusFilter("all");
              }}
              className="text-[#0284C7] hover:underline font-medium cursor-pointer"
            >
              条件をリセット
            </button>
          )}
        </div>
      </div>

      {/* Directory List */}
      {filteredChunks.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-3">
          <p className="text-base font-semibold text-slate-900">
            一致するチャンクが見つかりません
          </p>
          <p className="text-sm text-slate-600">
            検索キーワードやフィルター条件を変更してみてください。
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100">
          {filteredChunks.map((item) => {
            const mastery = progress.mastery[item.id] ?? "new";
            const isFav = progress.favorites.includes(item.id);
            const isPlayingChunk = playingKey === `${item.id}:chunk`;
            const isPlayingExample = playingKey === `${item.id}:example`;

            return (
              <div
                key={item.id}
                className="p-5 hover:bg-slate-50/70 transition-colors grid grid-cols-1 lg:grid-cols-12 gap-4 items-start"
              >
                {/* Col 1: Chunk + Katakana + Japanese Meaning */}
                <div className="lg:col-span-5 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono tabular-nums font-medium text-slate-700">
                      #{String(item.id).padStart(3, "0")}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>p.{item.page}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className={`font-medium ${MASTERY_TEXT[mastery].cls}`}>
                      {MASTERY_TEXT[mastery].label}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="text-lg font-bold text-slate-900">
                      {item.english}
                    </span>
                    <span className="text-xs font-medium text-[#0369A1]">
                      {item.katakana}
                    </span>
                    <span className="text-sm font-semibold text-slate-800">
                      — {item.meaning}
                    </span>
                  </div>

                  <p className="text-xs text-slate-500">{item.scene}</p>
                </div>

                {/* Col 2: Example Sentence & Japanese Translation */}
                <div className="lg:col-span-5 space-y-1">
                  <p className="text-sm font-medium text-slate-900">
                    <HighlightChunk sentence={item.exampleEn} chunk={item.english} />
                  </p>
                  <p className="text-xs text-slate-600">{item.exampleJa}</p>
                </div>

                {/* Col 3: Audio & Study Actions */}
                <div className="lg:col-span-2 flex flex-wrap lg:flex-col items-center lg:items-end gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handlePlay(item, "chunk")}
                      title="チャンクのUS音声を再生"
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                        isPlayingChunk
                          ? "bg-[#0284C7] text-white border-[#0284C7]"
                          : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>チャンク</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handlePlay(item, "example")}
                      title="例文のUS音声を再生"
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                        isPlayingExample
                          ? "bg-[#0284C7] text-white border-[#0284C7]"
                          : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      <Play className="w-3 h-3" />
                      <span>例文</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleFavorite(item.id)}
                      aria-label={isFav ? "お気に入り解除" : "お気に入り追加"}
                      className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                        isFav
                          ? "text-amber-500 border-amber-200 bg-amber-50"
                          : "text-slate-400 border-slate-200 hover:text-slate-700"
                      }`}
                    >
                      <Bookmark
                        className="w-3.5 h-3.5"
                        fill={isFav ? "currentColor" : "none"}
                      />
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      aria-label={`${item.english} の習得度`}
                      value={mastery}
                      onChange={(e) =>
                        onSetMastery(item.id, e.target.value as MasteryLevel)
                      }
                      className="text-[11px] bg-slate-50 border border-slate-200 rounded-md px-2 py-1 text-slate-700"
                    >
                      <option value="new">未学習</option>
                      <option value="review">要復習</option>
                      <option value="learning">学習中</option>
                      <option value="mastered">習得済み</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => onStartFromChunk(item.id)}
                      className="text-xs font-semibold text-[#0284C7] hover:text-[#0369A1] hover:underline whitespace-nowrap cursor-pointer"
                    >
                      カードで学習
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
