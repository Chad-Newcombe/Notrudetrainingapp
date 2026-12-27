import * as THREE from "three";
import { haptic } from "@/lib/haptics";
import type { Kind, Meter, Reading, WeekAction, WeekView } from "@/lib/running/week-view";
import { WEEK } from "@/lib/running/week-view";
import type { CoachId } from "@/lib/types";

/**
 * Your week as a machined faceplate: a glass segment display, a seven-stop dial and physical keys.
 * This file only draws and moves. The real controls are the DOM elements laid over it (data-part),
 * so focus, screen readers and links work as they do anywhere else.
 */
export type InstrumentState = { view: WeekView; at: number; coach: { id: CoachId; name: string }; action: WeekAction; line: string };
export type Instrument = { update: (state: InstrumentState) => void; dispose: () => void };

const { PI } = Math;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const stop = (day: number) => ((-126 + day * 42) * PI) / 180;

const DARK = { dark: true, plate: "#4a4a4f", ink: "#eceae5", ink2: "#98969a", lcd: "#070708", on: "#f7f6f2", amber: "#ff7a3a", ghost: "#141416", muted: "#8d8d94", line: "#202024", easy: "#7ea4f2", tempo: "#ff9147", long: "#ee6fa6", other: "#7ea4f2", sheen: 0.075, metal: "#b4b4bb", under: 0.6, cast: 0.75 };
const LIGHT: typeof DARK = { dark: false, plate: "#f2f0eb", ink: "#232322", ink2: "#6b6861", lcd: "#cdcfc6", on: "#161617", amber: "#b83a08", ghost: "#c1c3ba", muted: "#55574f", line: "#b3b5ab", easy: "#2450b8", tempo: "#b5480a", long: "#a81f5e", other: "#2450b8", sheen: 0.3, metal: "#fbfaf7", under: 0.34, cast: 0.34 };
const COACH: Record<CoachId, { dark: string; light: string }> = {
  river: { dark: "#7cc9b4", light: "#1f6f5e" }, jax: { dark: "#f3b94c", light: "#8a5a00" }, sol: { dark: "#f08058", light: "#a83a14" },
  nova: { dark: "#a09bf1", light: "#4a45b0" }, knox: { dark: "#f0858a", light: "#a8262d" }, riff: { dark: "#f28cc6", light: "#a12a72" },
};
const SEGMENTS = 18;

type Ctx = CanvasRenderingContext2D;
type Sheet = { x: Ctx; t: THREE.CanvasTexture; w: number; h: number };
type Decal = Sheet & { mesh: THREE.Mesh };
type KeyName = "coach" | "week" | "signal";
type KeyPart = { top: THREE.Group; face: Decal; radius: number; paint: (d: Decal) => void; at: number; speed: number; down: boolean; latched: boolean };

function sheet(w: number, h: number, scale = 3): Sheet {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
  const x = canvas.getContext("2d")!;
  x.scale(scale, scale);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return { x, t, w, h };
}
function decal(w: number, h: number, scale = 3): Decal {
  const s = sheet(w, h, scale);
  return { ...s, mesh: new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: s.t, transparent: true, depthWrite: false, toneMapped: false })) };
}
function outline<T extends THREE.Path>(path: T, w: number, h: number, r: number): T {
  const x = w / 2 - r, y = h / 2 - r;
  path.absarc(x, -y, r, -PI / 2, 0, false); path.absarc(x, y, r, 0, PI / 2, false); path.absarc(-x, y, r, PI / 2, PI, false); path.absarc(-x, -y, r, PI, PI * 1.5, false);
  return path;
}
function block(shape: THREE.Shape, depth: number, bevel: number) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: depth - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 14 });
  g.translate(0, 0, bevel);
  return g;
}
/** Draws only the shadow of a shape, so parts sit on the plate softly. */
function shadowOf(x: Ctx, scale: number, blur: number, alpha: number, dy: number, path: (x: Ctx) => void) {
  const away = 2000;
  x.save();
  x.shadowColor = `rgba(0,0,0,${alpha})`; x.shadowBlur = blur * scale; x.shadowOffsetX = away * scale; x.shadowOffsetY = dy * scale;
  x.translate(-away, 0); x.beginPath(); path(x); x.fill();
  x.restore();
}
/** Steps in small slices, so a slow frame can't throw the spring off. */
function spring(at: number, speed: number, to: number, pull: number, drag: number, dt: number): [number, number] {
  const n = Math.ceil(dt * 240) || 1, h = dt / n;
  for (let i = 0; i < n; i++) { speed += ((to - at) * pull - speed * drag) * h; at += speed * h; }
  return [at, speed];
}

