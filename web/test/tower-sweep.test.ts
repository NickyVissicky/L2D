/**
 * Tower-sweep regression test — the property, not the constant.
 *
 * This is the REAL sweep the earlier `bp >= 919` static check was a snapshot
 * of. It drives a headless Chrome over CDP against the LIVE dev server
 * (default http://127.0.0.1:3000, override L2D_APP_ORIGIN), sweeping viewport
 * widths 760→1300 in steps of 10. At every width:
 *
 *   - if the right-rail tower is visible: tower.left >= table.right (the
 *     8px-gap geometry, never overlap) AND scrollWidth <= innerWidth;
 *   - if it's dropped (narrow viewport): scrollWidth <= innerWidth still.
 *
 * This is the assertion that survives a future font/date/clan-name change
 * moving the clean-fit boundary past 920 — where the constant check stays
 * green while the page breaks. Run as part of `npm test`.
 *
 * Requires: Chrome or Edge on disk (checked at runtime) AND the dev server
 * running (`npm run dev`). If the server is not up, this test FAILS loudly
 * with a pointer to start it — it does not skip: a skipped sweep is the
 * silent gap this test exists to close. (It drives the live server because
 * Next's dev-mode module resolution breaks under an out-of-tree distDir, so
 * a second isolated server is not viable.)
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const ORIGIN = (process.env.L2D_APP_ORIGIN ?? "http://127.0.0.1:3000").replace(/\/$/, "");
const THREAD_PATH =
  "/c/clans-and-guilds/t/roblox-infantry-unit-bst-heads-up";

function findChrome(): string {
  const candidates = [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  ];
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  throw new Error(
    "tower-sweep: no Chrome/Edge found; cannot run the live-browser sweep",
  );
}

/** Minimal CDP client over Node's native WebSocket. */
class Cdp {
  ws: WebSocket;
  private id = 0;
  private pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();

  constructor(url: string) {
    this.ws = new WebSocket(url);
  }

  async open(): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      this.ws.onopen = () => resolve();
      this.ws.onerror = (e) => reject(new Error(`CDP connect failed: ${String(e)}`));
    });
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const p = this.pending.get(msg.id)!;
        this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(`CDP ${msg.error.message}`));
        else p.resolve(msg.result);
      }
    };
  }

  send(method: string, params: Record<string, unknown> = {}): Promise<unknown> {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close(): void {
    try {
      this.ws.close();
    } catch {
      /* already closed */
    }
  }
}

test("tower geometry: no overlap and no overflow across 760→1300px (live sweep)", { timeout: 180_000 }, async () => {
  // ── the dev server must be up; fail loudly, never skip ──
  let serverUp = false;
  try {
    const res = await fetch(`${ORIGIN}${THREAD_PATH}`, { signal: AbortSignal.timeout(8000) });
    serverUp = res.ok;
  } catch {
    serverUp = false;
  }
  assert.ok(
    serverUp,
    `tower-sweep: dev server not reachable at ${ORIGIN}. Start it with "npm run dev" in web/ and re-run. (This test drives the live server on purpose — it must not silently skip.)`,
  );

  const chromePath = findChrome();
  const work = mkdtempSync(path.join(tmpdir(), "l2d-sweep-"));
  const debugPort = 9223 + Math.floor(Math.random() * 1000);
  let chrome: ReturnType<typeof spawn> | null = null;
  let cdp: Cdp | null = null;

  try {
    chrome = spawn(
      chromePath,
      [
        "--headless=new",
        "--disable-gpu",
        "--no-first-run",
        "--no-default-browser-check",
        `--remote-debugging-port=${debugPort}`,
        `--user-data-dir=${path.join(work, "chrome")}`,
        "about:blank",
      ],
      { stdio: "ignore", windowsHide: true },
    );

    // Wait for the debugger to accept connections.
    let targets: Array<{ webSocketDebuggerUrl: string }> = [];
    const deadline = Date.now() + 30_000;
    while (Date.now() < deadline) {
      try {
        const r = await fetch(`http://127.0.0.1:${debugPort}/json/list`, { signal: AbortSignal.timeout(3000) });
        targets = (await r.json()) as Array<{ webSocketDebuggerUrl: string }>;
        if (targets.length > 0) break;
      } catch {
        /* chrome not ready */
      }
      await new Promise((r) => setTimeout(r, 500));
    }
    assert.ok(targets.length > 0, "Chrome CDP target did not appear");
    cdp = new Cdp(targets[0].webSocketDebuggerUrl);
    await cdp.open();

    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Page.navigate", { url: `${ORIGIN}${THREAD_PATH}` });

    // Let the page (and its ad queries) settle after navigation.
    await new Promise((r) => setTimeout(r, 2500));

    const evalExpr = `(() => {
      const tower = document.querySelector('.thread-tower');
      const table = document.querySelector('.tableBorder');
      const sw = document.documentElement.scrollWidth;
      const iw = window.innerWidth;
      if (!tower) return { hidden: true, sw, iw, overflow: sw > iw };
      const disp = getComputedStyle(tower).display;
      if (disp === 'none') return { hidden: true, sw, iw, overflow: sw > iw };
      const tl = tower.getBoundingClientRect().left;
      const tr = table ? table.getBoundingClientRect().right : 0;
      return { hidden: false, sw, iw, overflow: sw > iw, overlap: tl < tr, gap: Math.round(tl - tr) };
    })()`;

    const failures: string[] = [];
    let visible = 0;
    let dropped = 0;

    for (let w = 760; w <= 1300; w += 10) {
      await cdp.send("Emulation.setDeviceMetricsOverride", {
        width: w,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await new Promise((r) => setTimeout(r, 150));

      const res = (await cdp.send("Runtime.evaluate", {
        expression: evalExpr,
        returnByValue: true,
      })) as { result?: { value?: { hidden?: boolean; sw?: number; iw?: number; overflow?: boolean; overlap?: boolean; gap?: number } } };
      const v = res.result?.value ?? {};
      if (v.hidden) dropped += 1;
      else visible += 1;

      if (v.overflow) {
        failures.push(`width ${w}: scrollWidth ${v.sw} > innerWidth ${v.iw}`);
      }
      if (!v.hidden && v.overlap) {
        failures.push(`width ${w}: tower overlaps table (gap ${v.gap}px)`);
      }
    }

    assert.deepEqual(failures, [], `sweep failures:\n${failures.join("\n")}`);
    assert.ok(visible > 0, `sweep saw no visible tower (visible=${visible}, dropped=${dropped})`);
    assert.ok(dropped > 0, `sweep never dropped the tower (visible=${visible}, dropped=${dropped})`);
  } finally {
    cdp?.close();
    if (chrome?.pid) {
      spawnSync("taskkill", ["/pid", String(chrome.pid), "/T", "/F"], { stdio: "ignore" });
    }
    await new Promise((r) => setTimeout(r, 800));
    rmSync(work, { recursive: true, force: true });
  }
});
