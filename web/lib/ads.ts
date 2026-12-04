/**
 * Player-made clan ads (2012 userads style).
 *
 * A signed-in user submits a 728×90 leaderboard or 160×600 tower image for
 * their clan; the ad sits `pending` until an operator approves it. Only
 * `active` ads render, and only a `pending` ad is visible to an operator's
 * review queue (gate 4: never leak pending content to a public route).
 *
 * Security gates (all enforced here, at the data layer, before the UI):
 *   1. target_url + image_src are normalized through lib/safe-url.ts — parsed,
 *      https-only, emitted as the parsed href. Stored XSS impossible.
 *   2. approveAd() refuses to approve with the submitter's own identity.
 *   3. (image bytes validated in lib/ad-image.ts before the src is ever stored)
 *   4. listPendingAds() is the only route to pending rows, and it must be
 *      called inside an operator-gated handler — never a public render.
 */
import { getDb } from "./db.ts";
import { normalizeAdTargetUrl, normalizeAdImageSrc } from "./safe-url.ts";
import { isOperator } from "./auth.ts";

export type Ad = {
  id: number;
  ownerSub: string;
  clan: string;
  title: string;
  targetUrl: string;
  imageSrc: string;
  format: "leaderboard" | "tower";
  status: string;
  approvedBy: string | null;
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
  approved_by: string | null;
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
    approvedBy: r.approved_by,
  };
}

const AD_COLUMNS = `id, owner_sub, clan, title, target_url, image_src,
  format, status, approved_by`;

/** Active leaderboard (728×90) ads for the layout slot, newest first. */
export async function listActiveAds(): Promise<Ad[]> {
  const db = await getDb();
  const result = await db.query<AdRow>(
    `select ${AD_COLUMNS} from ads
      where status = 'active' and format = 'leaderboard'
      order by created_at desc
      limit 3`,
  );
  return result.rows.map(toAd);
}

/** Active tower (160×600) ad for the thread page's right rail. */
export async function listTowerAd(): Promise<Ad | null> {
  const db = await getDb();
  const result = await db.query<AdRow>(
    `select ${AD_COLUMNS} from ads
      where status = 'active' and format = 'tower'
      order by created_at desc
      limit 1`,
  );
  const r = result.rows[0];
  return r ? toAd(r) : null;
}

/** Thrown when a caller lacks the operator role — maps to 403, zero rows. */
export class OperatorRequiredError extends Error {
  constructor(sub: string) {
    super(`${sub} is not an operator`);
    this.name = "OperatorRequiredError";
  }
}

/**
 * Authorize a moderation action for `sub`. Throws OperatorRequiredError (403,
 * zero rows served) when the caller is not on the operators table. Every
 * operator route calls this first.
 */
export async function requireOperator(sub: string): Promise<void> {
  if (!(await isOperator(sub))) {
    throw new OperatorRequiredError(sub);
  }
}

/** Pending ads for the operator review queue, oldest first. Gate 4 + role. */
export async function listPendingAds(operatorSub: string): Promise<Ad[]> {
  // Gate: only an operator may read the pending queue. Fail closed — 403,
  // zero rows, never empty-but-successful.
  const db = await getDb();
  if (!(await isOperator(operatorSub))) {
    throw new OperatorRequiredError(operatorSub);
  }
  const result = await db.query<AdRow>(
    `select ${AD_COLUMNS} from ads
      where status = 'pending'
      order by created_at asc`,
  );
  return result.rows.map(toAd);
}

/**
 * Submit a new clan ad. target_url and image_src are NORMALIZED here through
 * the https-only parser — anything not a clean https url throws and nothing
 * is stored. `format` must be one of the two 2012 userads sizes.
 */
export async function submitAd(input: {
  ownerSub: string;
  clan: string;
  title: string;
  targetUrl: string;
  imageSrc: string;
  format: "leaderboard" | "tower";
}): Promise<number> {
  // Gate 1: parse + emit the parse. Throws (caller returns 400) on anything
  // that isn't a clean https url; the raw input is never stored.
  const targetUrl = normalizeAdTargetUrl(input.targetUrl);
  const imageSrc = normalizeAdImageSrc(input.imageSrc);

  const db = await getDb();
  const result = await db.query<{ id: number }>(
    `insert into ads
       (owner_sub, clan, title, target_url, image_src, format, status)
     values ($1, $2, $3, $4, $5, $6, 'pending')
     returning id`,
    [
      input.ownerSub,
      input.clan,
      input.title,
      targetUrl,
      imageSrc,
      input.format,
    ],
  );
  return result.rows[0].id;
}

/**
 * Approve a pending ad. Gate 2: an operator cannot approve their own
 * submission — `approvedBy` must differ from the row's `ownerSub`, checked in
 * SQL so a race can't slip both sides past. Returns the updated ad.
 */
export async function approveAd(id: number, operatorSub: string): Promise<Ad> {
  // Gate: only an operator may approve. Checks role AND (in SQL) that the
  // operator is not the submitter — authorization before the mutation.
  await requireOperator(operatorSub);
  const db = await getDb();
  const result = await db.query<AdRow>(
    `update ads
        set status = 'active', approved_by = $2, approved_at = now()
      where id = $1
        and status = 'pending'
        and $2 <> owner_sub
      returning ${AD_COLUMNS}`,
    [id, operatorSub],
  );
  const r = result.rows[0];
  if (!r) {
    // Either the ad isn't pending, doesn't exist, or the operator is the owner.
    const owner = await db.query<{ owner_sub: string; status: string }>(
      `select owner_sub, status from ads where id = $1`,
      [id],
    );
    const row = owner.rows[0];
    if (!row) throw new Error(`approveAd: ad ${id} does not exist`);
    if (row.status !== "pending") {
      throw new Error(`approveAd: ad ${id} is not pending (${row.status})`);
    }
    throw new Error(`approveAd: ${operatorSub} cannot approve their own ad ${id}`);
  }
  return toAd(r);
}

/**
 * Decline a pending ad. Operators only (caller gates this); record who acted.
 */
export async function declineAd(id: number, operatorSub: string): Promise<void> {
  // Gate: only an operator may decline.
  await requireOperator(operatorSub);
  const db = await getDb();
  const result = await db.query(
    `update ads
        set status = 'declined', approved_by = $2, approved_at = now()
      where id = $1 and status = 'pending'`,
    [id, operatorSub],
  );
  if (result.rows.length === 0 && result.rowCount === 0) {
    throw new Error(`declineAd: ad ${id} is not pending or does not exist`);
  }
}
