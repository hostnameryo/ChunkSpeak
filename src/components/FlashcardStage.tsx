import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Headphones,
  Play,
  RotateCcw,
  Shuffle,
  Square,
  Volume2,
} from "lucide-react";
import { CHUNK_CATEGORIES } from "../data/chunks";
import {
  AudioSettings,
  ChunkCategory,
  ChunkItem,
  MasteryLevel,
  StudyProgress,
  USVoiceName,
} from "../types/chunk";
import {
  prefetchAmericanAudio,
  speakAmericanText,
  stopAllAudio,
} from "../utils/audioPlayer";
import { HighlightChunk } from "./HighlightChunk";

export type DeckFilterMode = "all" | "unmastered" | "review" | "favorites";

interface FlashcardStageProps {
  allChunks: ChunkItem[];
  progress: StudyProgress;
  audioSettings: AudioSettings;
  filterMode: DeckFilterMode;
  selectedCategory: ChunkCategory | "all";
  initialChunkId: number | null;
  onClearInitialChunk: () => void;
  onFilterModeChange: (mode: DeckFilterMode) => void;
  onCategoryChange: (cat: ChunkCategory | "all") => void;
  onSetMastery: (id: number, level: MasteryLevel) => void;
  onToggleFavorite: (id: number) => void;
  onUpdateAudioSettings: (patch: Partial<AudioSettings>) => void;
  shuffleTrigger: number;
}

const MASTERY_LABELS: Record<MasteryLevel, { text: string; colorClass: string }> = {
  new: { text: "未学習", colorClass: "text-slate-500" },
  review: { text: "要復習", colorClass: "text-amber-700" },
  learning: { text: "学習中", colorClass: "text-sky-700" },
  mastered: { text: "習得済み", colorClass: "text-emerald-700" },
};

const VOICE_OPTIONS: { id: USVoiceName; label: string; desc: string }[] = [
  { id: "Kore", label: "Kore (US 女性)", desc: "自然で聞き取りやすい標準発音" },
  { id: "Puck", label: "Puck (US 男性)", desc: "会話調のナチュラルなアメリカ英語" },
  { id: "Zephyr", label: "Zephyr (US 明瞭)", desc: "くっきり落ち着いた発音" },
];

