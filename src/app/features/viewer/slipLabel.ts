/**
 * How a slip is named and coloured, the same in the bottom bar and in the
 * review: the underline is the one its word has on the page.
 */

import { isTajweed, type SlipKind } from "../../core/hooks/recite/shared/tajweedNotes";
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

export const slipClass = (kind: SlipKind): string =>
  isTajweed(kind) ? "slip-label slip-label--tajweed" : "slip-label";