function glyph(x: Ctx, id: CoachId, cx: number, cy: number, size: number, color: string, t = 0) {
  const on = t > 0;
  x.save(); x.translate(cx, cy); x.scale(size, size); x.fillStyle = x.strokeStyle = color; x.beginPath();
  if (id === "river") ([[1, -0.55], [1, 0], [0.66, 0.55]] as const).forEach(([w, y], k) => x.rect(-0.8 + (on ? Math.sin(t * 6 + k) * 0.1 : 0), y - 0.17, 1.6 * w, 0.34));
  else if (id === "jax") { const y = on ? -Math.abs(Math.sin(t * 5)) * 0.18 : 0; ([[0, -0.85], [0.8, 0], [0.34, 0], [0.34, 0.8], [-0.34, 0.8], [-0.34, 0], [-0.8, 0]] as const).forEach(([p, q]) => x.lineTo(p, q + y)); }
  else if (id === "sol") x.arc(0, 0, 0.78 * (1 + (on ? Math.sin(t * 7) * 0.06 : 0)), 0, 7);
  else if (id === "nova") { x.rotate(on ? Math.sin(t * 2) * 0.5 : 0); for (let k = 0; k < 8; k++) { const r = k % 2 ? 0.3 : 0.95, q = (k * PI) / 4; x.lineTo(Math.sin(q) * r, -Math.cos(q) * r); } }
  else if (id === "knox") x.rect(-0.72, -0.72 + (on ? Math.abs(Math.sin(t * 5)) * 0.1 : 0), 1.44, 1.44);
  else { const k = on ? Math.sin(t * 6) * 0.12 : 0; x.lineWidth = 0.36; x.moveTo(-0.75, 0.7); x.lineTo(-0.4, -0.6 + k); x.lineTo(0, 0.3); x.lineTo(0.4, -0.6 - k); x.lineTo(0.75, 0.7); x.stroke(); x.restore(); return; }
  x.fill(); x.restore();
}

let shownBefore = false; // the lamp test runs once per visit, not every time they come back to the week

