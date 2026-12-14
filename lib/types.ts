export type Mode =
  | "fix"
  | "formal"
  | "friendly"
  | "concise"
  | "academic"
  | "simplify"
  | "bangla";

export interface ModeInfo {
  id: Mode;
  label: string;
  hint: string;
  example: string;
}

export const MODES: ModeInfo[] = [
  {
    id: "fix",
    label: "Fix grammar",
    hint: "Grammar, spelling and punctuation",
    example:
      "i has went to the market yesterday and buyed many thing for my mother she was very happy because i also brings her favourite flower",
  },
  {
    id: "formal",
    label: "Make formal",
    hint: "Polite, professional tone",
    example:
      "hey sir sorry i cant come to class tomorow i am sick pls give me leave for one day thanks",
  },
  {
    id: "friendly",
    label: "Make friendly",
    hint: "Warm and natural",
    example:
      "Your application has been received. We will contact you if you are selected for the next stage.",
  },
  {
    id: "concise",
    label: "Make concise",
    hint: "Same meaning, fewer words",
    example:
      "Due to the fact that the meeting was cancelled at the last moment, we were not able to discuss the important matters that we had planned to discuss.",
  },
  {
    id: "academic",
    label: "Make academic",
    hint: "Scholarly style",
    example:
      "A lot of students use phones in class and it makes them not pay attention to the lesson.",
  },
  {
    id: "simplify",
    label: "Simplify",
    hint: "Plain, easy English",
    example:
      "The committee endeavoured to ascertain the underlying causes of the considerable discrepancy between the projected and actual expenditure.",
  },
  {
    id: "bangla",
    label: "Bangla → English",
    hint: "Bangla or Banglish to polished English",
    example:
      "ami kalke college e jete parbo na karon amar jor hoyeche, sir ke ekta application likhe dao",
  },
];

export interface Suggestion {
  original: string;
  fixed: string;
  why: string;
}

export interface CheckResult {
  score: number;
  tone: string;
  corrected: string;
  suggestions: Suggestion[];
}

export interface HistoryItem {
  id: string;
  at: number;
  mode: Mode;
  original: string;
  result: CheckResult;
}

export type Variant = "british" | "american";
export type Theme = "light" | "dark";

export const CHAR_LIMIT = 6000;
