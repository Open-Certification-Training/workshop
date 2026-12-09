"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function Refresh({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!enabled) return;
    const t = setInterval(() => {
      if (!document.hidden) router.refresh();
    }, 6000);
    return () => clearInterval(t);
  }, [enabled, router]);
  return null;
}
