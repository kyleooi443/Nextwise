"use client";

import { useEffect } from "react";

export function TouchFeedback() {
  useEffect(() => {
    if (typeof navigator.vibrate !== "function") return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const listeners = new AbortController();
    let sliderTouch: { input: HTMLInputElement; pointerId: number; needsPulse: boolean } | undefined;

    function pulseOnTap(event: MouseEvent) {
      if (!(event instanceof PointerEvent) || event.pointerType !== "touch" || reducedMotion.matches) return;
      if (!(event.target instanceof Element)) return;
      const control = event.target.closest("a[href], button, summary, label:has(input, select), select, input[type=checkbox], input[type=radio]");
      if (!control || control.closest(":disabled, [aria-disabled=true], [inert]")) return;
      navigator.vibrate(12);
    }

    function startSliderTouch(event: PointerEvent) {
      const input = event.target;
      if (event.pointerType !== "touch" || !event.isPrimary || !(input instanceof HTMLInputElement) || input.type !== "range") return;
      sliderTouch = { input, pointerId: event.pointerId, needsPulse: false };
    }

    function pulseOnSliderStep(event: Event) {
      if (!sliderTouch || event.target !== sliderTouch.input || reducedMotion.matches) return;
      sliderTouch.needsPulse = !navigator.vibrate(8);
    }

    function endSliderTouch(event: PointerEvent) {
      if (event.pointerId !== sliderTouch?.pointerId) return;
      if (event.type === "pointerup" && sliderTouch.needsPulse && !reducedMotion.matches) navigator.vibrate(8);
      sliderTouch = undefined;
    }

    const options = { capture: true, signal: listeners.signal };
    document.addEventListener("click", pulseOnTap, options);
    document.addEventListener("pointerdown", startSliderTouch, options);
    document.addEventListener("input", pulseOnSliderStep, options);
    document.addEventListener("pointerup", endSliderTouch, options);
    document.addEventListener("pointercancel", endSliderTouch, options);
    return () => listeners.abort();
  }, []);

  return null;
}
