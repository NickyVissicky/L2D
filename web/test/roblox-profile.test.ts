import assert from "node:assert/strict";
import { test } from "node:test";
import { getRobloxProfile } from "../lib/roblox-profile.ts";

const avatar = "https://tr.rbxcdn.com/avatar.png";

test("unexpected thumbnail payloads fall back without losing the join date", async (t) => {
  let data: unknown = {};
  t.mock.method(globalThis, "fetch", async (url: string) => Response.json(
    url.startsWith("https://users.roblox.com/")
      ? { id: 123, created: "2008-10-19T01:40:46.223Z" }
      : { data },
  ));
  assert.deepEqual(await getRobloxProfile("123"), { joined: "19 Oct 2008", avatarSrc: null });
  data = [null, 12, { targetId: 123, state: "Completed", imageUrl: avatar }];
  assert.deepEqual(await getRobloxProfile("123"), { joined: "19 Oct 2008", avatarSrc: avatar });
});

test("an invalid join date does not hide a valid avatar", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: string) => Response.json(
    url.startsWith("https://users.roblox.com/")
      ? { id: 123, created: { toString: null, valueOf: null } }
      : { data: [{ targetId: 123, state: "Completed", imageUrl: avatar }] },
  ));
  assert.deepEqual(await getRobloxProfile("123"), { joined: null, avatarSrc: avatar });
});
