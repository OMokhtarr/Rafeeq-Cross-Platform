/**
 * How a slip is named and coloured, the same in the bottom bar and in the
 * review: the underline is the one its word has on the page.
 */

import type { SlipKind } from "../../core/hooks/recite/shared/tajweedNotes";
import type { AppStrings } from "../../core/i18n/strings";
import "./slipLabel.css";

const LABELS = {
  wrong: "mistakeWrong",
  missed: "mistakeMissed",
  vowel: "slipVowel",
  madd: "slipMadd",
  ghunnah: "slipGhunnah",
  qalqalah: "slipQalqalah",
} as const satisfies Record<SlipKind, keyof AppStrings["mushaf"]>;

export const slipLabel = (kind: SlipKind, t: AppStrings): string => t.mushaf[LABELS[kind]];

/** Madd, ghunnah and qalqalah; a wrong harakah is a mistake like a wrong word. */
export const isTajweedNote = (kind: SlipKind): boolean =>
  kind === "madd" || kind === "ghunnah" || kind === "qalqalah";

export const slipClass = (kind: SlipKind): string =>
  isTajweedNote(kind) ? "slip-label slip-label--tajweed" : "slip-label";
