import type { Metadata } from "next";
import { cookies } from "next/headers";
import "./globals.css";
import { SESSION_COOKIE, resolveAuthor } from "@/lib/auth";
import { listActiveAds } from "@/lib/ads";

export const metadata: Metadata = {
  title: "Forums — Project L2D",
  description:
    "A faithful 2012-era Clans & Guilds forum, backed by PostgreSQL.",
};

export const dynamic = "force-dynamic";

const NAV = [
  { href: "/", label: "My ROBLOX" },
  { href: "/", label: "Games" },
  { href: "/", label: "Catalog" },
  { href: "/", label: "People" },
  { href: "/", label: "Build" },
  { href: "/", label: "Builders Club" },
  { href: "/", label: "Contests" },
  { href: "/c/clans-and-guilds", label: "Forum", current: true },
  { href: "/", label: "Blog" },
  { href: "/", label: "Help" },
];

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const user = await resolveAuthor(
    (await cookies()).get(SESSION_COOKIE)?.value ?? null,
  );
  const ads = await listActiveAds();

  return (
    <html lang="en">
      <body>
        {/* 2012 banner: logo + sign up / sign in */}
        <div id="Banner">
          <div className="BannerCenterContainer">
            <span className="btn-logo" aria-hidden="true">
              L2D
            </span>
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
                  <span className="header-or">or</span>
                  <a className="header-link" href="/api/auth/roblox">
                    Sign In
                  </a>
                </>
              )}
            </div>
          </div>
        </div>

        {/* 2012 nav bar */}
        <div id="Nav" className="Navigation">
          <ul className="nav-list">
            {NAV.map((item) => (
              <li key={item.label}>
                <a
                  href={item.href}
                  className={item.current ? "nav-link current" : "nav-link"}
                  title={item.label}
                >
                  {item.current ? <h1>{item.label}</h1> : item.label}
                </a>
              </li>
            ))}
          </ul>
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
