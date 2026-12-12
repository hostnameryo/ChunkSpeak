import { ChunkCategory, ChunkItem } from "../types/chunk";
import { CHUNKS_PART_1 } from "./chunksPart1";
import { CHUNKS_PART_2 } from "./chunksPart2";

export const ALL_CHUNKS: ChunkItem[] = [...CHUNKS_PART_1, ...CHUNKS_PART_2];

export const CHUNK_CATEGORIES: ChunkCategory[] = [
  "疑問詞・質問",
  "縮約・連結表現",
  "依頼・指示・動作",
  "推量・助動詞・完了",
  "あいさつ・相槌",
  "会話の定番フレーズ",
];
