/** One-off cleanups of data left by older versions. Safe to run on every install or update. */
export async function runMigrations(): Promise<void> {
  // 0.2 cached full visual descriptions under "v2:<video>"; only timestamps are kept now.
  const everything = await chrome.storage.local.get(null);
  const stale = Object.keys(everything).filter(key => key.startsWith("v2:"));
  if (stale.length) await chrome.storage.local.remove(stale);
}
