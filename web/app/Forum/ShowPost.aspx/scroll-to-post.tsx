"use client";

import { useEffect } from "react";

export function ScrollToPost({ id }: { id: string }) {
  useEffect(() => {
    if (!window.location.hash) {
      document.getElementById(id)?.scrollIntoView({ block: "start" });
    }
  }, [id]);
  return null;
}
