/**
 * The library's bytes, read from the private GitLab projects they were moved to.
 *
 * Every file in `resource_files` used to be a GitHub release asset
 * (`storage_path = gh:<asset id>`). The 11,192 files of the library now live in
 * two private GitLab projects as Git LFS objects, at
 * `<resource_id>/<file id>__<file name>`. The row already carries all three
 * parts, so the object is found without a lookup table: a file is in exactly one
 * of the two projects, and a 404 in the first is an answer, not an error.
 *
 * Nothing here is allowed to break a download. A missing project, a refused
 * token, a pointer that is not a pointer, a batch that answers nothing: every
 * one of those returns null, and the caller falls back to the GitHub path that
 * has always served these files. A row with no GitLab copy keeps working.
 *
 * The token stays in the worker. It is never put in a URL the browser sees, and
 * the object is fetched by the worker and streamed, so the client only ever
 * talks to us.
 */

export type GitlabTarget = {
  /** `resource_files.resource_id`, the directory inside the project. */
  resourceId: string;
  /** `resource_files.id`, the prefix of the file name. */
  fileId: string;
  /** `resource_files.name`, the rest of the file name. */
  name: string;
};

type Project = { id: string; lfs: string };

/** The configured projects, or [] when the feature is not set up yet. */
function projects(): Project[] {
  const raw = process.env["GITLAB_PROJECTS"] || "";
  const out: Project[] = [];
  for (const entry of raw.split(",")) {
    const [id, lfs] = entry.split("=");
    if (id && lfs) out.push({ id: id.trim(), lfs: lfs.trim().replace(/\/+$/, "") });
  }
  return out;
}

function token(): string {
  return process.env["GITLAB_TOKEN"] || "";
}

/** True when both a token and at least one project are configured. */
export function gitlabConfigured(): boolean {
  return Boolean(token()) && projects().length > 0;
}

/** The repo path of one file, exactly as it was written when the library moved. */
export function gitlabPath(t: GitlabTarget): string {
  const name = String(t.name || "download").replace(/\//g, "_");
  return `${t.resourceId}/${t.fileId}__${name}`;
}

type Pointer = { oid: string; size: number };

/** Parse an LFS pointer; null when the bytes are the file itself. */
function parsePointer(text: string): Pointer | null {
  if (!text.startsWith("version https://git-lfs")) return null;
  let oid = "";
  let size = 0;
  for (const line of text.split("\n")) {
    if (line.startsWith("oid sha256:")) oid = line.slice(11).trim();
    else if (line.startsWith("size ")) size = Number(line.slice(5).trim());
  }
  if (!/^[0-9a-f]{64}$/i.test(oid) || !(size > 0)) return null;
  return { oid, size };
}

function disposition(name: string): string {
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_") || "download";
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

/** The pointer file, or null when this project does not have this path. */
async function readPointer(project: Project, path: string): Promise<{ pointer: Pointer | null; raw: Response } | null> {
  const url =
    `https://gitlab.com/api/v4/projects/${project.id}/repository/files/` +
    `${encodeURIComponent(path)}/raw?ref=main`;
  const res = await fetch(url, {
    headers: { "PRIVATE-TOKEN": token(), "user-agent": "vektario-worker" },
  });
  if (!res.ok) return null;
  // Never consume the Response we may need to stream as a plain blob. The
  // raw endpoint can return a chunked response without a content-length.
  const n = Number(res.headers.get('content-length') || 0);
  if (n > 2048 || !res.body) return { pointer: null, raw: res };
  const reader = res.clone().body?.getReader();
  if (!reader) return { pointer: null, raw: res };
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  try {
    while (bytes <= 2048) {
      const { done, value } = await reader.read();
      if (done) { text += decoder.decode(); return { pointer: parsePointer(text), raw: res }; }
      bytes += value.byteLength;
      if (bytes > 2048) break;
      text += decoder.decode(value, { stream: true });
      if (text.length >= 23 && !text.startsWith('version https://git-lfs')) break;
    }
  } finally {
    // Do not await tee cancellation: the other branch is intentionally unread.
    void reader.cancel().catch(() => {});
  }
  return { pointer: null, raw: res };
}

/** Ask LFS for the object behind one pointer. */
async function objectHref(
  project: Project,
  pointer: Pointer,
): Promise<{ href: string; headers: Record<string, string> } | null> {
  const basic = btoa(`oauth2:${token()}`);
  const res = await fetch(`${project.lfs}/info/lfs/objects/batch`, {
    method: "POST",
    headers: {
      authorization: `Basic ${basic}`,
      accept: "application/vnd.git-lfs+json",
      "content-type": "application/vnd.git-lfs+json",
      "user-agent": "vektario-worker",
    },
    body: JSON.stringify({
      operation: "download",
      transfers: ["basic"],
      objects: [{ oid: pointer.oid, size: pointer.size }],
    }),
  });
  if (!res.ok) return null;
  const body = (await res.json().catch(() => null)) as
    | { objects?: { actions?: { download?: { href?: string; header?: Record<string, string> } } }[] }
    | null;
  const action = body?.objects?.[0]?.actions?.download;
  if (!action?.href) return null;
  // The signed href needs the same credentials that asked for it: without them
  // GitLab answers 401 and the download would fall back for no good reason.
  return { href: action.href, headers: { ...(action.header || {}), authorization: `Basic ${basic}` } };
}

/**
 * The file from GitLab, or null to let the caller use the GitHub path.
 *
 * The declared length comes from the pointer, which is the length of the object
 * itself, so a wrong number in our own table can never truncate a download.
 */
export async function gitlabDownload(t: GitlabTarget, expected?: { sha256: string; size: number }): Promise<Response | null> {
  if (!gitlabConfigured() || !t.resourceId || !t.fileId) return null;
  const path = gitlabPath(t);

  for (const project of projects()) {
    try {
      const found = await readPointer(project, path);
      if (!found) continue;

      const headers = new Headers();
      headers.set("content-type", "application/octet-stream");
      headers.set("content-disposition", disposition(t.name));
      headers.set("cache-control", "private, no-store");
      headers.set("x-robots-tag", "noindex");
      headers.set("x-vk-source", "gitlab");

      // Not a pointer: the project stores the bytes directly, which is what a
      // small file looks like after a plain commit. Stream it as it is.
      if (!found.pointer) {
        const bytes = await found.raw.arrayBuffer();
        if (expected) {
          if (bytes.byteLength !== expected.size) continue;
          const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
          if (Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('') !== expected.sha256) continue;
        }
        headers.set("content-length", String(bytes.byteLength));
        return new Response(bytes, { status: 200, headers });
      }

      if (expected && (found.pointer.oid !== expected.sha256 || found.pointer.size !== expected.size)) {
        await found.raw.body?.cancel();
        continue;
      }
      await found.raw.body?.cancel();
      const target = await objectHref(project, found.pointer);
      if (!target) return null;

      const object = await fetch(target.href, {
        headers: { ...target.headers, "user-agent": "vektario-worker" },
      });
      if (!object.ok || !object.body) return null;

      headers.set("content-length", String(found.pointer.size));
      return new Response(object.body, { status: 200, headers });
    } catch {
      // A GitLab problem is never the visitor's problem: fall back to GitHub.
      return null;
    }
  }
  return null;
}
