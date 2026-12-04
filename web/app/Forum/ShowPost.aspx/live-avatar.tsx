"use client";

import { useState } from "react";

export function LiveAvatar({ src, name, initials }: { src: string; name: string; initials: string }) {
  const [failed, setFailed] = useState(false);
  return failed ? <span className="avatar-box" aria-hidden="true">{initials}</span> : (
    <img src={src} alt={`${name}'s avatar`} className="avatar-img" width={100} height={100}
      onError={() => setFailed(true)} />
  );
}
