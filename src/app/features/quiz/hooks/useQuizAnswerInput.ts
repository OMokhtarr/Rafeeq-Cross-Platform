/**
 * The typed answer box of a quiz question. On Android it is focused as each
 * question appears. On iOS the keyboard covers half the page, so it waits for
 * a tap, and closes once the question is answered to show the result and the
 * Next button. useKeyboardFit keeps the page above the keyboard.
 */
import { RefObject, useCallback, useEffect, useRef } from "react";
import { Capacitor } from "@capacitor/core";

interface QuizAnswerInput {
  inputRef: RefObject<HTMLInputElement>;
  onFocus: () => void;
}

export function useQuizAnswerInput(
  questionIndex: number,
  answered: boolean,
): QuizAnswerInput {
  const inputRef = useRef<HTMLInputElement>(null);
  const isIos = Capacitor.getPlatform() === "ios";

  useEffect(() => {
    if (isIos) {
      if (answered) inputRef.current?.blur();
      return;
    }
    if (answered) return;
    const timer = setTimeout(() => inputRef.current?.focus(), 60);
    return () => clearTimeout(timer);
  }, [isIos, questionIndex, answered]);

  const onFocus = useCallback(() => {
    if (isIos) return;
    setTimeout(
      () =>
        inputRef.current?.scrollIntoView({ block: "center", behavior: "smooth" }),
      250,
    );
  }, [isIos]);

  return { inputRef, onFocus };
}
