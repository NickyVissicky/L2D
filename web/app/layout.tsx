import type { Metadata } from "next";
import { cookies } from "next/headers";
import "./globals.css";
import "./classic-2012.css";
import { SESSION_COOKIE, resolveAuthor } from "@/lib/auth";
import { listActiveAds } from "@/lib/ads";

export const metadata: Metadata = {
  title: "Forums — Project L2D",
  description:
    "A faithful 2012-era Clans & Guilds forum, backed by PostgreSQL.",
};

export const dynamic = "force-dynamic";

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const user = await resolveAuthor(
    (await cookies()).get(SESSION_COOKIE)?.value ?? null,
  );
  const ads = await listActiveAds();

  return (
    <html lang="en">
      <body data-theme="classic-2012">
        {/* 2012 banner: logo + sign up / sign in */}
        <div id="Banner">
          <div className="BannerCenterContainer">
            <a className="btn-logo" href="/" aria-label="L2D home">
              <img src="/img/l2d-logo.png" alt="L2D" width={384} height={152} />
            </a>
            <div id="SiteWideHeaderLogin" className="header-login">
              {user ? (
                <span className="menuText">
                  Signed in as <strong>{user.username}</strong>
                </span>
              ) : (
                <>
                  <a className="header-link" href="/api/auth/roblox">
                    Sign Up
                  </a>
                  {/* Explicit spaces: JSX collapses whitespace between elements,
                      so without them this renders "Sign UporSign In". */}
                  {" "}
                  <span className="header-or">or</span>{" "}
                  <a className="header-link header-login-button" href="/api/auth/roblox">
                    Login <span aria-hidden="true">▾</span>
                  </a>
                </>
              )}
            </div>
          </div>
        </div>

        {/* 2012 forum sub-nav: Home · Search · Register */}
        <div className="forum-subnav">
          <a href="/">
            <img src="/img/icon_mini_home.gif" alt="" className="mini-icon" /> Home
          </a>{" "}
          &nbsp;
          <a href="/search">
            <img src="/img/icon_mini_search.gif" alt="" className="mini-icon" /> Search
          </a>{" "}
          &nbsp;
          <a href="/api/auth/roblox">
            <img src="/img/icon_mini_register.gif" alt="" className="mini-icon" /> Register
          </a>
        </div>

        {/* 2012 player-ad leaderboard (728×90 slot) */}
        {ads.length > 0 && (
          <div id="AdvertisingLeaderboard" className="ad-leaderboard">
            <a href={ads[0].targetUrl} title={ads[0].title} className="ad-link">
              <img src={ads[0].imageSrc} alt={ads[0].title} width={728} height={90} />
            </a>
          </div>
        )}

        <div id="BodyWrapper">
          <main className="wrap">{children}</main>
        </div>
        <footer className="wrap">
          Faithful 2012-era forum. Replies are written to this server&apos;s local
          PostgreSQL (PGlite) database and are visible to every browser that opens
          this address.
        </footer>
      </body>
    </html>
  );
}
