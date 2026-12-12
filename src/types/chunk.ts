export type ChunkCategory =
  | "疑問詞・質問"
  | "縮約・連結表現"
  | "依頼・指示・動作"
  | "推量・助動詞・完了"
  | "あいさつ・相槌"
  | "会話の定番フレーズ";

export interface ChunkItem {
  id: number;
  page: number;
  english: string;
  katakana: string;
  meaning: string;
  category: ChunkCategory;
  scene: string;
  exampleEn: string;
  exampleJa: string;
}

export type MasteryLevel = "new" | "review" | "learning" | "mastered";

export interface StudyProgress {
  mastery: Record<number, MasteryLevel>;
  favorites: number[];
  studiedCount: number;
  lastStudiedIds: number[];
}

export type USVoiceName = "Kore" | "Puck" | "Zephyr";

export interface AudioSettings {
  voice: USVoiceName;
  speed: 0.75 | 1 | 1.15;
  autoPlayOnFlip: boolean;
  preferBrowserSpeech: boolean;
}
