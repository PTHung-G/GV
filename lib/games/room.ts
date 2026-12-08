import type { Question, RoomMode } from "./activity";

export type RoomPhase = "lobby" | "open" | "locked" | "reveal" | "done";
export type RoomAnswer = { value: string; correct: boolean };
export type RoomState = {
  title: string;
  code: string;
  phase: RoomPhase;
  mode: RoomMode;
  round: number;
  total: number;
  playerCount: number;
  players: { name: string; score?: number }[];
  responses: number;
  buzzer: string | null;
  buzzerOpen: boolean;
  buzzerAnswered: boolean;
  buzzerCanPass?: boolean;
  deadline: string | null;
  projectionToken?: string;
  question: (Omit<Question, "answer"> & { answer?: string }) | null;
  tally: { choice: string; count: number }[];
  summary: {
    round: number;
    prompt: string;
    figures?: Question["figures"];
    explanation?: string;
    responses: number;
    correct: number;
    tally: { choice: string; count: number }[];
    answer?: string;
  }[];
  me: {
    name: string;
    score: number;
    submitted: string | null;
    correct: boolean | null;
    canBuzz: boolean;
    answered: number;
    missed: number[];
  } | null;
};
