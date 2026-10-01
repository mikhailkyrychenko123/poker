"use client";

import { useSyncExternalStore } from "react";

function useMedia(query: string) {
  return useSyncExternalStore(
    (onChange) => {
      const media = matchMedia(query);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    () => matchMedia(query).matches,
    () => false,
  );
}

/** Phones and tablets held upright get the tall table; everything else the wide one. */
export const usePortrait = () => useMedia("(orientation: portrait) and (max-width: 1024px)");

/** A phone held sideways: the wide table fits, but everything is tiny. */
export const useSidewaysPhone = () => useMedia("(orientation: landscape) and (max-height: 500px)");
