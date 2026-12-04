/**
 * Player-made clan ads (2012 userads style).
 *
 * A signed-in user submits a 728×90 leaderboard image for their clan; the ad
 * sits in `pending` until an operator approves it (manual, in the DB). Only
 * `active` ads render in the layout's leaderboard slot. This mirrors the 2012
 * "player ads" system the capture shows (the 828×90 iframe slot).
 */
import { getDb } from "./db";

export type Ad = {
  id: number;
  ownerSub: string;
  clan: string;
  title: string;
  targetUrl: string;
  imageSrc: string;
  format: "leaderboard" | "tower";
  status: string;
};

type AdRow = {
  id: number;
  owner_sub: string;
  clan: string;
  title: string;
  target_url: string;
  image_src: string;
  format: string;
  status: string;
};

function toAd(r: AdRow): Ad {
  return {
    id: r.id,
    ownerSub: r.owner_sub,
    clan: r.clan,
    title: r.title,
    targetUrl: r.target_url,
    imageSrc: r.image_src,
    format: r.format === "tower" ? "tower" : "leaderboard",
    status: r.status,
  };
}

/** Active leaderboard (728×90) ads for the layout slot, newest first. */
export async function listActiveAds(): Promise<Ad[]> {
  const db = await getDb();
  const result = await db.query<AdRow>(
    `select id, owner_sub, clan, title, target_url, image_src, format, status
       from ads
      where status = 'active' and format = 'leaderboard'
      order by created_at desc
      limit 3`,
  );
  return result.rows.map(toAd);
}

/**
 * Active tower (160×600) ad for the thread page's right rail. 2012 userads
 * offered both sizes; the format column keeps each creative in its own slot.
 */
export async function listTowerAd(): Promise<Ad | null> {
  const db = await getDb();
  const result = await db.query<AdRow>(
    `select id, owner_sub, clan, title, target_url, image_src, format, status
       from ads
      where status = 'active' and format = 'tower'
      order by created_at desc
      limit 1`,
  );
  const r = result.rows[0];
  return r ? toAd(r) : null;
}

/**
 * Submit a new clan ad. Owner is taken from the authenticated user (never the
 * client). New ads start `pending` — only active ones render. `format` must
 * be one of the two 2012 userads sizes: 'leaderboard' (728×90) or 'tower'
 * (160×600).
 */
export async function submitAd(input: {
  ownerSub: string;
  clan: string;
  title: string;
  targetUrl: string;
  imageSrc: string;
  format: "leaderboard" | "tower";
}): Promise<number> {
  const db = await getDb();
  const result = await db.query<{ id: number }>(
    `insert into ads (owner_sub, clan, title, target_url, image_src, format, status)
     values ($1, $2, $3, $4, $5, $6, 'pending')
     returning id`,
    [
      input.ownerSub,
      input.clan,
      input.title,
      input.targetUrl,
      input.imageSrc,
      input.format,
    ],
  );
  return result.rows[0].id;
}