export function FlashcardStage({
  allChunks,
  progress,
  audioSettings,
  filterMode,
  selectedCategory,
  initialChunkId,
  onClearInitialChunk,
  onFilterModeChange,
  onCategoryChange,
  onSetMastery,
  onToggleFavorite,
  onUpdateAudioSettings,
  shuffleTrigger,
}: FlashcardStageProps) {
  const [deckIds, setDeckIds] = useState<number[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [showFrontKatakana, setShowFrontKatakana] = useState(false);
  const [alwaysShowKatakana, setAlwaysShowKatakana] = useState(false);
  const [isShuffled, setIsShuffled] = useState(false);
  const [playingTarget, setPlayingTarget] = useState<"chunk" | "example" | null>(null);
  const [lastEngine, setLastEngine] = useState<"gemini" | "browser" | null>(null);
  const [isAutoListening, setIsAutoListening] = useState(false);
  const [quickSearch, setQuickSearch] = useState("");
  const autoLoopCancelRef = useRef(false);

  const chunkMap = useMemo(() => {
    const map = new Map<number, ChunkItem>();
    for (const item of allChunks) {
      map.set(item.id, item);
    }
    return map;
  }, [allChunks]);

  const filteredBaseIds = useMemo(() => {
    return allChunks
      .filter((item) => {
        if (selectedCategory !== "all" && item.category !== selectedCategory) {
          return false;
        }
        const level = progress.mastery[item.id] ?? "new";
        if (filterMode === "unmastered") {
          return level !== "mastered";
        }
        if (filterMode === "review") {
          return level === "review";
        }
        if (filterMode === "favorites") {
          return progress.favorites.includes(item.id);
        }
        return true;
      })
      .map((item) => item.id);
  }, [allChunks, selectedCategory, filterMode, progress.mastery, progress.favorites]);

  const latestFilteredIdsRef = useRef<number[]>(filteredBaseIds);
  latestFilteredIdsRef.current = filteredBaseIds;

  // Rebuild session deck only when filter mode, category, or shuffle setting changes
  useEffect(() => {
    const nextIds = [...latestFilteredIdsRef.current];
    if (isShuffled) {
      for (let i = nextIds.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [nextIds[i], nextIds[j]] = [nextIds[j], nextIds[i]];
      }
    }
    setDeckIds(nextIds);
    setCurrentIndex(0);
    setIsFlipped(false);
    setShowFrontKatakana(false);
  }, [filterMode, selectedCategory, isShuffled]);

  // Handle jumping directly to a specific chunk from Browser / Progress view
  useEffect(() => {
    if (initialChunkId === null) return;
    const baseIds = [...latestFilteredIdsRef.current];
    let targetIdx = baseIds.indexOf(initialChunkId);
    if (targetIdx < 0) {
      baseIds.unshift(initialChunkId);
      targetIdx = 0;
    }
    setDeckIds(baseIds);
    setCurrentIndex(targetIdx);
    setIsFlipped(false);
    setShowFrontKatakana(false);
    onClearInitialChunk();
  }, [initialChunkId, onClearInitialChunk]);

  // React to top-bar "未習得をランダム復習" button
  useEffect(() => {
    if (shuffleTrigger > 0) {
      setIsShuffled(true);
      const nextIds = [...latestFilteredIdsRef.current];
      for (let i = nextIds.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [nextIds[i], nextIds[j]] = [nextIds[j], nextIds[i]];
      }
      setDeckIds(nextIds);
      setCurrentIndex(0);
      setIsFlipped(false);
      setShowFrontKatakana(false);
    }
  }, [shuffleTrigger]);

  const currentChunk =
    deckIds.length > 0 ? chunkMap.get(deckIds[currentIndex]) ?? null : null;

  // Prefetch next card's chunk audio for instant playback
  useEffect(() => {
    if (!currentChunk || audioSettings.preferBrowserSpeech) return;
    prefetchAmericanAudio(currentChunk.english, audioSettings.voice, "chunk");
    const nextId = deckIds[(currentIndex + 1) % deckIds.length];
    const nextChunk = nextId ? chunkMap.get(nextId) : null;
    if (nextChunk) {
      prefetchAmericanAudio(nextChunk.english, audioSettings.voice, "chunk");
    }
  }, [currentChunk, currentIndex, deckIds, chunkMap, audioSettings.voice, audioSettings.preferBrowserSpeech]);

  const playChunkAudio = useCallback(
    async (item: ChunkItem) => {
      setPlayingTarget("chunk");
      const engine = await speakAmericanText(item.english, {
        voice: audioSettings.voice,
        speed: audioSettings.speed,
        mode: "chunk",
        preferBrowserSpeech: audioSettings.preferBrowserSpeech,
        onStart: (e) => setLastEngine(e),
        onEnd: () => setPlayingTarget((prev) => (prev === "chunk" ? null : prev)),
      });
      if (engine === "cancelled") {
        setPlayingTarget(null);
      }
      return engine;
    },
    [audioSettings]
  );

  const playExampleAudio = useCallback(
    async (item: ChunkItem) => {
      setPlayingTarget("example");
      const engine = await speakAmericanText(item.exampleEn, {
        voice: audioSettings.voice,
        speed: audioSettings.speed,
        mode: "example",
        preferBrowserSpeech: audioSettings.preferBrowserSpeech,
        onStart: (e) => setLastEngine(e),
        onEnd: () => setPlayingTarget((prev) => (prev === "example" ? null : prev)),
      });
      if (engine === "cancelled") {
        setPlayingTarget(null);
      }
      return engine;
    },
    [audioSettings]
  );

  const playSequence = useCallback(
    async (item: ChunkItem) => {
      const res1 = await playChunkAudio(item);
      if (res1 === "cancelled") return;
      await new Promise((r) => setTimeout(r, 350));
      await playExampleAudio(item);
    },
    [playChunkAudio, playExampleAudio]
  );

  const goToIndex = useCallback(
    (nextIdx: number) => {
      if (deckIds.length === 0) return;
      stopAllAudio();
      setPlayingTarget(null);
      const normalized =
        ((nextIdx % deckIds.length) + deckIds.length) % deckIds.length;
      setCurrentIndex(normalized);
      setIsFlipped(false);
      setShowFrontKatakana(false);
    },
    [deckIds.length]
  );

  const handleFlip = useCallback(() => {
    setIsFlipped((prev) => {
      const next = !prev;
      if (next && audioSettings.autoPlayOnFlip && currentChunk) {
        void playChunkAudio(currentChunk);
      }
      return next;
    });
  }, [audioSettings.autoPlayOnFlip, currentChunk, playChunkAudio]);

  const handleAssess = useCallback(
    (level: MasteryLevel) => {
      if (!currentChunk) return;
      onSetMastery(currentChunk.id, level);

      // If marked "review", re-insert 3 slots ahead in current session so learner practices it again
      if (level === "review" && deckIds.length > 3) {
        setDeckIds((prev) => {
          const updated = [...prev];
          const insertPos = Math.min(currentIndex + 4, updated.length);
          updated.splice(insertPos, 0, currentChunk.id);
          return updated;
        });
      }

      if (currentIndex + 1 < deckIds.length) {
        goToIndex(currentIndex + 1);
      } else {
        goToIndex(0);
      }
    },
    [currentChunk, currentIndex, deckIds.length, goToIndex, onSetMastery]
  );

  // Hands-free Listening Mode
  useEffect(() => {
    if (!isAutoListening || !currentChunk) {
      return;
    }

    autoLoopCancelRef.current = false;
    let active = true;

    const runLoop = async () => {
      setIsFlipped(false);
      const r1 = await playChunkAudio(currentChunk);
      if (!active || autoLoopCancelRef.current || r1 === "cancelled") return;

      await new Promise((r) => setTimeout(r, 650));
      if (!active || autoLoopCancelRef.current) return;

      setIsFlipped(true);
      const r2 = await playExampleAudio(currentChunk);
      if (!active || autoLoopCancelRef.current || r2 === "cancelled") return;

      await new Promise((r) => setTimeout(r, 1200));
      if (!active || autoLoopCancelRef.current) return;

      setCurrentIndex((prev) =>
        deckIds.length > 0 ? (prev + 1) % deckIds.length : 0
      );
      setIsFlipped(false);
    };

    void runLoop();

    return () => {
      active = false;
      autoLoopCancelRef.current = true;
    };
  }, [isAutoListening, currentIndex, currentChunk?.id]);

  // Stop auto listening if unmounted
  useEffect(() => {
    return () => {
      autoLoopCancelRef.current = true;
      stopAllAudio();
    };
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }

      if (e.code === "Space" || e.key === "Enter") {
        e.preventDefault();
        handleFlip();
      } else if (e.key === "a" || e.key === "A") {
        e.preventDefault();
        if (currentChunk) void playChunkAudio(currentChunk);
      } else if (e.key === "e" || e.key === "E") {
        e.preventDefault();
        if (currentChunk) void playExampleAudio(currentChunk);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setIsAutoListening(false);
        goToIndex(currentIndex + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setIsAutoListening(false);
        goToIndex(currentIndex - 1);
      } else if (e.key === "1") {
        e.preventDefault();
        handleAssess("review");
      } else if (e.key === "2") {
        e.preventDefault();
        handleAssess("learning");
      } else if (e.key === "3") {
        e.preventDefault();
        handleAssess("mastered");
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    currentChunk,
    currentIndex,
    goToIndex,
    handleAssess,
    handleFlip,
    playChunkAudio,
    playExampleAudio,
  ]);

  const stats = useMemo(() => {
    let mastered = 0;
    let review = 0;
    let learning = 0;
    for (const chunk of allChunks) {
      const m = progress.mastery[chunk.id] ?? "new";
      if (m === "mastered") mastered += 1;
      else if (m === "review") review += 1;
      else if (m === "learning") learning += 1;
    }
    return {
      mastered,
      review,
      learning,
      total: allChunks.length,
    };
  }, [allChunks, progress.mastery]);

  const handleQuickJump = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickSearch.trim().toLowerCase();
    if (!q) return;

    const num = Number(q);
    if (!Number.isNaN(num) && num >= 1 && num <= allChunks.length) {
      const idxInDeck = deckIds.indexOf(num);
      if (idxInDeck >= 0) {
        goToIndex(idxInDeck);
        setQuickSearch("");
        return;
      }
      onFilterModeChange("all");
      onCategoryChange("all");
      const allIdx = allChunks.findIndex((c) => c.id === num);
      if (allIdx >= 0) {
        setDeckIds(allChunks.map((c) => c.id));
        setCurrentIndex(allIdx);
        setIsFlipped(false);
      }
      setQuickSearch("");
      return;
    }

    const match = allChunks.find(
      (c) =>
        c.english.toLowerCase().includes(q) ||
        c.katakana.includes(q) ||
        c.meaning.includes(q)
    );
    if (match) {
      const idxInDeck = deckIds.indexOf(match.id);
      if (idxInDeck >= 0) {
        goToIndex(idxInDeck);
      } else {
        onFilterModeChange("all");
        onCategoryChange("all");
        setDeckIds(allChunks.map((c) => c.id));
        setCurrentIndex(allChunks.findIndex((c) => c.id === match.id));
        setIsFlipped(false);
      }
      setQuickSearch("");
    }
  };

  const currentMastery: MasteryLevel = currentChunk
    ? progress.mastery[currentChunk.id] ?? "new"
    : "new";
  const isFavorite = currentChunk
    ? progress.favorites.includes(currentChunk.id)
    : false;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left / Main Interactive Stage */}
      <div className="lg:col-span-8 space-y-5">
        {/* Workspace Filter Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full">
            {(
              [
                { id: "all", label: `すべて (${stats.total})` },
                { id: "unmastered", label: `未習得 (${stats.total - stats.mastered})` },
                { id: "review", label: `要復習 (${stats.review})` },
                { id: "favorites", label: `お気に入り (${progress.favorites.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setIsAutoListening(false);
                  onFilterModeChange(tab.id);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filterMode === tab.id
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="カテゴリ絞り込み"
              value={selectedCategory}
              onChange={(e) => {
                setIsAutoListening(false);
                onCategoryChange(e.target.value as ChunkCategory | "all");
              }}
              className="text-xs font-medium bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
            >
              <option value="all">全カテゴリ</option>
              {CHUNK_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setIsShuffled((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isShuffled
                  ? "bg-[#0284C7]/10 border-[#0284C7]/30 text-[#0369A1]"
                  : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Shuffle className="w-3.5 h-3.5" />
              {isShuffled ? "シャッフル中" : "順番通り"}
            </button>
          </div>
        </div>

        {/* Empty Deck State */}
        {!currentChunk ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-4">
            <p className="text-lg font-semibold text-slate-900">
              該当するチャンクがありません
            </p>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              現在のフィルター条件（要復習・お気に入り・カテゴリ）に一致するカードがありません。フィルターを「すべて」に戻して学習を続けましょう。
            </p>
            <button
              type="button"
              onClick={() => {
                onFilterModeChange("all");
                onCategoryChange("all");
              }}
              className="px-4 py-2 text-sm font-medium bg-[#0284C7] text-white rounded-lg hover:bg-[#0369A1] transition-colors cursor-pointer"
            >
              すべてのチャンクを表示
            </button>
          </div>
        ) : (
          <>
            {/* Flashcard Main Container (Single Elevation) */}
            <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
              {/* Unboxed Metadata Bar */}
              <div className="px-6 pt-5 pb-3 flex items-center justify-between gap-4 border-b border-slate-100">
                <div className="flex items-center gap-2 text-xs text-slate-500 min-w-0 truncate">
                  <span className="font-mono tabular-nums font-medium text-slate-700">
                    {currentIndex + 1} / {deckIds.length}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    No.{String(currentChunk.id).padStart(3, "0")}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{currentChunk.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className={`font-medium ${MASTERY_LABELS[currentMastery].colorClass}`}>
                    {MASTERY_LABELS[currentMastery].text}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setAlwaysShowKatakana((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-900 px-2.5 py-1.5 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    title="表面でのカタカナヒント表示を切り替え"
                  >
                    {alwaysShowKatakana ? (
                      <Eye className="w-3.5 h-3.5 text-[#0284C7]" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5" />
                    )}
                    <span>聞こえ方常時表示</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleFavorite(currentChunk.id)}
                    aria-label={isFavorite ? "お気に入りから外す" : "お気に入りに追加"}
                    className={`p-2 rounded-lg transition-colors cursor-pointer ${
                      isFavorite
                        ? "text-amber-500 bg-amber-50"
                        : "text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <Bookmark
                      className="w-4 h-4"
                      fill={isFavorite ? "currentColor" : "none"}
                    />
                  </button>
                </div>
              </div>

              {/* Card Body */}
              <div className="p-6 sm:p-10">
                {/* Front Face: Chunk + Native US Pronunciation */}
                <div className="text-center space-y-5">
                  <div className="space-y-2">
                    <h2 className="text-3xl sm:text-5xl font-bold tracking-tight text-slate-900">
                      {currentChunk.english}
                    </h2>

                    {(isFlipped || showFrontKatakana || alwaysShowKatakana) ? (
                      <p className="text-base sm:text-lg font-medium text-[#0369A1]">
                        聞こえ方: {currentChunk.katakana}
                      </p>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowFrontKatakana(true)}
                        className="text-xs text-slate-500 hover:text-[#0284C7] underline underline-offset-4 cursor-pointer"
                      >
                        聞こえ方ヒントを表示
                      </button>
                    )}
                  </div>

                  {/* Primary Audio Controls */}
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => void playChunkAudio(currentChunk)}
                      className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                        playingTarget === "chunk"
                          ? "bg-[#0369A1] text-white ring-4 ring-[#0284C7]/20"
                          : "bg-[#0284C7] text-white hover:bg-[#0369A1]"
                      }`}
                    >
                      <Volume2 className="w-4 h-4" />
                      <span>
                        {playingTarget === "chunk"
                          ? "再生中 (USネイティブ)..."
                          : "ネイティブ発音を聴く"}
                      </span>
                      <span className="font-mono text-[11px] opacity-80">A</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleFlip}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>{isFlipped ? "意味と例文を隠す" : "意味と例文を見る"}</span>
                      <span className="font-mono text-[11px] text-slate-400">Space</span>
                    </button>
                  </div>
                </div>

                {/* Back Face Reveal: Japanese Meaning, Usage Scene & Example Sentence */}
                {isFlipped ? (
                  <div className="mt-8 pt-8 border-t border-slate-200 space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                      <div className="md:col-span-5 space-y-1.5">
                        <div className="text-xs font-medium text-slate-500">
                          日本語の意味
                        </div>
                        <div className="text-2xl sm:text-3xl font-bold text-slate-900">
                          {currentChunk.meaning}
                        </div>
                      </div>

                      <div className="md:col-span-7 space-y-1.5">
                        <div className="text-xs font-medium text-slate-500">
                          使用シーンのイメージ
                        </div>
                        <p className="text-sm leading-relaxed text-slate-700">
                          {currentChunk.scene}
                        </p>
                      </div>
                    </div>

                    {/* Example Sentence Row (clean surface contrast, no nested card clutter) */}
                    <div className="pt-5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="text-xs font-medium text-slate-500">
                          実践例文
                        </div>
                        <p className="text-lg sm:text-xl font-semibold text-slate-900 leading-snug">
                          <HighlightChunk
                            sentence={currentChunk.exampleEn}
                            chunk={currentChunk.english}
                          />
                        </p>
                        <p className="text-sm text-slate-600">
                          {currentChunk.exampleJa}
                        </p>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void playExampleAudio(currentChunk)}
                          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            playingTarget === "example"
                              ? "bg-[#0284C7] text-white border-[#0284C7]"
                              : "bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          <Volume2 className="w-4 h-4" />
                          <span>
                            {playingTarget === "example" ? "例文を再生中..." : "例文を聴く"}
                          </span>
                          <span className="font-mono text-[11px] opacity-70">E</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void playSequence(currentChunk)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#0369A1] hover:bg-[#0284C7]/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>チャンク → 例文連続再生</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div
                    onClick={handleFlip}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleFlip();
                      }
                    }}
                    className="mt-8 pt-6 border-t border-dashed border-slate-200 text-center text-xs text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                  >
                    ここをクリック、または Space キーで意味・使用シーン・例文を表示
                  </div>
                )}
              </div>

              {/* Bottom Assessment & Navigation Footer */}
              <div className="bg-slate-50/80 border-t border-slate-200 px-6 py-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAutoListening(false);
                      goToIndex(currentIndex - 1);
                    }}
                    aria-label="前のカード"
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    前へ
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAutoListening(false);
                      goToIndex(currentIndex + 1);
                    }}
                    aria-label="次のカード"
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    次へ
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Self-Assessment Buttons (Spaced Repetition) */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleAssess("review")}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>まだ曖昧</span>
                    <span className="font-mono text-[11px] opacity-75">1</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleAssess("learning")}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>あと少し</span>
                    <span className="font-mono text-[11px] opacity-75">2</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleAssess("mastered")}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>覚えた！</span>
                    <span className="font-mono text-[11px] opacity-80">3</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Quiet Keyboard Shortcut Guide */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 px-1">
              <span>
                ショートカット: Space/Enter めくる · A チャンク音声 · E 例文音声 · ←/→ 移動 · 1/2/3 習得度記録
              </span>
              {lastEngine && (
                <span>
                  音声エンジン:{" "}
                  {lastEngine === "gemini"
                    ? "USネイティブ音声 (Gemini TTS)"
                    : "ブラウザ標準 en-US"}
                </span>
              )}
            </div>
          </>
        )}
      </div>

      {/* Right / Control & Concept Deck */}
      <aside className="lg:col-span-4 space-y-5">
        {/* Native American Audio Settings */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              ネイティブアメリカン音声設定
            </h3>
            <span className="text-xs font-mono text-slate-500">en-US</span>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-600">
              話者 (アメリカ英語ネイティブ)
            </label>
            <div className="grid grid-cols-1 gap-1.5">
              {VOICE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateAudioSettings({ voice: opt.id })}
                  className={`flex items-center justify-between px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                    audioSettings.voice === opt.id
                      ? "border-[#0284C7] bg-[#0284C7]/5 text-slate-900"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <div>
                    <div className="text-xs font-semibold">{opt.label}</div>
                    <div className="text-[11px] text-slate-500">{opt.desc}</div>
                  </div>
                  {audioSettings.voice === opt.id && (
                    <span className="text-[11px] font-semibold text-[#0284C7]">
                      選択中
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-600">
              再生スピード
            </label>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { value: 0.75, label: "0.75x ゆっくり" },
                  { value: 1, label: "1.0x 標準" },
                  { value: 1.15, label: "1.15x 速め" },
                ] as const
              ).map((sp) => (
                <button
                  key={sp.value}
                  type="button"
                  onClick={() => onUpdateAudioSettings({ speed: sp.value })}
                  className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    audioSettings.speed === sp.value
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {sp.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-slate-100">
            <label className="flex items-center justify-between gap-3 text-xs text-slate-700 cursor-pointer">
              <span>カードをめくる時に音声を自動再生</span>
              <input
                type="checkbox"
                checked={audioSettings.autoPlayOnFlip}
                onChange={(e) =>
                  onUpdateAudioSettings({ autoPlayOnFlip: e.target.checked })
                }
                className="w-4 h-4 accent-[#0284C7] rounded"
              />
            </label>

            <label className="flex items-center justify-between gap-3 text-xs text-slate-700 cursor-pointer">
              <span>端末標準の US 音声を優先 (即時再生)</span>
              <input
                type="checkbox"
                checked={audioSettings.preferBrowserSpeech}
                onChange={(e) =>
                  onUpdateAudioSettings({
                    preferBrowserSpeech: e.target.checked,
                  })
                }
                className="w-4 h-4 accent-[#0284C7] rounded"
              />
            </label>
          </div>
        </div>

        {/* Auto-Listening Drill & Session Mastery */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              聞き流し＆シャドーイング
            </h3>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {stats.mastered} / {stats.total} 習得
            </span>
          </div>

          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-600 transition-all duration-300"
              style={{
                width: `${Math.round((stats.mastered / stats.total) * 100)}%`,
              }}
            />
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            チャンク音声 → 少し間を置いて意味表示＆例文音声 → 自動で次のカードへ進みます。ハンズフリーでの耳慣らしに最適です。
          </p>

          <button
            type="button"
            disabled={!currentChunk}
            onClick={() => {
              if (isAutoListening) {
                autoLoopCancelRef.current = true;
                stopAllAudio();
                setPlayingTarget(null);
                setIsAutoListening(false);
              } else {
                setIsAutoListening(true);
              }
            }}
            className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
              isAutoListening
                ? "bg-slate-900 text-white hover:bg-slate-800"
                : "bg-slate-100 text-slate-800 hover:bg-slate-200"
            }`}
          >
            {isAutoListening ? (
              <>
                <Square className="w-3.5 h-3.5" />
                <span>聞き流しを停止</span>
              </>
            ) : (
              <>
                <Headphones className="w-4 h-4" />
                <span>聞き流し再生をスタート</span>
              </>
            )}
          </button>

          {/* Quick Jump */}
          <form onSubmit={handleQuickJump} className="pt-3 border-t border-slate-100 space-y-2">
            <label
              htmlFor="quick-jump-input"
              className="block text-xs font-medium text-slate-600"
            >
              番号・キーワードでカードへジャンプ
            </label>
            <div className="flex gap-2">
              <input
                id="quick-jump-input"
                type="text"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="例: 45, What's up, 分かった"
                className="flex-1 min-w-0 text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
              />
              <button
                type="submit"
                className="px-3 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                移動
              </button>
            </div>
          </form>
        </div>
      </aside>
    </div>
  );
}
