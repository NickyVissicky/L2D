/**
 * The ONLY identity this local slice can write as.
 *
 * There is no authentication. Every reply is stamped with these values on the
 * server; any author fields sent by the browser are ignored. The UI labels the
 * session as a local demo identity so nobody mistakes it for a real account.
 */
export const DEMO_IDENTITY = {
  author: "HarborLead",
  clan: "Harbor Watch",
  initials: "HW",
  label: "Local demo identity",
} as const;
