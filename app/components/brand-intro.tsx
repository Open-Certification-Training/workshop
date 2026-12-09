"use client";
import { useEffect } from "react";

/**
 * Sets the brand_seen cookie read in app/layout.tsx, so the full project
 * name only plays its collapse on a first visit. Once the collapse ends,
 * drops the brand-intro class: its finished animation would otherwise keep
 * overriding the hover styles that open the name back up.
 */
export function BrandIntroSeen() {
  useEffect(() => {
    document.cookie = "brand_seen=1; path=/; max-age=31536000; samesite=lax";
    const brand = document.querySelector<HTMLElement>(".brand-intro");
    if (!brand) return;
    const end = () => brand.classList.remove("brand-intro");
    // Narrow screens skip the intro, so nothing will fire animationend.
    if (!matchMedia("(min-width: 881px)").matches) return end();
    const onEnd = (e: AnimationEvent) => {
      if (e.animationName === "brand-full-out") end();
    };
    brand.addEventListener("animationend", onEnd);
    return () => brand.removeEventListener("animationend", onEnd);
  }, []);
  return null;
}
