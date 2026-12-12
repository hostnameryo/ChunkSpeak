import { useState } from "react";
import { ALL_CHUNKS } from "./data/chunks";
import { ChunkBrowser } from "./components/ChunkBrowser";
import { DeckFilterMode, FlashcardStage } from "./components/FlashcardStage";
import { ProgressView } from "./components/ProgressView";
import { useStudyProgress } from "./hooks/useStudyProgress";
import { ChunkCategory } from "./types/chunk";

type ActiveTab = "flashcards" | "browser" | "progress";

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("flashcards");
  const [filterMode, setFilterMode] = useState<DeckFilterMode>("all");
  const [selectedCategory, setSelectedCategory] = useState<ChunkCategory | "all">("all");
  const [initialChunkId, setInitialChunkId] = useState<number | null>(null);
  const [shuffleTrigger, setShuffleTrigger] = useState(0);

  const {
    progress,
    audioSettings,
    setChunkMastery,
    toggleFavorite,
    resetProgress,
    updateAudioSettings,
  } = useStudyProgress();

  const handleStartFromChunk = (id: number) => {
    setFilterMode("all");
    setSelectedCategory("all");
    setInitialChunkId(id);
    setActiveTab("flashcards");
  };

  const handleQuickShuffleReview = () => {
    setFilterMode("unmastered");
    setSelectedCategory("all");
    setActiveTab("flashcards");
    setShuffleTrigger((prev) => prev + 1);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Top Bar Contract: Exactly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab("flashcards")}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            ChunkSpeak US
          </button>

          {/* Zone 2: Concise single-line navigation links */}
          <nav
            aria-label="メインナビゲーション"
            className="flex items-center gap-6 text-sm font-medium"
          >
            <button
              type="button"
              onClick={() => setActiveTab("flashcards")}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === "flashcards"
                  ? "text-[#0284C7] border-b-2 border-[#0284C7]"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              フラッシュカード
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("browser")}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === "browser"
                  ? "text-[#0284C7] border-b-2 border-[#0284C7]"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              チャンク一覧
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("progress")}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === "progress"
                  ? "text-[#0284C7] border-b-2 border-[#0284C7]"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              学習進捗
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="hidden sm:flex items-center shrink-0">
            <button
              type="button"
              onClick={handleQuickShuffleReview}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0284C7] rounded-lg hover:bg-[#0369A1] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              未習得をランダム復習
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        <div className="mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              {activeTab === "flashcards" && "英語チャンク フラッシュカード"}
              {activeTab === "browser" && "頻出チャンク全250フレーズ一覧"}
              {activeTab === "progress" && "学習進捗・苦手チャンク分析"}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              {activeTab === "flashcards" &&
                "ネイティブアメリカン音声と「聞こえ方」、日本語の意味・実践例文を組み合わせて耳と口から効率よく暗記できます。"}
              {activeTab === "browser" &&
                "PDF収録の全250チャンクを検索・絞り込みして、その場で発音確認やフラッシュカード学習を始められます。"}
              {activeTab === "progress" &&
                "カテゴリごとの習得率と、繰り返し復習したいチャンクを一覧で確認できます。"}
            </p>
          </div>
        </div>

        {activeTab === "flashcards" && (
          <FlashcardStage
            allChunks={ALL_CHUNKS}
            progress={progress}
            audioSettings={audioSettings}
            filterMode={filterMode}
            selectedCategory={selectedCategory}
            initialChunkId={initialChunkId}
            onClearInitialChunk={() => setInitialChunkId(null)}
            onFilterModeChange={setFilterMode}
            onCategoryChange={setSelectedCategory}
            onSetMastery={setChunkMastery}
            onToggleFavorite={toggleFavorite}
            onUpdateAudioSettings={updateAudioSettings}
            shuffleTrigger={shuffleTrigger}
          />
        )}

        {activeTab === "browser" && (
          <ChunkBrowser
            allChunks={ALL_CHUNKS}
            progress={progress}
            audioSettings={audioSettings}
            onStartFromChunk={handleStartFromChunk}
            onToggleFavorite={toggleFavorite}
            onSetMastery={setChunkMastery}
          />
        )}

        {activeTab === "progress" && (
          <ProgressView
            allChunks={ALL_CHUNKS}
            progress={progress}
            audioSettings={audioSettings}
            onStartCategory={(cat) => {
              setFilterMode("all");
              setSelectedCategory(cat);
              setActiveTab("flashcards");
            }}
            onStartReviewQueue={() => {
              setFilterMode("review");
              setSelectedCategory("all");
              setActiveTab("flashcards");
            }}
            onStartFromChunk={handleStartFromChunk}
            onResetProgress={resetProgress}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>ChunkSpeak US · 全250チャンク収録 (PDF p.1–7 対応)</span>
          <a
            href="/assets/aistudio/english_c1c5878e.pdf"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#0284C7] hover:underline font-medium"
          >
            元のチャンク一覧PDFを開く
          </a>
        </div>
      </footer>
    </div>
  );
}
