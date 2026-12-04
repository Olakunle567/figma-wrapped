// Fake but plausible data so anyone can try the experience without a token.
const Demo = (() => {
  function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }

  function build(year) {
    const r = rng(42);
    const me = { id: "me", handle: "You" };
    const mates = ["Ada", "Tunde", "Mira", "Kenji", "Zara"].map((h, i) => ({ id: "u" + i, handle: h }));
    const names = ["Checkout redesign", "Design System v3", "Onboarding flow", "Marketing site", "Mobile app — iOS", "Icons", "Pitch deck", "Dashboard"];
    const files = names.map((name, fi) => {
      const versions = [], comments = [];
      const weight = 1 / (fi + 1);
      for (let i = 0; i < 400 * weight + 30; i++) {
        const d = new Date(year, Math.floor(r() * 12), 1 + Math.floor(r() * 28), r() < 0.2 ? Math.floor(r() * 4) : 9 + Math.floor(r() * 10), Math.floor(r() * 60));
        versions.push({ id: `${fi}-${i}`, created_at: d.toISOString(), label: r() < 0.08 ? "v" + i : "", user: r() < 0.8 ? me : mates[Math.floor(r() * 5)] });
      }
      for (let i = 0; i < 30 * weight + 5; i++) {
        const d = new Date(year, Math.floor(r() * 12), 1 + Math.floor(r() * 28), 10 + Math.floor(r() * 8));
        const mine = r() < 0.5;
        comments.push({ id: `c${fi}-${i}`, created_at: d.toISOString(), user: mine ? me : mates[Math.floor(r() * 5)], resolved_at: r() < 0.4 ? d.toISOString() : null, parent_id: i > 0 && r() < 0.5 ? `c${fi}-${i - 1}` : "" });
      }
      return { key: "k" + fi, name, project: fi < 4 ? "Product" : "Brand", versions, comments };
    });
    const palette = [[0.635, 0.349, 1], [0.102, 0.737, 0.996], [0.039, 0.812, 0.514], [1, 0.447, 0.384], [0.949, 0.306, 0.118], [0.12, 0.12, 0.16], [0.97, 0.97, 0.98], [1, 0.8, 0.2]];
    const children = [];
    for (let i = 0; i < 900; i++) {
      const [rr, g, b] = palette[Math.min(7, Math.floor(-Math.log(r()) * 2))];
      const type = ["FRAME", "TEXT", "RECTANGLE", "INSTANCE", "COMPONENT"][Math.floor(r() * 5)];
      children.push({ type, fills: [{ type: "SOLID", color: { r: rr, g, b } }], style: type === "TEXT" ? { fontFamily: r() < 0.7 ? "Inter" : r() < 0.6 ? "Space Grotesk" : "IBM Plex Mono" } : undefined });
    }
    return { me, year, files, trees: [{ type: "DOCUMENT", children }] };
  }
  return { build };
})();
