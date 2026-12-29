import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useLang } from "../../../core/context/LanguageContext";
import { registerOverlay } from "../../../core/utils/overlay-registry";
import "./ReciteCard.css";

interface Props {
  title: string;
  children: React.ReactNode;
  /** The buttons, the one that goes on last. */
  actions: React.ReactNode;
  /** The backdrop or the phone's Back. */
  onCancel: () => void;
}

/** One question or note over a dimmed screen. */
const ReciteCard: React.FC<Props> = ({ title, children, actions, onCancel }) => {
  const { isRTL } = useLang();
  const cardRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef(onCancel);
  cancelRef.current = onCancel;
  // Whether the press began on the backdrop. The microphone button opens this
  // card as the finger lifts, and the click of that same tap then lands here.
  const pressedRef = useRef(false);
  useEffect(() => {
    cardRef.current?.focus();
    return registerOverlay(() => cancelRef.current());
  }, []);
  return createPortal(
    <div
      className="rec-card-dim"
      onPointerDown={(e) => {
        pressedRef.current = e.target === e.currentTarget;
      }}
      onClick={() => {
        if (pressedRef.current) onCancel();
      }}
    >
      <div
        ref={cardRef}
        className="rec-card"
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        dir={isRTL ? "rtl" : "ltr"}
        onClick={(e) => e.stopPropagation()}
      >
        <h2>{title}</h2>
        <p>{children}</p>
        <div className="rec-card-actions">{actions}</div>
      </div>
    </div>,
    document.body,
  );
};

export default ReciteCard;
