import { cache } from "react";
import { cookies } from "next/headers";
import { resolveAuthor, SESSION_COOKIE } from "./auth";

export const currentViewer = cache(async () =>
  resolveAuthor((await cookies()).get(SESSION_COOKIE)?.value ?? null),
);
