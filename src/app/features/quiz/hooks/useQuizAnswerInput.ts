/**
 * The typed answer box of a quiz question, and the on-screen keyboard.
 *
 * Android shrinks the WebView when the keyboard opens, so the page re-lays
 * itself out above it; there the box is focused as each question appears.
 *
 * iOS lays the keyboard over the page and slides the whole page up to show the
 * box, which takes the progress bar and buttons off the top. So on iOS the
 * keyboard waits for a tap on the box, and while it is open the page is sized
 * to the space left above it, where the question card scrolls by itself.
 */
import { RefObject, useCallback, useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";

/** Less than this is the bar of a hardware keyboard, not a keyboard. */
const MIN_KEYBOARD_HEIGHT = 120;

interface QuizAnswerInput {
  inputRef: RefObject<HTMLInputElement>;
  /** Goes on the page wrapper, the element that fills IonContent. */
  pageRef: RefObject<HTMLDivElement>;
  onFocus: () => void;
  onBlur: () => void;
}

export function useQuizAnswerInput(
  questionIndex: number,
  answered: boolean,
): QuizAnswerInput {
  const inputRef = useRef<HTMLInputElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const [focused, setFocused] = useState(false);
  const isIos = Capacitor.getPlatform() === "ios";

  useEffect(() => {
    if (isIos) {
      // The result and the Next button need the room the keyboard takes.
      if (answered) inputRef.current?.blur();
      return;
    }
    if (answered) return;
    const timer = setTimeout(() => inputRef.current?.focus(), 60);
    return () => clearTimeout(timer);
  }, [isIos, questionIndex, answered]);

  useEffect(() => {
    const page = pageRef.current;
    const viewport = window.visualViewport;
    if (!isIos || !focused || !page || !viewport) return;

    const reset = () => {
      page.style.removeProperty("height");
      page.style.removeProperty("top");
      page.style.removeProperty("--bottom-nav-height");
      page.removeAttribute("data-keyboard-open");
    };
    const fit = () => {
      const covered = document.documentElement.clientHeight - viewport.height;
      if (covered < MIN_KEYBOARD_HEIGHT) {
        reset();
        return;
      }
      // Undo iOS's slide. Whatever it keeps shows up as offsetTop, and the page
      // moves down by that much. `top`, not a transform, which would trap the
      // fixed exit dialog inside the page.
      window.scrollTo(0, 0);
      page.style.top = "0px";
      page.style.height = `${viewport.height - page.getBoundingClientRect().top}px`;
      page.style.top = `${viewport.offsetTop}px`;
      // The tab bar is behind the keyboard, so nothing has to clear it.
      page.style.setProperty("--bottom-nav-height", "0px");
      page.setAttribute("data-keyboard-open", "");
      inputRef.current?.scrollIntoView({ block: "nearest" });
    };

    fit();
    viewport.addEventListener("resize", fit);
    viewport.addEventListener("scroll", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      viewport.removeEventListener("scroll", fit);
      reset();
    };
  }, [isIos, focused]);

  const onFocus = useCallback(() => {
    setFocused(true);
    if (isIos) return;
    setTimeout(
      () =>
        inputRef.current?.scrollIntoView({ block: "center", behavior: "smooth" }),
      250,
    );
  }, [isIos]);
  const onBlur = useCallback(() => setFocused(false), []);

  return { inputRef, pageRef, onFocus, onBlur };
}
