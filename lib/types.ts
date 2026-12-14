export type Mode =
  | "fix"
  | "formal"
  | "friendly"
  | "concise"
  | "academic"
  | "simplify"
  | "bangla";

export type Variant = "british" | "american";
export type Theme = "light" | "dark";
export type Tab = "write" | "history" | "settings";

export const CHAR_LIMIT = 6000;

export const MODES: { id: Mode; label: string; hint: string }[] = [
  { id: "fix", label: "Fix grammar", hint: "Correct mistakes, keep your voice" },
  { id: "formal", label: "Make formal", hint: "Polished and professional" },
  { id: "friendly", label: "Make friendly", hint: "Warm and natural" },
  { id: "concise", label: "Make concise", hint: "Shorter, same meaning" },
  { id: "academic", label: "Make academic", hint: "For college assignments" },
  { id: "simplify", label: "Simplify", hint: "Easy English, short sentences" },
  { id: "bangla", label: "Bangla → English", hint: "Translate and polish" },
];

/** One fitting sample per mode, loaded with one tap from the empty state. */
export const EXAMPLES: Record<Mode, string> = {
  fix: "Dear sir, i am writing to inform you that i cannot come to college tommorow because my mother is very sick and i have to take her to hospital. me and my brother was planing to submit the assignment yesterday but we couldnt finish it in time, so please give us two more days. we will try our best to complete it properly and submit before friday. thank you for understand our problem.",
  formal:
    "hey sir sorry i cant come tomorrow, my mom is sick so i have to take her to the hospital. can i submit the assignment on friday instead? thanks a lot",
  friendly:
    "Dear Sir, I am writing to inform you that I will be unable to attend college tomorrow due to my mother's illness. I would be grateful if you could permit me to submit the assignment on Friday. Thank you for your understanding.",
  concise:
    "I just wanted to reach out in order to let you know that, due to the fact that my mother is currently very unwell at this point in time, I will not be able to come to college tomorrow, and I was hoping that it might be possible for me to submit the assignment at a later date, ideally on Friday if that is okay with you.",
  academic:
    "Cricket is a really big deal in Bangladesh and loads of people love watching it. When the national team wins a match everyone goes crazy with happiness and the whole country celebrates together in the streets.",
  simplify:
    "The utilisation of contemporary technological innovations has fundamentally transformed the manner in which individuals communicate with one another on a daily basis, facilitating instantaneous interaction across considerable geographical distances.",
  bangla:
    "আসসালামু আলাইকুম স্যার, আমার মা খুব অসুস্থ, তাই কাল আমি কলেজে আসতে পারব না। আমাকে হাসপাতালে নিয়ে যেতে হবে। দয়া করে আমাকে দুই দিন সময় দিন, আমি শুক্রবারের মধ্যে অ্যাসাইনমেন্ট জমা দিয়ে দেব।",
};

export type SuggestionType =
  | "grammar"
  | "spelling"
  | "punctuation"
  | "clarity"
  | "tone";

export interface Suggestion {
  type: SuggestionType;
  original: string;
  suggested: string;
  explanation: string;
}

export type CheckStatus = "pending" | "complete" | "failed";

export interface Check {
  id: string;
  created_at: string;
  updated_at: string;
  status: CheckStatus;
  mode: Mode;
  variant: Variant;
  original: string;
  corrected: string;
  score: number | null;
  tone: string;
  suggestions: Suggestion[];
  error: string;
}

/** Shape returned by POST /api/check on success. */
export interface CheckResult {
  score: number;
  tone: string;
  corrected: string;
  suggestions: Suggestion[];
}
