export type RobloxProfile = { joined: string | null; avatarSrc: string | null };

const joinDate = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC", day: "2-digit", month: "short", year: "numeric",
});

async function robloxJson<T>(url: string, seconds: number): Promise<T | null> {
  try {
    const response = await fetch(url, { next: { revalidate: seconds }, signal: AbortSignal.timeout(2500) });
    return response.ok ? await response.json() as T : null;
  } catch {
    return null;
  }
}

export async function getRobloxProfile(sub: string): Promise<RobloxProfile> {
  if (!/^[1-9]\d{0,19}$/.test(sub)) return { joined: null, avatarSrc: null };
  const [user, thumbnails] = await Promise.all([
    robloxJson<{ id: number; created?: string }>(`https://users.roblox.com/v1/users/${sub}`, 86400),
    robloxJson<{ data?: Array<{ targetId: number; state: string; imageUrl?: string }> }>(
      `https://thumbnails.roblox.com/v1/users/avatar?userIds=${sub}&size=100x100&format=Png&isCircular=false`, 300),
  ]);
  const date = typeof user?.id === "number" && String(user.id) === sub && typeof user.created === "string"
    ? new Date(user.created) : null;
  const joined = date && Number.isFinite(date.getTime()) ? joinDate.format(date) : null;
  const data = thumbnails?.data;
  const thumbnail = Array.isArray(data) ? data.find(row =>
    typeof row?.targetId === "number" && String(row.targetId) === sub &&
    row.state === "Completed" && typeof row.imageUrl === "string",
  ) : undefined;
  let avatarSrc: string | null = null;
  if (thumbnail?.imageUrl) {
    try {
      const url = new URL(thumbnail.imageUrl);
      if (url.protocol === "https:" && !url.port && !url.username && !url.password &&
          (url.hostname === "rbxcdn.com" || url.hostname.endsWith(".rbxcdn.com"))) avatarSrc = url.href;
    } catch { /* use the initials fallback */ }
  }
  return { joined, avatarSrc };
}
