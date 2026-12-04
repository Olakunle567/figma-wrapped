(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmt = (n) => Number(n).toLocaleString();
  const hourLabel = (h) => `${h % 12 || 12}${h < 12 ? "am" : "pm"}`;

  $("year").value = new Date().getFullYear() - (new Date().getMonth() < 10 ? 1 : 0); // Nov+ = this year
  try { const t = localStorage.getItem("fw_token"); if (t) { $("token").value = t; $("remember").checked = true; } $("teams").value = localStorage.getItem("fw_teams") || ""; } catch {}

  function progress(frac, msg) { $("progress").hidden = false; $("progress").querySelector("i").style.width = Math.round(frac * 100) + "%"; $("status").textContent = msg; }
  function fail(msg) { $("error").hidden = false; $("error").textContent = msg; $("progress").hidden = true; setBusy(false); }
  function setBusy(b) { document.querySelectorAll("#form button").forEach((x) => (x.disabled = b)); }

  async function collect(token, teamIds, year, deep) {
    const api = Figma.client(token);
    const since = new Date(year, 0, 1);
    progress(0.02, "Checking your token…");
    const me = await api.me();

    progress(0.05, "Finding projects…");
    const projects = (await Promise.all(teamIds.map((t) => api.projects(t).catch((e) => { throw new Error(`Team ${t}: ${e.message}`); })))).flat();
    const fileLists = await Figma.pool(projects, 4, (p) => api.files(p.id).then((fs) => fs.map((f) => ({ ...f, project: p.name }))));
    const files = fileLists.filter(Array.isArray).flat().filter((f) => !f.last_modified || new Date(f.last_modified) >= since);
    if (!files.length) throw new Error("No files modified in that year were found for those teams.");

    let done = 0;
    const enriched = await Figma.pool(files, 4, async (f) => {
      const [versions, comments] = await Promise.all([api.versions(f.key, since).catch(() => []), api.comments(f.key).catch(() => [])]);
      progress(0.08 + 0.72 * (++done / files.length), `Reading history… ${done}/${files.length} files`);
      return { key: f.key, name: f.name, project: f.project, versions, comments };
    });

    let trees = [];
    if (deep) {
      const mineCount = (f) => (f.versions || []).filter((v) => v.user?.id === me.id && new Date(v.created_at) >= since).length;
      const topFiles = enriched.filter((f) => !f.error).sort((a, b) => mineCount(b) - mineCount(a)).slice(0, 5);
      let d = 0;
      trees = await Figma.pool(topFiles, 2, async (f) => {
        const r = await api.file(f.key);
        progress(0.8 + 0.18 * (++d / topFiles.length), `Scanning colors & fonts… ${d}/${topFiles.length}`);
        return r.document;
      });
      trees = trees.filter((t) => t && !t.error);
    }
    return { me, year, files: enriched.filter((f) => !f.error), trees };
  }

  // ---------- cards ----------
  function cards(s) {
    const brand = `<div class="brand">Figma Wrapped · ${s.year}</div>`;
    const list = [];
    list.push(`<div class="k">Hey ${esc(s.name)}</div><div class="mid">This was your ${s.year} in Figma.</div><p>Tap → to unwrap it.</p>`);
    list.push(`<div class="k">You saved</div><div class="big">${fmt(s.versions)}</div><div class="mid">versions</div><p>across ${fmt(s.filesTouched)} files on ${fmt(s.activeDays)} different days. ${s.named ? `${fmt(s.named)} of them you even bothered to name.` : ""}</p>`);
    if (s.streak.days > 1) list.push(`<div class="k">Longest streak</div><div class="big">${s.streak.days}</div><div class="mid">days in a row</div><p>ending ${s.streak.end.toLocaleDateString(undefined, { month: "long", day: "numeric" })}. ${s.streak.days >= 7 ? "Absolutely locked in." : "Momentum is a design tool too."}</p>`);
    const max = Math.max(...s.hours, 1);
    list.push(`<div class="k">Your design hour</div><div class="big">${hourLabel(s.peakHour)}</div><div class="bars">${s.hours.map((h, i) => `<span class="${i === s.peakHour ? "hi" : ""}" style="height:${(h / max) * 100}%"></span>`).join("")}</div><div class="axis"><span>12am</span><span>6am</span><span>12pm</span><span>6pm</span><span>11pm</span></div><p>${s.peakWeekday}s were your power day. ${s.lateNight ? `${fmt(s.lateNight)} saves happened between midnight and 5am. We see you.` : ""}</p>`);
    if (s.busiestDay) list.push(`<div class="k">Peak month</div><div class="big">${s.peakMonth}</div><p>Your single busiest day was <b>${new Date(s.busiestDay.date).toLocaleDateString(undefined, { month: "long", day: "numeric" })}</b>, with ${fmt(s.busiestDay.count)} saves. Something big was shipping.</p>`);
    if (s.topFiles.length) list.push(`<div class="k">Files you couldn't stop opening</div><ol>${s.topFiles.map(([n, c]) => `<li>${esc(n)} <small>· ${fmt(c)}</small></li>`).join("")}</ol>`);
    if (s.colors.length) list.push(`<div class="k">Your palette of the year</div><div class="swatches">${s.colors.map(([hex]) => `<div style="background:${hex};color:${lum(hex) > 0.6 ? "#000" : "#fff"}">${hex}</div>`).join("")}</div>${s.fonts[0] ? `<p>And your type of the year: <b style="font-family:'${esc(s.fonts[0][0])}',sans-serif">${esc(s.fonts[0][0])}</b>.</p>` : ""}`);
    if (s.scanned) list.push(`<div class="k">In your top files</div><div class="mid">${fmt(s.frames)} frames<br>${fmt(s.components)} components<br>${fmt(s.textLayers)} text layers</div>`);
    if (s.commentsMade || s.commentsGot) list.push(`<div class="k">Feedback loop</div><div class="big">${fmt(s.commentsMade)}</div><div class="mid">comments left</div><p>${fmt(s.commentsGot)} came your way, and ${fmt(s.resolved)} of your threads got resolved.</p>`);
    if (s.collaborators.length) list.push(`<div class="k">Your people</div><div class="mid">${esc(s.collaborators[0][0])}</div><p>was your collaborator of the year. Also in your orbit:</p><ol>${s.collaborators.slice(1).map(([h]) => `<li>${esc(h)}</li>`).join("")}</ol>`);
    list.push(`<div class="k">Your designer persona</div><div class="mid">${esc(s.persona[0])}</div><p>${esc(s.persona[1])}</p><p style="font-size:15px">${fmt(s.versions)} versions · ${s.streak.days}-day streak · peak at ${hourLabel(s.peakHour)}</p>`);
    return list.map((html, i) => `<div class="t${i % 6}" style="display:contents">${html}${brand}</div>`);
  }
  function lum(hex) { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; }

  let deck = [], idx = 0, stats = null;
  function show(i) {
    idx = Math.max(0, Math.min(deck.length - 1, i));
    const card = $("card");
    card.className = "t" + (idx % 6);
    card.innerHTML = deck[idx];
    card.style.animation = "none"; void card.offsetWidth; card.style.animation = "";
    $("ticks").innerHTML = deck.map((_, j) => `<i class="${j <= idx ? "on" : ""}"></i>`).join("");
    $("prev").disabled = idx === 0; $("next").textContent = idx === deck.length - 1 ? "↺" : "→";
  }
  function start(s) {
    stats = s; deck = cards(s);
    $("setup").hidden = true; $("story").hidden = false; show(0);
  }
  $("prev").onclick = () => show(idx - 1);
  $("next").onclick = () => show(idx === deck.length - 1 ? 0 : idx + 1);
  $("card").onclick = (e) => show(e.offsetX < e.currentTarget.clientWidth / 3 ? idx - 1 : idx + 1);
  document.addEventListener("keydown", (e) => { if ($("story").hidden) return; if (e.key === "ArrowRight") show(idx + 1); if (e.key === "ArrowLeft") show(idx - 1); });

  // Shareable summary image drawn on a canvas.
  $("share").onclick = () => {
    const s = stats, c = document.createElement("canvas"); c.width = 1080; c.height = 1920;
    const x = c.getContext("2d"), g = x.createLinearGradient(0, 0, 1080, 1920);
    g.addColorStop(0, "#a259ff"); g.addColorStop(0.5, "#1abcfe"); g.addColorStop(1, "#0acf83");
    x.fillStyle = g; x.fillRect(0, 0, 1080, 1920); x.fillStyle = "#fff";
    const t = (str, y, size, w = 700) => { x.font = `${w} ${size}px system-ui, sans-serif`; x.fillText(str, 90, y); };
    t(`MY ${s.year} IN FIGMA`, 200, 44, 600);
    t(s.persona[0], 300, 64, 800);
    const rows = [[fmt(s.versions), "versions saved"], [`${s.streak.days} days`, "longest streak"], [hourLabel(s.peakHour), "design hour"], [s.peakMonth, "peak month"], [fmt(s.commentsMade), "comments left"]];
    rows.forEach(([v, l], i) => { t(v, 520 + i * 220, 120, 800); t(l, 580 + i * 220, 40, 500); });
    s.colors.slice(0, 6).forEach(([hex], i) => { x.fillStyle = hex; x.fillRect(90 + i * 150, 1660, 120, 120); });
    x.fillStyle = "#fff"; t("Figma Wrapped", 1860, 36, 600);
    const a = document.createElement("a"); a.download = `figma-wrapped-${s.year}.png`; a.href = c.toDataURL("image/png"); a.click();
  };

  $("demo").onclick = () => { const y = Number($("year").value) || new Date().getFullYear(); start(Stats.compute(Demo.build(y))); };
  $("form").onsubmit = async (e) => {
    e.preventDefault(); $("error").hidden = true; setBusy(true);
    const token = $("token").value.trim(), year = Number($("year").value);
    const teams = $("teams").value.split(/[\s,]+/).map((t) => t.replace(/.*\/team\/(\d+).*/, "$1")).filter(Boolean);
    try { if ($("remember").checked) localStorage.setItem("fw_token", token); else localStorage.removeItem("fw_token"); localStorage.setItem("fw_teams", teams.join(", ")); } catch {}
    try {
      const data = await collect(token, teams, year, $("deep").checked);
      progress(1, "Wrapping it up…");
      start(Stats.compute(data));
    } catch (err) {
      fail(err.status === 403 ? "Figma rejected the token (403). Check it hasn't expired and has the read scopes listed above." : err.message);
    }
  };
})();
