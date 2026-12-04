#!/usr/bin/env python3
"""
L2D archive importer — parses a Wayback capture of the 2012 ROBLOX
ShowPost.aspx thread page and emits a structured seed JSON.

Parser contract (from code review):
- post IDs come ONLY from `<a name="<id>">` anchors, deduped with a set
  (each ID appears twice per post in the markup; there is no PostID= attr)
- HTML entities decoded (`&amp;` -> `&`)
- L2D is NOT deduped: derived per post as id % 100, collisions are real
- per-author join date + total post count preserved for the roster

Usage: python import_archive.py <wayback.html> [out.json]
"""
import html
import json
import re
import sys
from collections import Counter

# Each post block begins at its author cell. The author cell contains nested
# <tr> tables, so splitting on the row marker is wrong; split on the author
# cell itself instead.
AUTHOR_CELL_RE = re.compile(
    r'<td class="(?:forumRow|forumAlternate)" valign="top" style="[^"]*white-space:nowrap;"'
)

POST_ID_RE = re.compile(r'<a name="(\d{6,12})"')
AUTHOR_RE = re.compile(r'class="normalTextSmallBold"[^>]*>\s*([^<]+?)\s*<')
JOINED_RE = re.compile(r"<b>Joined:</b>\s*([^<]+?)\s*<")
TOTAL_POSTS_RE = re.compile(r"<b>Total Posts:\s*</b>\s*([^<]+?)\s*<")
TITLE_RE = re.compile(r'class="normalTextSmallBold">\s*(.*?)<a name="\d+"', re.DOTALL)
POSTED_RE = re.compile(
    r"Posted:\s*</span>\s*<span class=\"normalTextSmaller\">([^<]+?)</span>"
)
BODY_RE = re.compile(r'<span class="normalTextSmall">(.*?)</span>', re.DOTALL)

BR_RE = re.compile(r"<br\s*/?>", re.IGNORECASE)
TAG_RE = re.compile(r"<[^>]+>")


def strip_tags(text: str) -> str:
    text = BR_RE.sub("\n", text)
    text = TAG_RE.sub("", text)
    text = html.unescape(text)
    # Collapse the 3+ blank lines the original <br><br> chains produce.
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def parse(path: str) -> dict:
    with open(path, "r", encoding="utf-8", errors="replace") as fh:
        raw = fh.read()

    parts = AUTHOR_CELL_RE.split(raw)
    header, blocks = parts[0], parts[1:]

    seen_ids: set[str] = set()
    posts = []
    authors: dict[str, dict] = {}

    for block in blocks:
        ids = POST_ID_RE.findall(block)
        if not ids:
            continue
        post_id = ids[0]  # both anchors carry the same id
        if post_id in seen_ids:
            continue
        seen_ids.add(post_id)

        author = ""
        m = AUTHOR_RE.search(block)
        if m:
            author = html.unescape(m.group(1).strip())

        joined = ""
        m = JOINED_RE.search(block)
        if m:
            joined = html.unescape(m.group(1).strip())

        total = ""
        m = TOTAL_POSTS_RE.search(block)
        if m:
            total = m.group(1).strip()

        title = ""
        m = TITLE_RE.search(block)
        if m:
            title = strip_tags(m.group(1))

        posted = ""
        m = POSTED_RE.search(block)
        if m:
            posted = html.unescape(m.group(1).strip())

        body = ""
        m = BODY_RE.search(block)
        if m:
            body = strip_tags(m.group(1))

        if author:
            authors.setdefault(author, {"joined": joined, "totalPosts": total})

        posts.append(
            {
                "id": post_id,
                "l2d": f"{int(post_id) % 100:02d}",
                "author": author,
                "title": title,
                "posted": posted,
                "body": body,
            }
        )

    return {
        "source": "Wayback capture 20120816051150, ShowPost.aspx?PostID=75633686",
        "forum": "Clans & Guilds",
        "threadTitle": "Roblox Infantry Unit: BST Heads-up",
        "authors": authors,
        "posts": posts,
    }


def main() -> None:
    if len(sys.argv) < 2:
        print("usage: import_archive.py <wayback.html> [out.json]")
        sys.exit(2)
    src = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else None

    data = parse(src)
    post_ids = [p["id"] for p in data["posts"]]
    l2d = [p["l2d"] for p in data["posts"]]

    print(f"posts parsed: {len(post_ids)}")
    print(f"unique authors: {len(data['authors'])}")
    print(f"id range: {post_ids[0]} .. {post_ids[-1]}")
    print("L2D values:", ", ".join(l2d))
    collisions = {k: v for k, v in Counter(l2d).items() if v > 1}
    print("colliding L2D:", collisions if collisions else "none")
    print("posts with empty body:", sum(1 for p in data["posts"] if not p["body"]))
    print("posts with empty author:", sum(1 for p in data["posts"] if not p["author"]))
    print("sample body:", repr(data["posts"][0]["body"][:120]))
    print("sample author:", data["posts"][0]["author"], data["authors"].get(data["posts"][0]["author"]))

    if out:
        with open(out, "w", encoding="utf-8") as fh:
            json.dump(data, fh, indent=2, ensure_ascii=False)
        print(f"wrote {out}")


if __name__ == "__main__":
    main()
