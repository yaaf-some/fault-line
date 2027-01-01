// Waits until the live site serves release.json for the expected commit.
const { SITE_URL, SHA } = process.env;
const deadline = Date.now() + 10 * 60 * 1000;

while (Date.now() < deadline) {
  try {
    const response = await fetch(`${SITE_URL}release.json?t=${Date.now()}`, {
      cache: "no-store",
    });
    if (response.ok && (await response.json()).sha === SHA) process.exit(0);
  } catch {
    // The site may not answer for a moment while it updates.
  }
  await new Promise((resolve) => setTimeout(resolve, 10_000));
}
console.error(`::error::The site did not show ${SHA} within 10 minutes`);
process.exit(1);
