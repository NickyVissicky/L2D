import type { Metadata } from "next";

import "./globals.css";
import "./classic-2012.css";
import { currentViewer } from "@/lib/viewer";
import { listActiveAds } from "@/lib/ads";
import { ActivityPing } from "./activity-ping";

export const metadata: Metadata = {
  title: "Forums — Project L2D",
  description:
    "A faithful 2012-era Clans & Guilds forum, backed by PostgreSQL.",
};

export const dynamic = "force-dynamic";

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const user = await currentViewer();
  const ads = await listActiveAds();

  return (
    <html lang="en">
      <body data-theme="classic-2012">
        {user && <ActivityPing />}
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
                <a className="header-link header-login-button" href="/api/auth/roblox">Log In</a>
              )}
            </div>
          </div>
        </div>

        {/* 2012 forum sub-nav */}
        <div className="forum-subnav">
          <a href="/">
            <img src="/img/icon_mini_home.gif" alt="" className="mini-icon" /> Home
          </a>{" "}
          &nbsp;
          <a href="/search">
            <img src="/img/icon_mini_search.gif" alt="" className="mini-icon" /> Search
          </a>
          {user && <form className="forum-signout" method="post" action="/api/auth/logout">
            <button type="submit">Sign Out</button>
          </form>}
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
