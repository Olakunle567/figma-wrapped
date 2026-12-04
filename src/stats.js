// Turn raw Figma data into Wrapped stats. Pure functions — no network.
const Stats = (() => {
  const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const top = (map, n) => [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
  const inc = (m, k, by = 1) => m.set(k, (m.get(k) || 0) + by);

  function longestStreak(daySet, year) {
    let best = 0, cur = 0, bestEnd = null;
    for (let d = new Date(year, 0, 1); d.getFullYear() === year; d.setDate(d.getDate() + 1)) {
      if (daySet.has(dayKey(d))) { cur++; if (cur > best) { best = cur; bestEnd = new Date(d); } }
      else cur = 0;
    }
    return { days: best, end: bestEnd };
  }

  // Walk a document tree, collecting node types, solid fill colors and fonts.
  function scanTree(doc, acc) {
    const stack = [doc];
    while (stack.length) {
      const n = stack.pop();
      inc(acc.types, n.type);
      for (const f of n.fills || []) {
        if (f.type === "SOLID" && f.visible !== false && f.color) {
          const { r, g, b } = f.color;
          const hex = "#" + [r, g, b].map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("").toUpperCase();
          inc(acc.colors, hex);
        }
      }
      if (n.type === "TEXT" && n.style?.fontFamily) inc(acc.fonts, n.style.fontFamily);
      if (n.children) stack.push(...n.children);
    }
  }

  // input: { me, year, files:[{key,name,project,versions,comments}], trees:[document] }
  function compute({ me, year, files, trees = [] }) {
    const start = new Date(year, 0, 1), end = new Date(year + 1, 0, 1);
    const inYear = (t) => { const d = new Date(t); return d >= start && d < end; };
    const isMe = (u) => u && (u.id === me.id || (me.handle && u.handle === me.handle));

    const hours = new Array(24).fill(0), months = new Array(12).fill(0), weekdays = new Array(7).fill(0);
    const days = new Set(), perDay = new Map(), fileVersions = new Map(), collaborators = new Map(), projects = new Map();
    let versions = 0, named = 0, commentsMade = 0, commentsGot = 0, resolved = 0, filesTouched = 0, lateNight = 0;

    for (const f of files) {
      let touched = false;
      for (const v of f.versions || []) {
        if (!inYear(v.created_at)) continue;
        if (!isMe(v.user)) { if (v.user?.handle) inc(collaborators, v.user.handle, 0.5); continue; }
        const d = new Date(v.created_at);
        versions++; touched = true;
        if (v.label) named++;
        hours[d.getHours()]++; months[d.getMonth()]++; weekdays[d.getDay()]++;
        if (d.getHours() < 5) lateNight++;
        days.add(dayKey(d)); inc(perDay, d.toDateString());
        inc(fileVersions, f.name); inc(projects, f.project || "Drafts");
      }
      const byId = new Map((f.comments || []).map((c) => [c.id, c]));
      for (const c of f.comments || []) {
        if (!inYear(c.created_at)) continue;
        if (isMe(c.user)) {
          commentsMade++; touched = true;
          if (c.resolved_at) resolved++;
          const parent = byId.get(c.parent_id);
          if (parent && !isMe(parent.user)) inc(collaborators, parent.user.handle);
        } else {
          const parent = byId.get(c.parent_id);
          if (!c.parent_id || (parent && isMe(parent.user))) commentsGot++;
          if (c.user?.handle) inc(collaborators, c.user.handle);
        }
      }
      if (touched) filesTouched++;
    }

    const acc = { types: new Map(), colors: new Map(), fonts: new Map() };
    trees.forEach((t) => t && scanTree(t, acc));
    const ignore = new Set(["#FFFFFF", "#000000"]);
    const colors = top(new Map([...acc.colors].filter(([k]) => !ignore.has(k))), 8);

    const peakHour = hours.indexOf(Math.max(...hours));
    const peakMonth = months.indexOf(Math.max(...months));
    const peakWeekday = weekdays.indexOf(Math.max(...weekdays));
    const busiestDay = top(perDay, 1)[0];
    const streak = longestStreak(days, year);
    const components = (acc.types.get("COMPONENT") || 0) + (acc.types.get("COMPONENT_SET") || 0);

    const s = {
      name: me.handle || "Designer", year, versions, named, filesTouched, activeDays: days.size,
      commentsMade, commentsGot, resolved, lateNight,
      hours, months, peakHour, peakMonth: MONTHS[peakMonth], peakWeekday: DAYS[peakWeekday],
      busiestDay: busiestDay ? { date: busiestDay[0], count: busiestDay[1] } : null,
      streak, topFiles: top(fileVersions, 5), topProjects: top(projects, 3),
      collaborators: top(collaborators, 5).map(([h, n]) => [h, Math.round(n)]),
      colors, fonts: top(acc.fonts, 3),
      frames: acc.types.get("FRAME") || 0, components, textLayers: acc.types.get("TEXT") || 0,
      scanned: trees.length,
    };
    s.persona = persona(s);
    return s;
  }

  function persona(s) {
    const night = s.hours.slice(0, 5).reduce((a, b) => a + b, 0) + s.hours.slice(22).reduce((a, b) => a + b, 0);
    const total = s.versions || 1;
    if (night / total > 0.25) return ["The Midnight Pixel-Pusher", "Your best ideas show up after dark."];
    if (s.components > 40) return ["The Component Architect", "You don't design screens. You design systems."];
    if (s.commentsMade > s.versions) return ["The Critique Captain", "You make everyone's work better."];
    if (s.streak.days >= 14) return ["The Unstoppable Streaker", "Consistency is your superpower."];
    if (s.topFiles[0] && s.topFiles[0][1] / total > 0.4) return ["The Perfectionist", "One file. Endless iterations."];
    if (s.filesTouched > 40) return ["The Explorer", "So many files, so many worlds."];
    return ["The Steady Maker", "Showing up and shipping, all year long."];
  }

  return { compute, MONTHS };
})();
