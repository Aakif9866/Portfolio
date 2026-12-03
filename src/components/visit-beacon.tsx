"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * Counts one page view per real navigation (link prefetches never mount a page). Sent from the
 * browser so public pages need no server step; bots and no-JS visits aren't counted.
 */
export function VisitBeacon() {
  const pathname = usePathname();
  useEffect(() => {
    if (pathname.startsWith("/admin") || pathname === "/login") return;
    navigator.sendBeacon?.("/api/visit");
  }, [pathname]);
  return null;
}
