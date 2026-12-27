/**
 * Fits the app above the on-screen keyboard.
 *
 * Android shrinks the WebView when the keyboard opens. iOS lays the keyboard
 * over the page and slides the whole page up, which takes the top of the
 * screen away and leaves the tab bar sitting on the keyboard. While a text
 * field is in use this:
 *
 * - sets `data-keyboard-open` on <html>, which hides the tab bar on both
 *   (App.css), since it only takes room from what is being typed into;
 * - where the page did not shrink (iOS), sizes <body> to the space left above
 *   the keyboard, so pages and sheets lay themselves out in it as they do on
 *   Android.
 *
 * Newer Android WebViews also take the keyboard off the visual viewport of a
 * page that has already shrunk for it, so the visual viewport is not the space
 * left there: sizing <body> to it would take the keyboard off twice.
 */
import { useEffect } from "react";

/** Less than this is the bar of a hardware keyboard, not a keyboard. */
const MIN_KEYBOARD_HEIGHT = 120;

const NON_TEXT_INPUTS = ["checkbox", "radio", "range", "button", "submit", "file", "color"];

function isTextField(el: Element | null): el is HTMLElement {
  if (el instanceof HTMLInputElement) return !NON_TEXT_INPUTS.includes(el.type);
  return el instanceof HTMLTextAreaElement;
}

export function useKeyboardFit(): void {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const root = document.documentElement;
    const { body } = document;

    // The tallest the page has been at this width: its height without a
    // keyboard, on Android too, where the page itself shrinks.
    let fullWidth = root.clientWidth;
    let fullHeight = root.clientHeight;

    const resetBody = () => {
      body.style.removeProperty("height");
      body.style.removeProperty("transform");
    };

    const reset = () => {
      root.removeAttribute("data-keyboard-open");
      resetBody();
    };

    const fit = () => {
      if (root.clientWidth !== fullWidth) {
        fullWidth = root.clientWidth;
        fullHeight = root.clientHeight;
      }
      fullHeight = Math.max(fullHeight, root.clientHeight);

      const field = document.activeElement;
      if (!isTextField(field) || fullHeight - viewport.height < MIN_KEYBOARD_HEIGHT) {
        reset();
        return;
      }

      const opening = !root.hasAttribute("data-keyboard-open");
      const heightBefore = body.style.height;
      root.setAttribute("data-keyboard-open", "");
      const pageShrank = fullHeight - root.clientHeight >= MIN_KEYBOARD_HEIGHT;
      if (pageShrank) {
        resetBody();
      } else if (root.clientHeight - viewport.height > 1) {
        // Undo iOS's slide. Whatever it keeps shows up as offsetTop. The
        // transform also makes <body> the frame of the fixed sheets in it.
        window.scrollTo(0, 0);
        body.style.height = `${viewport.height}px`;
        body.style.transform = `translateY(${viewport.offsetTop}px)`;
      }
      if (opening || body.style.height !== heightBefore) {
        field.scrollIntoView({ block: "nearest" });
      }
    };

    viewport.addEventListener("resize", fit);
    viewport.addEventListener("scroll", fit);
    document.addEventListener("focusin", fit);
    document.addEventListener("focusout", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      viewport.removeEventListener("scroll", fit);
      document.removeEventListener("focusin", fit);
      document.removeEventListener("focusout", fit);
      reset();
    };
  }, []);
}
