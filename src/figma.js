// Minimal Figma REST client: rate-limit aware, concurrency-limited.
const Figma = (() => {
  const BASE = "https://api.figma.com/v1";
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function client(token) {
    async function get(path, tries = 0) {
      const res = await fetch(BASE + path, { headers: { "X-Figma-Token": token } });
      if (res.status === 429 && tries < 5) {
        const wait = Number(res.headers.get("Retry-After")) || 2 ** tries * 2;
        await sleep(Math.min(wait, 60) * 1000);
        return get(path, tries + 1);
      }
      if (!res.ok) {
        let msg = res.statusText;
        try { const j = await res.json(); msg = j.err || j.message || msg; } catch {}
        const e = new Error(`${res.status} on ${path.split("?")[0]}: ${msg}`);
        e.status = res.status;
        throw e;
      }
      return res.json();
    }

    return {
      me: () => get("/me"),
      projects: (teamId) => get(`/teams/${teamId}/projects`).then((r) => r.projects || []),
      files: (projectId) => get(`/projects/${projectId}/files`).then((r) => r.files || []),
      comments: (key) => get(`/files/${key}/comments`).then((r) => r.comments || []),
      file: (key) => get(`/files/${key}?geometry=omit`),
      // Walk version pages back until we pass `since`.
      async versions(key, since) {
        const out = [];
        let before = "";
        for (let page = 0; page < 40; page++) {
          const r = await get(`/files/${key}/versions?page_size=50${before}`);
          const vs = r.versions || [];
          out.push(...vs);
          const last = vs[vs.length - 1];
          if (!vs.length || !r.pagination?.prev_page || (last && new Date(last.created_at) < since)) break;
          before = `&before=${last.id}`;
        }
        return out;
      },
    };
  }

  // Run async fn over items with at most n in flight.
  async function pool(items, n, fn) {
    const results = new Array(items.length);
    let i = 0;
    await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        try { results[idx] = await fn(items[idx], idx); } catch (e) { results[idx] = { error: e }; }
      }
    }));
    return results;
  }

  return { client, pool };
})();
