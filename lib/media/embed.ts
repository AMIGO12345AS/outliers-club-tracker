export type VideoEmbed = {
  provider: "YouTube" | "Vimeo" | "Loom";
  embedUrl: string;
};

/**
 * Parses YouTube, Vimeo, and Loom URLs into safe, privacy-friendly embed URLs.
 * Returns null for non-video links (Notion, Zoom, PDFs, etc.).
 */
export function parseVideoEmbed(rawUrl?: string | null): VideoEmbed | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  let url: URL;
  try {
    url = new URL(rawUrl.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;

  const host = url.hostname.replace(/^www\./, "").toLowerCase();

  // YouTube (watch, youtu.be, shorts, embed)
  if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
    let id = url.searchParams.get("v");
    if (!id) {
      const match = url.pathname.match(/^\/(?:embed|shorts|live)\/([a-zA-Z0-9_-]{11})/);
      if (match) id = match[1];
    }
    if (id && /^[a-zA-Z0-9_-]{11}$/.test(id)) {
      return {
        provider: "YouTube",
        embedUrl: `https://www.youtube-nocookie.com/embed/${id}?rel=0`,
      };
    }
  }
  if (host === "youtu.be") {
    const id = url.pathname.slice(1).split("/")[0];
    if (id && /^[a-zA-Z0-9_-]{11}$/.test(id)) {
      return {
        provider: "YouTube",
        embedUrl: `https://www.youtube-nocookie.com/embed/${id}?rel=0`,
      };
    }
  }

  // Vimeo (vimeo.com/123456789 or player.vimeo.com/video/123456789)
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const match = url.pathname.match(/(?:\/video)?\/(\d{6,12})/);
    if (match) {
      return {
        provider: "Vimeo",
        embedUrl: `https://player.vimeo.com/video/${match[1]}`,
      };
    }
  }

  // Loom (loom.com/share/<id> or loom.com/embed/<id>)
  if (host === "loom.com") {
    const match = url.pathname.match(/^\/(?:share|embed)\/([a-f0-9]{16,40})/i);
    if (match) {
      return {
        provider: "Loom",
        embedUrl: `https://www.loom.com/embed/${match[1]}`,
      };
    }
  }

  return null;
}

/**
 * Wraps staff-authored HTML in a clean dark-mode document for sandboxed iframe rendering.
 * Never grants allow-same-origin, so embedded scripts cannot access parent cookies or DOM.
 */
export function buildSandboxedHtml(rawHtml: string): string {
  const trimmed = rawHtml.trim();
  if (/<!doctype\s+html|<html[\s>]/i.test(trimmed)) {
    return trimmed;
  }
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 16px;
    background: #0d1017;
    color: #f1f5f9;
    font: 14px/1.6 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  }
  a { color: #38bdf8; }
  img, video, iframe { max-width: 100%; border-radius: 6px; }
  pre, code {
    background: #161b26;
    border-radius: 4px;
    padding: 2px 6px;
    font-family: ui-monospace, SFMono-Regular, monospace;
    font-size: 0.9em;
  }
  pre { padding: 12px; overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #262e40; padding: 8px 10px; text-align: left; }
</style>
</head>
<body>${trimmed}</body>
</html>`;
}
