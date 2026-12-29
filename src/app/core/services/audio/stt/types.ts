/**
 * SHARED STT TYPES
 *
 * The event contract every speech engine adapter emits, so the recite
 * drivers never care which engine is behind `openSttStream`.
 */

export interface SttWord {
  word: string;
  /** The engine's 0–1 confidence for this word. */
  confidence: number;
}

/** Where an on-device engine placed one word it heard. `word` is the 0-based
 *  index in the bundled corpus; `ok` is false for a word graded wrong. */
export interface SttPlace {
  surah: number;
  ayah: number;
  word: number;
  ok: boolean;
  /** Wrong because nothing was heard for it. */
  silent?: true;
}

/** What a word was read without, or with a wrong harakah. */
export type TajweedReason = "vowel" | "madd" | "ghunnah" | "qalqalah";

/** A word whose harakat or tajweed verdict changed. `word` is the page's
 *  0-based word index, not the bundled corpus's; a null `reason` clears an
 *  earlier note. */
export interface TajweedChange {
  surah: number;
  ayah: number;
  word: number;
  reason: TajweedReason | null;
}

export interface SttStreamEvent {
  /** Transcript of the current utterance window. Interims are cumulative
   *  revisions of this window (each one replaces the last); a final settles
   *  the window and the next event starts a fresh one. */
  text: string;
  isFinal: boolean;
  /** The same words with per-word confidences, when the engine sent them —
   *  recite mode's mistake detection forgives a word the engine was unsure of. */
  words?: SttWord[];
  /** The same words' places in the Quran, from the engines that report them. */
  places?: SttPlace[];
  /** Harakat and tajweed verdicts that changed, from the engine that judges them. */
  tajweed?: TajweedChange[];
  /** Milliseconds into the recording by which these words were heard. Only
   *  while recording. */
  at?: number;
}

export interface SttStreamHandle {
  /** Closes the socket and releases the mic. Safe to call more than once. */
  stop: () => void;
  /** Closes the mic, then delivers what the last phrase still changes in
   *  `tajweed` and, while recording, its places and time; no text. Resolves when nothing more will come. Only
   *  the on-device engines have it. */
  finish?: () => Promise<void>;
}

export interface OpenStreamOptions {
  /** Where recitation is expected to start. `word` is the 0-based index in
   *  the bundled corpus. Only the on-device engines use it. */
  hint?: { surah: number; ayah: number; word: number };
  /** Record what is recited: in a new file, or on in the current one. Tasmee
   *  only. Without it nothing is recorded. */
  record?: "new" | "continue";
  /** Something is being recited, whether or not its words could be placed,
   *  about once a second. Tasmee only: it can hear for a while without sending
   *  a word, where the other engines send all they hear. */
  onHeard?: () => void;
  /** Only with `record`: a call took the microphone, which is no error then. */
  onMicTaken?: () => void;
}

/** Opens the mic and a transcription session. Rejects if the mic or the
 *  engine is unavailable; problems after that surface through `onError`. */
export type OpenStream = (
  onEvent: (event: SttStreamEvent) => void,
  onError: (message: string) => void,
  options?: OpenStreamOptions,
) => Promise<SttStreamHandle>;
