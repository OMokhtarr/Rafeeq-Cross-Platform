import React, { act } from "react";
import { Capacitor } from "@capacitor/core";
import { createRoot, Root } from "react-dom/client";
import { useQuizRecite, type UseQuizReciteResult } from "../useQuizRecite";
import { writeReciteEngine } from "../../../../core/services/audio/stt/recite-engine.setting";
import { openSttStream } from "../../../../core/services/audio/speech-to-text-stream.service";
import { getPage, getCorpusAyahWords } from "../../../../core/services/data/quran.service";
import { isNetworkReachable } from "../../../../core/services/api/network.service";

jest.mock("../../../../core/services/audio/speech-to-text-stream.service", () => ({
  openSttStream: jest.fn(),
}));
jest.mock("../../../../core/services/data/quran.service", () => ({
  getPage: jest.fn(),
  getCorpusAyahWords: jest.fn(),
}));
jest.mock("../../../../core/services/api/network.service", () => ({
  isNetworkReachable: jest.fn(),
}));
jest.mock("../../../../core/context/LanguageContext", () => ({
  useLang: () => ({ t: { offline: { recite: "OFFLINE" } } }),
}));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Five words, as the Quran Foundation API returns them (diacritics included),
// then the ayah-number marker.
const QF_WORDS = ["ٱللَّهُ", "لَآ", "إِلَٰهَ", "إِلَّا", "هُوَ"];
const CORPUS_WORDS = ["ٱللَّهُ", "لَآ", "إِلَٰهَ", "إِلَّا", "هُوَ"];
const verse = {
  sura: 2,
  aya: 255,
  page: 42,
  text: QF_WORDS.join(" "),
  words: [
    ...QF_WORDS.map((w, i) => ({ position: i + 1, charType: "end", text_uthmani: w })),
    { position: 6, charType: "word", text_uthmani: "٢٥٥" },
  ],
};

let latest: UseQuizReciteResult;
const Probe: React.FC = () => {
  latest = useQuizRecite(() => {});
  return null;
};

let root: Root;
let host: HTMLDivElement;

let platform: jest.SpyInstance;

