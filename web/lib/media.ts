/**
 * Post → avatar/overlay mapping, parsed from the capture HTML's OWN src
 * attributes (NOT positional — browser save-order numbering is what makes
 * Avatar(14) appear twice). This is the authoritative fixture: for each
 * archived postId, which real 2012 image files exist on disk and should be
 * rendered. A null means "no real artifact for this post" → render the honest
 * initials placeholder, never an invented assignment.
 *
 * Coverage (from reference/2012-archive/img, all verified PNGs):
 * - avatars on disk: 100×100 Avatar(1,2,3,7,8).ashx
 * - BC overlays on disk: 66×19 BCOverlay(1,2,3,6,7).ashx (BC8 is 1×1 → not a
 *   visible badge, so BCOverlay(8) posts get no badge, matching the capture).
 */

const AVATAR_FILES = new Set([1, 2, 3, 7, 8]);
const OVERLAY_FILES = new Set([1, 2, 3, 6, 7]);

// postId -> (avatarIndex|null, overlayIndex|null) as parsed from the capture.
export const POST_MEDIA: Record<string, { avatar: number | null; overlay: number | null }> = {
  "75633686": { avatar: null, overlay: null }, // unnumbered in capture
  "75633715": { avatar: 1, overlay: 1 },
  "75633748": { avatar: 2, overlay: 2 },
  "75633798": { avatar: 3, overlay: 3 },
  "75633826": { avatar: null, overlay: null }, // unnumbered
  "75633947": { avatar: 4, overlay: 4 }, // no file on disk
  "75634212": { avatar: 5, overlay: 5 }, // no file
  "75634267": { avatar: 6, overlay: 6 }, // overlay 6 IS on disk
  "75647320": { avatar: 7, overlay: 7 },
  "75647345": { avatar: 8, overlay: 8 }, // overlay 8 is 1×1 → no badge
  "75648156": { avatar: 9, overlay: 9 }, // no file
  "75649615": { avatar: 10, overlay: 10 }, // no file
  "75653278": { avatar: 11, overlay: 11 }, // no file
  "75662027": { avatar: 12, overlay: 12 }, // no file
  "75662521": { avatar: null, overlay: null }, // unnumbered
  "75663285": { avatar: 13, overlay: 13 }, // no file
  "75663315": { avatar: null, overlay: null }, // unnumbered
  "75664429": { avatar: 14, overlay: 14 }, // no file (Avatar14 shared w/ next)
  "75664522": { avatar: 14, overlay: 14 }, // Avatar(14) duplicate — shared file
  "75664972": { avatar: 15, overlay: 15 }, // no file
  "75665402": { avatar: 16, overlay: 16 }, // no file
  "75671372": { avatar: 17, overlay: 17 }, // no file
  "75676853": { avatar: null, overlay: null }, // unnumbered
  "75677032": { avatar: 18, overlay: 18 }, // no file
  "75681992": { avatar: 19, overlay: 19 }, // no file
};

export type PostMedia = { avatarSrc: string | null; overlaySrc: string | null };

/** Resolve a post's real media (or null) from the fixture + on-disk files. */
export function postMedia(postId: number | null): PostMedia {
  const key = postId != null ? String(postId) : "";
  const entry = POST_MEDIA[key] ?? { avatar: null, overlay: null };

  let avatarSrc: string | null = null;
  if (entry.avatar != null && AVATAR_FILES.has(entry.avatar)) {
    avatarSrc = `/img/avatars/avatar${entry.avatar}.png`;
  }

  // Real 66×19 badge only; a 1×1 overlay renders as nothing, matching the
  // original (capture posts without a visible BC badge get none).
  let overlaySrc: string | null = null;
  if (entry.overlay != null && OVERLAY_FILES.has(entry.overlay)) {
    overlaySrc = `/img/avatars/bc${entry.overlay}.png`;
  }

  return { avatarSrc, overlaySrc };
}