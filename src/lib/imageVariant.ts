/**
 * Pick a smaller upstream variant of a thumbnail when the host supports width-based URLs.
 *
 * The /api/img proxy used to relay full-size originals (a single Blogger image was 733 KB, Wikimedia
 * thumbnails 280-415 KB) even for 96 px filmstrip tiles. Hosts that encode size in the URL can be
 * asked for the right size for free; everything else is returned untouched.
 */

/** Standard thumbnail widths Wikimedia generates on demand. */
const WIKIMEDIA_WIDTHS = [250, 330, 500, 960, 1280, 1920] as const;

export function clampImageWidth(w: number): number {
  if (!Number.isFinite(w)) return 0;
  return Math.min(1920, Math.max(0, Math.round(w)));
}

export function supportsWidthResize(rawUrl: string): boolean {
  let u: URL;
  try {
    u = new URL(rawUrl);
  } catch {
    return false;
  }
  const host = u.hostname.toLowerCase();
  return (
    host === "thumb.wikimedia.org" ||
    host === "upload.wikimedia.org" ||
    host === "blogger.googleusercontent.com" ||
    host.endsWith(".bp.blogspot.com") ||
    host.endsWith("googleusercontent.com")
  );
}

export function rewriteImageForWidth(rawUrl: string, requestedWidth: number): string {
  const width = clampImageWidth(requestedWidth);
  if (!width) return rawUrl;
  let u: URL;
  try {
    u = new URL(rawUrl);
  } catch {
    return rawUrl;
  }
  const host = u.hostname.toLowerCase();

  // Wikimedia:
  //  1) .../thumb/a/ab/File.jpg/960px-File.jpg -> nearest standard width >= requested
  //  2) .../wikipedia/commons/a/ab/File.jpg    -> .../wikipedia/commons/thumb/a/ab/File.jpg/<w>px-File.jpg
  if (host === "thumb.wikimedia.org" || host === "upload.wikimedia.org") {
    const target = WIKIMEDIA_WIDTHS.find((s) => s >= width) ?? WIKIMEDIA_WIDTHS[WIKIMEDIA_WIDTHS.length - 1]!;
    const m = u.pathname.match(/\/(\d+)px-([^/]+)$/);
    if (m) {
      const current = Number(m[1]);
      if (target < current) {
        u.pathname = u.pathname.replace(/\/\d+px-([^/]+)$/, `/${target}px-$1`);
        return u.toString();
      }
      return rawUrl;
    }
    const direct = u.pathname.match(/^\/wikipedia\/([^/]+)\/([0-9a-f]\/[0-9a-f]{2})\/([^/]+\.(?:jpe?g|png|webp))$/i);
    if (direct && target < 1920) {
      const [, project, shard, file] = direct;
      u.hostname = "upload.wikimedia.org";
      u.pathname = `/wikipedia/${project}/thumb/${shard}/${file}/${target}px-${file}`;
      return u.toString();
    }
    return rawUrl;
  }

  // Blogger / Google user content: .../s1600/File.jpg  or  ...=s1600
  if (host === "blogger.googleusercontent.com" || host.endsWith(".bp.blogspot.com") || host.endsWith("googleusercontent.com")) {
    const pathSize = u.pathname.match(/\/s(\d{2,4})(-[a-z]+)?\//);
    if (pathSize) {
      const current = Number(pathSize[1]);
      if (width < current) {
        u.pathname = u.pathname.replace(/\/s\d{2,4}(-[a-z]+)?\//, `/s${width}$1/`);
        return u.toString();
      }
      return rawUrl;
    }
    const eq = rawUrl.match(/=s(\d{2,4})(-[a-z0-9-]+)?$/);
    if (eq && width < Number(eq[1])) {
      return rawUrl.replace(/=s\d{2,4}(-[a-z0-9-]+)?$/, `=s${width}$1`);
    }
  }
  return rawUrl;
}