beforeEach(() => {
  localStorage.clear();
  platform = jest.spyOn(Capacitor, "getPlatform").mockReturnValue("android");
  (getPage as jest.Mock).mockResolvedValue([verse]);
  (getCorpusAyahWords as jest.Mock).mockResolvedValue(CORPUS_WORDS);
  (openSttStream as jest.Mock).mockResolvedValue({ stop: jest.fn() });
  (isNetworkReachable as jest.Mock).mockResolvedValue(false);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(<Probe />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  platform.mockRestore();
});

const question = {
  sura: 2,
  aya: 255,
  page: 42,
  displayedPortion: QF_WORDS.slice(0, 3).join(" "),
};

describe("quiz recite with an on-device engine", () => {
  it("does not stop for being offline, and hints where the hidden part starts", async () => {
    writeReciteEngine("tasmee");
    await act(async () => latest.startVerseMode(question));
    expect(openSttStream).toHaveBeenCalledTimes(1);
    expect(latest.micError).not.toBe("OFFLINE");
    expect((openSttStream as jest.Mock).mock.calls[0][2].hint).toEqual({ surah: 2, ayah: 255, word: 3 });
    // Quizzes are never recorded.
    expect((openSttStream as jest.Mock).mock.calls[0][2].record).toBeUndefined();
  });

  it("counts the hint over the corpus words, not the page words", async () => {
    writeReciteEngine("tilawa");
    // The corpus splits the first QF word in two.
    (getCorpusAyahWords as jest.Mock).mockResolvedValue([
      "ٱللَّ",
      "هُ",
      ...CORPUS_WORDS.slice(1),
    ]);
    await act(async () => latest.startVerseMode(question));
    expect((openSttStream as jest.Mock).mock.calls[0][2].hint).toEqual({ surah: 2, ayah: 255, word: 4 });
  });

  it("sends no hint when the snippet cannot be placed in the corpus words", async () => {
    writeReciteEngine("tasmee");
    (getCorpusAyahWords as jest.Mock).mockResolvedValue(["بسم", "الله"]);
    await act(async () => latest.startVerseMode(question));
    expect(openSttStream).toHaveBeenCalledTimes(1);
    expect((openSttStream as jest.Mock).mock.calls[0][2].hint).toBeUndefined();
  });

  it("sends no hint when the snippet is longer than the whole corpus ayah", async () => {
    writeReciteEngine("tilawa");
    (getCorpusAyahWords as jest.Mock).mockResolvedValue(CORPUS_WORDS.slice(0, 2));
    await act(async () => latest.startVerseMode(question));
    expect((openSttStream as jest.Mock).mock.calls[0][2].hint).toBeUndefined();
  });

  it("starts without a hint when the corpus lookup fails", async () => {
    writeReciteEngine("tasmee");
    (getCorpusAyahWords as jest.Mock).mockRejectedValue(new Error("idb"));
    await act(async () => latest.startVerseMode(question));
    expect(openSttStream).toHaveBeenCalledTimes(1);
    expect((openSttStream as jest.Mock).mock.calls[0][2].hint).toBeUndefined();
    expect(latest.status).toBe("recording");
  });

  it("sends no hint when the corpus has no such ayah", async () => {
    writeReciteEngine("tasmee");
    (getCorpusAyahWords as jest.Mock).mockResolvedValue([]);
    await act(async () => latest.startVerseMode(question));
    expect((openSttStream as jest.Mock).mock.calls[0][2].hint).toBeUndefined();
  });
});

describe("quiz recite stopped while the stream is opening", () => {
  it("does not take an older stream for the new session's", async () => {
    writeReciteEngine("tasmee");
    const opened: Array<(h: { stop: jest.Mock }) => void> = [];
    (openSttStream as jest.Mock).mockImplementation(
      () => new Promise((r) => opened.push(r)),
    );
    const older = { stop: jest.fn() };
    const newer = { stop: jest.fn() };
    await act(async () => void latest.startVerseMode(question));
    await act(async () => void latest.startVerseMode(question));
    await act(async () => opened[1](newer));
    await act(async () => opened[0](older));
    expect(older.stop).toHaveBeenCalledTimes(1);
    act(() => latest.reset());
    expect(newer.stop).toHaveBeenCalledTimes(1);
  });
});

describe("quiz recite stopped before the stream opens", () => {
  it("does not open the mic when stopped during the network check", async () => {
    writeReciteEngine("soniox");
    let reachable: (v: boolean) => void = () => undefined;
    (isNetworkReachable as jest.Mock).mockReturnValue(
      new Promise((r) => (reachable = r)),
    );
    await act(async () => void latest.startVerseMode(question));
    act(() => latest.stop());
    await act(async () => reachable(true));
    expect(openSttStream).not.toHaveBeenCalled();
    expect(latest.isArmed).toBe(false);
  });

  it("does not open the mic when stopped while the page loads", async () => {
    let load: (v: unknown[]) => void = () => undefined;
    (getPage as jest.Mock).mockReturnValue(new Promise((r) => (load = r)));
    writeReciteEngine("tasmee");
    await act(async () => void latest.startVerseMode(question));
    act(() => latest.stop());
    await act(async () => load([verse]));
    expect(openSttStream).not.toHaveBeenCalled();
  });

  it("opens one stream, for the newer question, when an older check ends late", async () => {
    writeReciteEngine("soniox");
    const checks: Array<(v: boolean) => void> = [];
    (isNetworkReachable as jest.Mock).mockImplementation(
      () => new Promise((r) => checks.push(r)),
    );
    await act(async () => void latest.startVerseMode(question));
    await act(async () => void latest.startVerseMode(question));
    await act(async () => checks[1](true));
    await act(async () => checks[0](true));
    expect(openSttStream).toHaveBeenCalledTimes(1);
    expect(latest.isRecording).toBe(true);
  });
});

describe("quiz recite with Soniox", () => {
  beforeEach(() => writeReciteEngine("soniox"));

  it("still refuses when offline", async () => {
    await act(async () => latest.startVerseMode(question));
    expect(openSttStream).not.toHaveBeenCalled();
    expect(latest.micError).toBe("OFFLINE");
  });

  it("opens the stream without a hint when online", async () => {
    (isNetworkReachable as jest.Mock).mockResolvedValue(true);
    await act(async () => latest.startVerseMode(question));
    expect(openSttStream).toHaveBeenCalledTimes(1);
    expect((openSttStream as jest.Mock).mock.calls[0][2].hint).toBeUndefined();
  });
});

describe("quiz recite with a saved on-device engine it cannot use", () => {
  it("runs on Tasmee on iOS: works offline, with the hint", async () => {
    writeReciteEngine("soniox");
    platform.mockReturnValue("ios");
    await act(async () => latest.startVerseMode(question));
    expect((openSttStream as jest.Mock).mock.calls[0][2].hint).toEqual({ surah: 2, ayah: 255, word: 3 });
  });

  it("still refuses when offline, on the web", async () => {
    writeReciteEngine("tasmee");
    platform.mockReturnValue("web");
    await act(async () => latest.startVerseMode(question));
    expect(openSttStream).not.toHaveBeenCalled();
    expect(latest.micError).toBe("OFFLINE");
  });

  it("runs on Tasmee in a release build: works offline, with the hint", async () => {
    const env = process.env as Record<string, string | undefined>;
    const testEnv = env.NODE_ENV;
    env.NODE_ENV = "production";
    try {
      writeReciteEngine("tilawa");
      await act(async () => latest.startVerseMode(question));
      expect(openSttStream).toHaveBeenCalledTimes(1);
      expect((openSttStream as jest.Mock).mock.calls[0][2].hint).toEqual({ surah: 2, ayah: 255, word: 3 });
    } finally {
      env.NODE_ENV = testEnv;
    }
  });
});
