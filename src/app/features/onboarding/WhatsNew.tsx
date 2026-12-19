import React from "react";
import { useAppInfo } from "../../core/hooks/useAppInfo";
import { useLang } from "../../core/context/LanguageContext";
import { ONBOARDING_COPY } from "./onboardingCopy";
import { SlideDeck, DeckSlide } from "./SlideDeck";
import type { Release } from "./tourCatalog";

/** One slide per new feature; "Show me" takes the user to it. */
export const WhatsNew: React.FC<{
  releases: Release[];
  onDone: () => void;
  onShowMe: (route: string) => void;
}> = ({ releases, onDone, onShowMe }) => {
  const { lang } = useLang();
  const c = ONBOARDING_COPY[lang];
  const version = useAppInfo()?.version ?? null;

  const slides: DeckSlide[] = releases.flatMap((r) =>
    r.features.map((f) => ({
      key: f.key,
      art: f.art,
      ...c.releases[f.key],
      action: { label: c.controls.showMe, onClick: () => onShowMe(f.route) },
    })),
  );

  return (
    <SlideDeck
      slides={slides}
      eyebrow={version ? c.controls.whatsNewIn(version) : c.controls.whatsNew}
      finishLabel={c.controls.done}
      onFinish={onDone}
      onSkip={onDone}
    />
  );
};