export async function createInstrument(root: HTMLElement, first: InstrumentState, on: { select: (at: number) => void; lost: () => void }): Promise<Instrument> {
  const part = (name: string) => root.querySelector<HTMLElement>(`[data-part="${name}"]`)!;
  const css = getComputedStyle(document.documentElement);
  const family = (name: string) => css.getPropertyValue(name).trim() || "sans-serif";
  const JOST = family("--font-jost"), SEG7 = family("--font-seg7"), SEG14 = family("--font-seg14"), GROTESK = family("--font-space-grotesk");
  await Promise.all([`20px ${SEG7}`, `20px ${SEG14}`, `300 20px ${JOST}`, `500 20px ${JOST}`, `600 20px ${GROTESK}`].map((f) => document.fonts.load(f, "8A").catch(() => [])));

  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const systemDark = matchMedia("(prefers-color-scheme: dark)");
  const theme = () => { const a = document.documentElement.dataset.appearance; return a === "dark" || (a !== "light" && systemDark.matches) ? DARK : LIGHT; };
  const stopListening = new AbortController();
  const { signal } = stopListening;

  const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  gl.setPixelRatio(Math.min(devicePixelRatio || 1, 3));
  gl.setClearColor(0, 0);
  gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap;
  gl.domElement.setAttribute("aria-hidden", "true");
  gl.domElement.addEventListener("webglcontextlost", () => on.lost(), { signal });
  root.prepend(gl.domElement);

  const scene = new THREE.Scene();
  const FOV = 20;
  const cam = new THREE.PerspectiveCamera(FOV, 0.5, 10, 6000);
  // Studio: a dark room, one long softbox overhead and thin strips either side, so metal reads as metal.
  const room = new THREE.Scene();
  room.background = new THREE.Color(0.1, 0.1, 0.106);
  ([[10, 2.2, -1, 8, 4, 9], [0.8, 10, 9, 1, 3, 5], [0.6, 9, -9, 0, 3, 2.4], [9, 5, 0, 3, 11, 0.62]] as const).forEach(([w, h, x, y, z, i]) => {
    const lamp = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(i, i * 0.985, i * 0.965), side: THREE.DoubleSide }));
    lamp.position.set(x, y, z); lamp.lookAt(0, 0, 0); room.add(lamp);
  });
  const pmrem = new THREE.PMREMGenerator(gl);
  const studio = pmrem.fromScene(room, 0.02);
  scene.environment = studio.texture;
  pmrem.dispose();
  room.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
  const sun = new THREE.DirectionalLight("#fff6ea", 1.7);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 9; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
  const rig = new THREE.Group();
  scene.add(sun, sun.target, rig);

  // Bead-blasted grain
  const speck = document.createElement("canvas"); speck.width = speck.height = 256;
  const sx = speck.getContext("2d")!, dots = sx.createImageData(256, 256);
  for (let i = 0, seed = 9; i < dots.data.length; i += 4) { seed = (seed * 16807) % 2147483647; dots.data[i] = dots.data[i + 1] = dots.data[i + 2] = 105 + (seed % 46); dots.data[i + 3] = 255; }
  sx.putImageData(dots, 0, 0);
  const grain = new THREE.CanvasTexture(speck);
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.repeat.set(1 / 120, 1 / 120);
  const M = {
    plate: new THREE.MeshPhysicalMaterial({ metalness: 0.88, roughness: 0.46, bumpMap: grain, bumpScale: 0.12, envMapIntensity: 1.15 }),
    side: new THREE.MeshPhysicalMaterial({ metalness: 1, roughness: 0.2, envMapIntensity: 1.1 }),
    dark: new THREE.MeshPhysicalMaterial({ color: "#1b1b1d", roughness: 0.5, metalness: 0.25, clearcoat: 0.12, clearcoatRoughness: 0.4, bumpMap: grain, bumpScale: 0.08 }),
    signal: new THREE.MeshPhysicalMaterial({ color: "#ff4a10", emissive: "#ff4a10", emissiveIntensity: 0.2, roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.35, bumpMap: grain, bumpScale: 0.06 }),
  };
  const shared = new Set<THREE.Material>(Object.values(M));

  let T = theme(), S = first, W = 1, H = 1;
  let display: Sheet, ring: Decal & { R: number }, glass: THREE.ShaderMaterial, turn: THREE.Group, cap: THREE.Mesh;
  let keys: Partial<Record<KeyName, KeyPart>> = {};
  let boot = shownBefore || calm ? 9 : 0, clock = 0, talk = 0, dirty = true, pose = "";
  let angle = 0, spin = 0, rx = 0, ry = 0, vrx = 0, vry = 0;
  let hold: { a: number; s: number; moved: number; x: number; y: number; box: DOMRect } | null = null;
  let tilt: { x: number; y: number; dx: number; dy: number; glass: boolean } | null = null;
  /** Lit bars per day; a run logged on screen climbs to its new height one bar at a time. */
  const scaleOf = (m: Meter[]) => SEGMENTS / Math.max(4, ...m.map((d) => Math.max(d.planned, d.ran)));
  const litOf = (m: Meter[]) => m.map((d) => (d.ran ? clamp(Math.round(d.ran * scaleOf(m)), 1, SEGMENTS) : 0));
  let lit = litOf(first.view.meters), nextBar = 0;
  shownBefore = true;

  /** Letterspaced text, placed letter by letter: older iPhones ignore canvas letterSpacing. */
  const widthOf = (x: Ctx, text: string, gap: number) => [...text].reduce((sum, c) => sum + x.measureText(c).width + gap, -gap);
  function label(x: Ctx, text: string, px: number, py: number, size: number, color: string, align: "left" | "right" | "center" = "left", tracking = 0.08) {
    x.font = `500 ${size}px ${JOST}`; x.fillStyle = color; x.textAlign = "left"; x.textBaseline = "alphabetic";
    const gap = size * tracking, width = widthOf(x, text, gap);
    let at = px - (align === "right" ? width : align === "center" ? width / 2 : 0);
    for (const c of text) { x.fillText(c, at, py); at += x.measureText(c).width + gap; }
    return width;
  }

  function drawDisplay() {
    const { x, w, h, t } = display;
    const s = clamp((h - 30) / 322, 0.6, 1.12), p = 20, right = w - p, inner = w - p * 2, test = boot < 0.8;
    const r: Reading = S.view.readings[S.at]!;
    const color = (k: Kind | null) => (k ? T[k] : T.muted);
    x.clearRect(0, 0, w, h); x.fillStyle = T.lcd; x.fillRect(0, 0, w, h); t.needsUpdate = true;
    if (boot < 0.25) return;
    const glow = (c: string, b: number) => { x.shadowColor = T.dark ? c : "transparent"; x.shadowBlur = T.dark ? b * 3 : 0; };
    const flat = () => { x.shadowBlur = 0; x.shadowColor = "transparent"; };

    const y = p + 10 * s, tw = label(x, test ? "NOT RUDE" : r.title, p, y, 11 * s, T.on, "left", 0.16);
    if (!test && r.today) label(x, "TODAY", p + tw + 9 * s, y, 11 * s, T.amber, "left", 0.16);
    if (!test && r.flag) label(x, r.flag, right, y, 11 * s, r.flag === "NOT RUN" || r.flag === "SKIPPED" ? T.muted : color(r.kind), "right", 0.16);

    // The figure, with its unlit segments behind it.
    const z = 92 * s, base = y + 21 * s + z;
    const stat = ([value, unit]: [string, string], at: number) => { const uw = label(x, unit, right, at, 9.5 * s, T.muted, "right", 0.14); label(x, value, right - uw - 5 * s, at, 15 * s, T.on, "right", 0.01); };
    x.textAlign = "left"; x.textBaseline = "alphabetic";
    if (!test && r.figure === "REST") {
      const q = 60 * s, at = base - (z - q) / 2;
      x.font = `${q}px ${SEG14}`; x.fillStyle = T.ghost; x.fillText("~~~~", p, at); glow("#ffffff66", 5); x.fillStyle = T.on; x.fillText("RE5T", p, at); flat();
      if (r.next) { label(x, "NEXT", right, at - q + 9 * s, 9.5 * s, T.muted, "right", 0.14); label(x, r.next.day, right, at - q * 0.5 + 7 * s, 15 * s, T.on, "right", 0.06); label(x, r.next.amount, right, at, 15 * s, color(r.next.kind), "right", 0.02); }
    } else {
      // Three cells: "4.2", "12.5" and "104" all end at the same edge; "!" is a blank cell.
      const dotted = test || r.figure.includes("."), cells = r.figure.replace(".", "").length;
      x.font = `${z}px ${SEG7}`; x.fillStyle = T.ghost; x.fillText(dotted ? "88.8" : "888", p - 2, base);
      glow("#ffffff55", 6); x.fillStyle = T.on; x.fillText(test ? "88.8" : "!".repeat(Math.max(0, 3 - cells)) + r.figure, p - 2, base); flat();
      if (!test) { label(x, r.unit, right, base - z + 9 * s, 9.5 * s, T.muted, "right", 0.14); if (r.stats[0]) stat(r.stats[0], base - z * 0.5 + 6 * s); if (r.stats[1]) stat(r.stats[1], base); }
    }

    // Seven meters. What's planned glows faintly in its own color; what's run is lit.
    const bar = 2.3 * s, pitch = 4 * s, cell = inner / 7, bw = cell * 0.6, floor = base + 25 * s + SEGMENTS * pitch, perMile = scaleOf(S.view.meters);
    S.view.meters.forEach((m, i) => {
      const cx = p + i * cell + (cell - bw) / 2, here = S.at === i, planned = m.planned ? clamp(Math.round(m.planned * perMile), 1, SEGMENTS) : 0;
      for (let q = 0; q < SEGMENTS; q++) {
        const live = q < lit[i]!, plan = q < planned;
        x.fillStyle = test ? T.on : live || plan ? color(m.kind) : T.ghost;
        x.globalAlpha = test || live || !plan ? 1 : m.faded ? 0.16 : here ? 0.72 : T.dark ? 0.3 : 0.38;
        if (live && !test) glow(`${color(m.kind)}66`, 4);
        x.fillRect(cx, floor - (q + 1) * pitch + pitch - bar, bw, bar); flat(); x.globalAlpha = 1;
      }
      label(x, m.letter, cx + bw / 2, floor + 17 * s, 10.5 * s, here ? T.on : i === S.view.today ? T.amber : T.muted, "center", 0);
      if (here) { x.fillStyle = T.amber; x.beginPath(); x.arc(cx + bw / 2, floor + 25 * s, 1.8 * s, 0, 7); x.fill(); }
    });

    // One line about what's on the glass.
    const rule = floor + 36 * s;
    x.fillStyle = T.line; x.fillRect(p, rule, inner, 0.75);
    if (test) return;
    const g = 12 * s, left = p + g * 2 + 15 * s, room = right - left;
    const wrap = (size: number) => { x.font = `300 ${size}px ${JOST}`; const rows = [""]; for (const word of S.line.split(" ")) { const n = `${rows.at(-1)} ${word}`.trim(); if (rows.at(-1) && x.measureText(n).width > room) rows.push(word); else rows[rows.length - 1] = n; } return rows; };
    let size = 18 * s, rows = wrap(size);
    if (rows.length > 2) { size = 15 * s; rows = wrap(size); }
    if (rows.length > 3) { rows = rows.slice(0, 3); rows[2] = `${rows[2]!.replace(/\W*\s*\S*$/, "")}…`; } // the full text is in the list below
    const mid = (h + rule) / 2 - 2.5 * s, lead = size * 1.22, top = mid - ((rows.length - 1) * lead) / 2 + size * 0.33;
    glyph(x, S.coach.id, p + g, mid, g * 0.95, COACH[S.coach.id][T.dark ? "dark" : "light"], calm ? 0 : Math.max(0, talk));
    let letters = calm || talk <= 0 ? Infinity : Math.floor((1.2 - talk) * 80);
    x.font = `300 ${size}px ${JOST}`; x.fillStyle = T.on; x.textAlign = "left";
    rows.forEach((row, i) => { x.fillText(row.slice(0, Math.max(0, letters)), left, top + i * lead); letters -= row.length; });
  }

  function drawRing() {
    const { x, w, R, t } = ring, c = w / 2, polar = (a: number, r: number) => [c + Math.sin(a) * r, c - Math.cos(a) * r] as const;
    x.clearRect(0, 0, w, w);
    for (let i = 0; i <= 36; i++) {
      const a = stop(i / 6), day = i % 6 === 0, here = i === S.at * 6;
      x.strokeStyle = here ? T.amber : T.ink2; x.globalAlpha = here ? 1 : day ? 0.9 : 0.4; x.lineWidth = here ? 1.6 : day ? 1.1 : 0.8;
      x.beginPath(); x.moveTo(...polar(a, R + 5)); x.lineTo(...polar(a, R + (day ? 10 : 7.5))); x.stroke(); x.globalAlpha = 1;
    }
    S.view.meters.forEach((m, i) => { const [u, v] = polar(stop(i), R + 20); label(x, m.letter, u, v + 4, 11.5, i === S.at ? T.amber : i === S.view.today ? T.ink : T.ink2, "center", 0); });
    t.needsUpdate = true;
  }

  function drawKey(name: KeyName) {
    const k = keys[name]!, { x, w, h, t } = k.face, shade = x.createLinearGradient(0, 0, 0, h);
    x.clearRect(0, 0, w, h);
    shade.addColorStop(0, `rgba(0,0,0,${name === "signal" ? 0.07 : 0.2})`); shade.addColorStop(0.5, "rgba(0,0,0,.02)"); shade.addColorStop(1, "rgba(255,255,255,.07)");
    x.fillStyle = shade; x.beginPath(); x.roundRect(0, 0, w, h, k.radius); x.fill();
    k.paint(k.face); t.needsUpdate = true;
  }

  const place = (name: string, x: number, y: number, w: number, h: number) => Object.assign(part(name).style, { left: `${W / 2 + x - w / 2}px`, top: `${H / 2 - y - h / 2}px`, width: `${w}px`, height: `${h}px` });

  function clear() {
    while (rig.children.length) {
      const o = rig.children[0]!;
      rig.remove(o);
      o.traverse((m) => {
        if (!(m instanceof THREE.Mesh)) return;
        m.geometry.dispose();
        for (const material of [m.material].flat() as THREE.MeshBasicMaterial[]) if (!shared.has(material)) { material.map?.dispose(); material.dispose(); }
      });
    }
    keys = {};
  }

  function layout() {
    clear();
    const box = root.getBoundingClientRect(), pad = getComputedStyle(root);
    W = box.width; H = box.height; T = theme();
    gl.setSize(W, H, false);
    cam.aspect = W / H; cam.position.set(0, 0, H / 2 / Math.tan((FOV * PI) / 360) + 16); cam.near = 100; cam.far = cam.position.z * 2; cam.updateProjectionMatrix();
    // The same numbers as .instrument-plate in globals.css, which stands in while this loads.
    const bt = parseFloat(pad.paddingTop), bb = parseFloat(pad.paddingBottom), bw = W - 24, bh = H - bt - bb, small = bh < 640;
    const cy = (bb - bt) / 2, topY = H / 2 - bt, L = -bw / 2, strip = small ? 42 : 52, dw = bw - 32, sig = small ? 52 : 60;
    const dh = Math.min(356, (bh - strip - sig - 40) * (small ? 0.62 : 0.585)), dy = topY - strip - dh / 2;
    M.plate.color.set(T.plate); M.side.color.set(T.metal);

    const cast = decal(W * 1.3, H * 1.3, 1), body2 = (x: Ctx) => x.roundRect(cast.w / 2 - bw / 2 + 4, cast.h / 2 - cy - bh / 2 + 4, bw - 8, bh - 8, 34);
    shadowOf(cast.x, 1, 60, T.cast, 34, body2); shadowOf(cast.x, 1, 16, T.cast * 0.8, 12, body2);
    cast.mesh.position.z = -46; rig.add(cast.mesh);

    // Body: a milled slab with a pocket cut for the glass.
    const slab = outline(new THREE.Shape(), bw - 3.4, bh - 3.4, 34);
    slab.holes.push(new THREE.Path(outline(new THREE.Path(), dw, dh, 17).getPoints(12).map((v) => new THREE.Vector2(v.x, v.y + dy - cy)).reverse()));
    const body = new THREE.Mesh(block(slab, 40, 1.7), [M.plate, M.side]);
    body.position.set(0, cy, -40); body.castShadow = body.receiveShadow = true; rig.add(body);

    display = sheet(dw + 6, dh + 6);
    const lcd = new THREE.Mesh(new THREE.PlaneGeometry(dw + 6, dh + 6), new THREE.MeshBasicMaterial({ map: display.t, toneMapped: false }));
    lcd.position.set(0, dy, -4); rig.add(lcd);
    glass = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { o: { value: 0 }, a: { value: T.sheen }, r: { value: dw / dh }, dk: { value: T.dark ? 0.35 : 0.2 } },
      vertexShader: "varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      // One reflection that slides as the plate tilts, and a soft shadow under the bezel.
      fragmentShader: "varying vec2 u;uniform float o,a,r,dk;void main(){float d=u.x*r*.9-u.y*.62+o;float b=smoothstep(.34,.346,d)*(1.-smoothstep(.34,1.15,d));b*=a*smoothstep(-.1,.8,u.y);float e=smoothstep(.0,.035,1.-u.y)*smoothstep(0.,.02,u.x)*smoothstep(0.,.02,1.-u.x);float sh=(1.-e)*dk;gl_FragColor=vec4(vec3(b/max(b+sh,.001)),b+sh);}",
    });
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(dw, dh), glass);
    pane.position.set(0, dy, -1.6); rig.add(pane);
    place("glass", 0, dy, dw, dh);

    // Printing on the plate, and the contact shadows under each part.
    const sigY = topY - bh + 16 + sig / 2, deck = sigY + sig / 2, zone = dy - dh / 2 - deck;
    const R = Math.min(84, zone / 2 - (small ? 27 : 31), bw * 0.36), kx = L + 16 + R + 27, ky = deck + zone / 2 - (small ? 2 : 3);
    const print = decal(bw, bh), px = print.x, X = (v: number) => v + bw / 2, Y = (v: number) => topY - v;
    print.mesh.position.set(0, cy, 0.5); rig.add(print.mesh);
    const wash = px.createLinearGradient(0, 0, 0, bh);
    wash.addColorStop(0, "rgba(255,255,255,.05)"); wash.addColorStop(0.4, "rgba(0,0,0,0)"); wash.addColorStop(1, T.dark ? "rgba(0,0,0,.28)" : "rgba(0,0,0,.07)");
    px.fillStyle = wash; px.beginPath(); px.roundRect(2, 2, bw - 4, bh - 4, 33); px.fill();
    px.save(); px.globalCompositeOperation = "destination-out"; px.fillStyle = "#000"; px.beginPath(); px.roundRect(X(-dw / 2) - 1, Y(dy + dh / 2) - 1, dw + 2, dh + 2, 18); px.fill(); px.restore();
    px.font = `600 21px ${GROTESK}`; px.fillStyle = T.ink; px.textBaseline = "alphabetic";
    px.fillText("N", 24, strip / 2 + 9); const n = px.measureText("N").width - 1; px.fillText("R", 24 + n, strip / 2 + 9);
    px.fillStyle = "#f0501c"; px.fillRect(24 + n + px.measureText("R").width + 1, strip / 2 + 3.6, 5.4, 5.4);
    // Settings: three faders.
    const fx = bw - 24, fy = strip / 2 + 3;
    px.strokeStyle = T.ink; px.lineWidth = 1.4; px.fillStyle = T.ink;
    [[-5, 0.7], [0, 0.3], [5, 0.6]].forEach(([dy2, at]) => { px.beginPath(); px.moveTo(fx - 17, fy + dy2!); px.lineTo(fx, fy + dy2!); px.stroke(); px.beginPath(); px.arc(fx - 17 + 17 * at!, fy + dy2!, 2.3, 0, 7); px.fill(); });
    label(px, S.view.sample ? "SAMPLE DATA" : "YOUR WEEK", fx - 32, strip / 2 + 7, 10, S.view.sample ? T.amber : T.ink2, "right", 0.2);
    place("settings", bw / 2 - 32, topY - strip / 2 - 3, 48, 44);
    const under = (path: (x: Ctx) => void) => { shadowOf(px, 3, 14, T.under * 0.7, 9, path); shadowOf(px, 3, 3, T.under, 1.5, path); };
    ring = { ...decal((R + 30) * 2, (R + 30) * 2), R };
    ring.mesh.position.set(kx, ky, 0.7); rig.add(ring.mesh);
    under((x) => x.arc(X(kx), Y(ky), R, 0, 7));

    // The dial: knurled skirt, polished rim, spun top whose highlight stays with the light, orange index.
    const knob = new THREE.Group(); knob.position.set(kx, ky, 0); rig.add(knob);
    turn = new THREE.Group(); knob.add(turn);
    const lathe = (points: number[][], sides: number) => new THREE.LatheGeometry(points.map(([a, b]) => new THREE.Vector2(a, b)), sides);
    const skirt = lathe([[R, 0], [R, 19], [R - 1.2, 21.6], [R - 2.2, 22.4]], 1200), at = skirt.attributes.position!;
    for (let i = 0; i < at.count; i++) { const a = at.getX(i), b = at.getZ(i); if (Math.hypot(a, b) > R - 0.6) { const f = 1 + (Math.cos(Math.atan2(b, a) * 120) * 0.42) / R; at.setX(i, a * f); at.setZ(i, b * f); } }
    skirt.computeVertexNormals(); skirt.rotateX(PI / 2);
    const rim = lathe([[R - 2.2, 22.4], [R - 3.4, 24.6], [R - 4.6, 25.4], [R - 6, 25.4], [R - 7, 24.8]], 160).rotateX(PI / 2);
    const skirtMesh = new THREE.Mesh(skirt, new THREE.MeshPhysicalMaterial({ color: T.dark ? "#39393d" : "#d9d7d2", metalness: 0.95, roughness: 0.34, side: THREE.DoubleSide }));
    skirtMesh.castShadow = skirtMesh.receiveShadow = true;
    turn.add(skirtMesh, new THREE.Mesh(rim, new THREE.MeshPhysicalMaterial({ color: T.dark ? "#a6a6ad" : "#ffffff", metalness: 1, roughness: 0.16, side: THREE.DoubleSide })));
    const spun = sheet(256, 256), c = spun.x, sweep = c.createConicGradient(-0.6, 128, 128), lo = T.dark ? 30 : 178, hi = T.dark ? 142 : 252;
    ([[0, 1], [0.045, 0.62], [0.12, 0.2], [0.2, 0.06], [0.34, 0.1], [0.43, 0.34], [0.5, 0.8], [0.555, 0.42], [0.63, 0.1], [0.76, 0], [0.88, 0.16], [0.955, 0.6], [1, 1]] as const).forEach(([o, v]) => { const q = Math.round(mix(lo, hi, v)); sweep.addColorStop(o, `rgb(${q},${q},${q + (T.dark ? 2 : -2)})`); });
    c.fillStyle = sweep; c.fillRect(0, 0, 256, 256); c.lineWidth = 0.5;
    for (let r = 127, seed = 5; r > 1; r -= 0.5) { seed = (seed * 16807) % 2147483647; c.strokeStyle = seed % 2 ? `rgba(255,255,255,${(seed % 7) / 160})` : `rgba(0,0,0,${(seed % 9) / 110})`; c.beginPath(); c.arc(128, 128, r, 0, 7); c.stroke(); }
    const dish = c.createRadialGradient(128, 128, 0, 128, 128, 128);
    dish.addColorStop(0, "rgba(0,0,0,.16)"); dish.addColorStop(0.75, "rgba(0,0,0,0)"); dish.addColorStop(0.96, "rgba(255,255,255,.1)"); dish.addColorStop(1, "rgba(0,0,0,.35)");
    c.fillStyle = dish; c.fillRect(0, 0, 256, 256);
    cap = new THREE.Mesh(new THREE.CircleGeometry(R - 6.6, 128), new THREE.MeshBasicMaterial({ map: spun.t, toneMapped: false }));
    cap.position.z = 25; knob.add(cap);
    const mark = new THREE.Mesh(new THREE.ShapeGeometry(outline(new THREE.Shape(), 2.8, R * 0.22, 1.39)), new THREE.MeshBasicMaterial({ color: "#ff5a1f", toneMapped: false }));
    mark.position.set(0, R * 0.74, 25.4); turn.add(mark);
    place("dial", kx, ky, (R + 30) * 2, (R + 30) * 2);

    const key = (name: KeyName, x: number, y: number, w: number, h: number, radius: number, material: THREE.Material, paint: (d: Decal) => void) => {
      under((q) => q.roundRect(X(x) - w / 2 + 1.2, Y(y) - h / 2 + 1.2, w - 2.4, h - 2.4, radius));
      const top = new THREE.Group(), b = new THREE.Mesh(block(outline(new THREE.Shape(), w - 2.4, h - 2.4, radius), 13, 1.2), material), face = decal(w - 3, h - 3);
      b.castShadow = b.receiveShadow = true; face.mesh.position.z = 13.3; top.add(b, face.mesh); top.position.set(x, y, 0); rig.add(top);
      keys[name] = { top, face, radius: radius - 1, paint, at: 0, speed: 0, down: false, latched: false };
      place(name, x, y, w, h);
    };
    const kl = kx + R + 38, kw = bw / 2 - 16 - kl, kh = Math.min(kw, (R * 2 - 8) / 2), kX = kl + kw / 2;
    key("coach", kX, ky + kh / 2 + 5, kw, kh, 13, M.dark, (d) => { glyph(d.x, S.coach.id, 22, 23, 9, COACH[S.coach.id].dark); label(d.x, S.coach.name.toUpperCase(), 13, d.h - 13, 10.5, "#f2f1ed", "left", 0.14); });
    key("week", kX, ky - kh / 2 - 5, kw, kh, 13, M.dark, (d) => {
      label(d.x, "WEEK", 13, d.h - 13, 10.5, "#f2f1ed", "left", 0.14);
      const most = Math.max(1, ...S.view.meters.map((m) => m.planned));
      S.view.meters.forEach((m, i) => { const q = 2 + (m.planned / most) * 16; d.x.fillStyle = S.at === WEEK ? "#ff7a3a" : m.planned ? "#a3a1a6" : "#5c5b60"; d.x.fillRect(13 + i * 4.6, 32 - q, 2.4, q); });
    });
    key("signal", 0, sigY, bw - 32, sig, 17, M.signal, (d) => {
      const ink = "#1c0a03", { x } = d;
      label(x, S.action.label, 20, d.h / 2 + 4.6, 13, ink, "left", 0.16);
      if (S.action.hint) { label(x, S.action.hint, d.w - 20, d.h / 2 + 4, 11, ink, "right", 0.12); return; }
      const back = S.action.do === "back" ? 1 : -1, ax = d.w - 25;
      x.strokeStyle = ink; x.lineWidth = 1.6; x.beginPath(); x.moveTo(ax + 3 * back, d.h / 2 - 5); x.lineTo(ax - 3 * back, d.h / 2); x.lineTo(ax + 3 * back, d.h / 2 + 5); x.stroke();
    });
    print.t.needsUpdate = true;

    sun.position.set(-W * 0.42, H * 0.62, 900);
    Object.assign(sun.shadow.camera, { left: -W * 0.8, right: W * 0.8, top: H * 0.72, bottom: -H * 0.72, near: 200, far: 1900 });
    sun.shadow.camera.updateProjectionMatrix();
    paintControls();
  }

  function paintControls() {
    keys.week!.latched = S.at === WEEK;
    keys.signal!.latched = S.action.do === "undo";
    (["coach", "week", "signal"] as const).forEach(drawKey);
    drawRing();
    dirty = true;
  }

  // ── Touch ──
  const choose = (at: number) => { if (at === S.at) return; haptic.detent(); on.select(at); };
  (["coach", "week", "signal"] as const).forEach((name) => {
    const el = part(name);
    el.addEventListener("pointerdown", () => { keys[name]!.down = true; (name === "signal" ? haptic.signal : haptic.key)(); }, { signal });
    for (const type of ["pointerup", "pointercancel", "pointerleave"]) el.addEventListener(type, () => { const k = keys[name]; if (k?.down) { k.down = false; haptic.detent(); } }, { signal });
  });
  const dial = part("dial"), stop1 = stop(1) - stop(0);
  const bearing = (e: PointerEvent, box: DOMRect) => Math.atan2(e.clientX - box.left - box.width / 2, box.height / 2 - (e.clientY - box.top));
  dial.addEventListener("pointerdown", (e) => { const box = dial.getBoundingClientRect(); hold = { a: bearing(e, box), s: angle, moved: 0, x: e.clientX, y: e.clientY, box }; dial.setPointerCapture(e.pointerId); }, { signal });
  dial.addEventListener("pointermove", (e) => {
    if (!hold) return;
    hold.moved = Math.max(hold.moved, Math.hypot(e.clientX - hold.x, e.clientY - hold.y));
    if (hold.moved < 6) return;
    const a = bearing(e, hold.box), d = Math.atan2(Math.sin(a - hold.a), Math.cos(a - hold.a));
    hold.a = a; hold.s = clamp(hold.s + d, stop(0) - 0.12, stop(6) + 0.12);
    choose(clamp(Math.round((hold.s - stop(0)) / stop1), 0, 6));
  }, { signal });
  dial.addEventListener("pointerup", () => {
    // A tap goes to the nearest day printed around the dial.
    if (hold && hold.moved < 6) { const { a } = hold; const off = (i: number) => Math.abs(Math.atan2(Math.sin(a - stop(i)), Math.cos(a - stop(i)))); choose([0, 1, 2, 3, 4, 5, 6].reduce((best, i) => (off(i) < off(best) ? i : best), 0)); }
    hold = null;
  }, { signal });
  dial.addEventListener("pointercancel", () => { hold = null; }, { signal });
  // Dragging the plate tilts it; a sideways swipe on the glass changes the day. Up and down still scrolls the page.
  root.addEventListener("pointerdown", (e) => { const el = e.target as Element; if (!el.closest("a,button,[data-part=dial]")) tilt = { x: e.clientX, y: e.clientY, dx: 0, dy: 0, glass: Boolean(el.closest("[data-part=glass]")) }; }, { signal });
  window.addEventListener("pointermove", (e) => { if (tilt) { tilt.dx = e.clientX - tilt.x; tilt.dy = e.clientY - tilt.y; } }, { signal });
  window.addEventListener("pointerup", () => {
    if (tilt?.glass && Math.abs(tilt.dx) > 45 && Math.abs(tilt.dx) > Math.abs(tilt.dy)) choose(S.at === WEEK ? (S.view.today ?? 0) : clamp(S.at - Math.sign(tilt.dx), 0, 6));
    tilt = null;
  }, { signal });
  window.addEventListener("pointercancel", () => { tilt = null; }, { signal });

  let last = 0;
  function frame(now: number) {
    const dt = Math.min(0.034, (now - last) / 1000 || 0.016); last = now; clock += dt;
    const before = boot; boot += dt;
    if (before < 0.25 !== boot < 0.25 || before < 0.8 !== boot < 0.8) { dirty = true; if (boot >= 0.8) talk = 1.2; }
    if (clock > nextBar) {
      const goal = litOf(S.view.meters);
      lit = lit.map((v, i) => { if (v >= goal[i]!) return goal[i]!; nextBar = clock + 0.06; dirty = true; if (v % 2) haptic.detent(); return v + 1; });
    }
    if (talk > 0 && boot > 0.8) { talk -= dt; dirty = true; }
    // Week view leaves the dial resting where it was.
    const rest = S.at === WEEK ? stop(S.view.today ?? 0) : stop(S.at), want = hold && hold.moved >= 6 ? hold.s + (rest - hold.s) * 0.72 : rest;
    if (calm) angle = want; else [angle, spin] = spring(angle, spin, want, 620, 32, dt);
    turn.rotation.z = -angle;
    const press: number[] = [];
    for (const k of Object.values(keys)) { const to = k.down ? -8 : k.latched ? -5 : 0; if (calm) k.at = to; else [k.at, k.speed] = spring(k.at, k.speed, to, 1500, 50, dt); k.top.position.z = k.at; press.push(k.at); }
    const e = calm ? 0 : Math.pow(1 - clamp(boot / 1.15), 3), tx = tilt && !calm ? clamp((tilt.dy / H) * 0.5, -0.14, 0.14) : 0, ty = tilt && !calm ? clamp((tilt.dx / W) * 0.36, -0.17, 0.17) : 0;
    [rx, vrx] = spring(rx, vrx, tx, 150, 20, dt); [ry, vry] = spring(ry, vry, ty, 150, 20, dt);
    rig.rotation.set(rx - e * 0.5, ry, 0); rig.position.set(0, -e * H * 0.05, (H / 2) * Math.abs(Math.sin(rx - e * 0.5)) + (W / 2) * Math.abs(Math.sin(ry)));
    cap.rotation.z = ry * 2.2 + rx * 1.4; glass.uniforms.o!.value = ry * 2.4 + rx * 1.6 + e * 1.2;
    const next = [angle, rx, ry, e, ...press].map((v) => v.toFixed(4)).join();
    if (dirty) drawDisplay(); else if (next === pose) return; // nothing moved: draw nothing, spend no battery
    pose = next; dirty = false;
    gl.render(scene, cam);
  }

  const watchers: { disconnect: () => void }[] = [];
  angle = stop(first.at === WEEK ? (first.view.today ?? 0) : first.at);
  try { layout(); } catch (error) { dispose(); throw error; }
  const size = new ResizeObserver(() => { const box = root.getBoundingClientRect(); if (box.width && (Math.abs(box.width - W) > 0.5 || Math.abs(box.height - H) > 0.5)) layout(); });
  size.observe(root); watchers.push(size);
  const look = new MutationObserver(() => { if (theme() !== T) layout(); });
  look.observe(document.documentElement, { attributeFilter: ["data-appearance"] }); watchers.push(look);
  systemDark.addEventListener("change", () => { if (theme() !== T) layout(); }, { signal });
  gl.setAnimationLoop(frame);

  function dispose() {
    stopListening.abort(); watchers.forEach((w) => w.disconnect());
    gl.setAnimationLoop(null); clear();
    Object.values(M).forEach((m) => m.dispose()); grain.dispose(); studio.dispose();
    gl.dispose(); gl.forceContextLoss(); gl.domElement.remove();
  }

  return {
    dispose,
    update(next) {
      const said = S.line !== next.line, resample = S.view.sample !== next.view.sample;
      S = next;
      if (said && boot > 0.8) talk = 1.2;
      if (calm) lit = litOf(S.view.meters);
      if (resample) layout(); else paintControls();
    },
  };
}
