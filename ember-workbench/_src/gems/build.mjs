// Builds the Workbench gems: one self-contained SVG for each library, and the Workbench mark.
// Run `node build.mjs` in this folder. The design rules are in README.md, next to this file.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const AMBER = ['#fde68a', '#f59e0b'];
const ROSE = ['#fecdd3', '#fb7185'];

// The depth of an icon, in tile units, and the number of copies that draw it.
const DEPTH = [3, 3.5];
const STEPS = 14;
const MOVE = `translate(${-DEPTH[0] / 2} ${-DEPTH[1] / 2})`;

// Material marks. "ink" is a dark line in the tile color; "shine" is a white glint.
const ink = (d, extra = '') =>
  `<path class="d" d="${d}" fill="none" stroke="currentColor" stroke-opacity="0.26" stroke-width="0.8" stroke-linecap="round"${extra}/>`;
const shine = (d) =>
  `<path d="${d}" fill="none" stroke="#fff" stroke-opacity="0.7" stroke-width="1" stroke-linecap="round"/>`;

// A layer is a function (main, accent, side) => markup. It draws the lit faces with the two
// paints, and it draws the dark sides when `side` is true.
const sides = (layers) =>
  layers
    .map((layer, n) => {
      const copies = Array.from({ length: STEPS - 1 }, (_, i) => {
        const t = (i + 2) / STEPS;
        return `<use href="#e${n}" transform="translate(${+(DEPTH[0] * t).toFixed(2)} ${+(DEPTH[1] * t).toFixed(2)})"/>`;
      }).join('');
      const first = `translate(${+(DEPTH[0] / STEPS).toFixed(2)} ${+(DEPTH[1] / STEPS).toFixed(2)})`;
      return `<g id="e${n}" transform="${first}">${layer('currentColor', 'currentColor', true)}</g>${copies}`;
    })
    .join('');

const gem = ({ title, light, dark, tint, accent = AMBER, defs = '', flat = '', layers, marks = '' }, grow = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-labelledby="t">
  <title id="t">${title}</title>
  <style>
    .a { stop-color: ${light[0]}; }
    .b { stop-color: ${light[1]}; }
    .d { color: ${light[2]}; }
    @media (prefers-color-scheme: dark) {
      .a { stop-color: ${dark[0]}; }
      .b { stop-color: ${dark[1]}; }
      .d { color: ${dark[2]}; }
    }
  </style>
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop class="a" offset="0"/>
      <stop class="b" offset="1"/>
    </linearGradient>
    <radialGradient id="h" cx="16" cy="4" r="54" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#fff" stop-opacity="0.26"/>
      <stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="r" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff" stop-opacity="0.65"/>
      <stop offset="0.4" stop-color="#fff" stop-opacity="0"/>
      <stop offset="0.6" stop-color="#000" stop-opacity="0"/>
      <stop offset="1" stop-color="#000" stop-opacity="0.34"/>
    </linearGradient>
    <linearGradient id="f" x1="0" y1="12" x2="0" y2="52" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#fff"/>
      <stop offset="1" stop-color="${tint}"/>
    </linearGradient>
    <linearGradient id="o" x1="0" y1="12" x2="0" y2="52" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="${accent[0]}"/>
      <stop offset="1" stop-color="${accent[1]}"/>
    </linearGradient>
    <filter id="s" x="-20%" y="-20%" width="140%" height="150%">
      <feDropShadow dx="0" dy="1.8" stdDeviation="1.5" flood-color="#000" flood-opacity="0.3"/>
    </filter>${defs}
  </defs>
  <rect width="64" height="64" rx="14" fill="url(#g)"/>
  <rect width="64" height="64" rx="14" fill="url(#h)"/>
  <rect x="0.75" y="0.75" width="62.5" height="62.5" rx="13.25" fill="none" stroke="url(#r)" stroke-width="1.5"/>
  <g transform="${grow}${MOVE}">${flat}
    <g filter="url(#s)">
      <g class="d" opacity="0.88">${sides(layers)}</g>${layers.map((layer) => layer('url(#f)', 'url(#o)', false)).join('')}
    </g>
    ${marks}
  </g>
</svg>
`;

const JOINT =
  'M33 12h15a4 4 0 0 1 4 4v32a4 4 0 0 1-4 4H33v-6.5L19 49V35l14 3.5v-13L19 29V15l14 3.5Z';
const STAR = ' transform="translate(2.56 2.56) scale(0.92)"';
// The Scribe knife leans 40 degrees to the right. Its blade point is at (0, 0).
const KNIFE = ' transform="translate(26 46.5) rotate(40)"';
// A saw blade: `teeth` hooked teeth around (32, 32), with an arbor hole of radius `hole`.
// Each tooth has a steep front from the tip (radius `tip`) to the gullet (radius `root`).
// Its back is a curve to the next tip, so the blade stays a disc at 16 px and is not a star.
const blade = (teeth, tip, root, hole) => {
  const at = (r, turn) => {
    const a = turn * 2 * Math.PI;
    return `${+(32 + r * Math.sin(a)).toFixed(2)} ${+(32 - r * Math.cos(a)).toFixed(2)}`;
  };
  const rim = Array.from(
    { length: teeth },
    (_, i) => `L${at(root, (i + 0.04) / teeth)}Q${at(tip * 1.05, (i + 0.4) / teeth)} ${at(tip, (i + 1) / teeth)}`,
  ).join('');
  return `M${at(tip, 0)}${rim}ZM32 ${32 - hole}a${hole} ${hole} 0 1 0 0 ${2 * hole}a${hole} ${hole} 0 1 0 0 ${-2 * hole}Z`;
};

const gems = {
  'ember-workbench': {
    title: 'Ember Workbench',
    light: ['#f97316', '#9a3412', '#5a1c08'],
    dark: ['#fb923c', '#c2410c', '#6b210a'],
    tint: '#ffedd5',
    // a workbench: the top, two splayed legs, a stretcher, and one part on the bench
    flat: `
    <path d="M18.6 45H45.4" fill="none" stroke="url(#f)" stroke-width="3.5" stroke-linecap="round" opacity="0.55"/>`,
    layers: [
      (m) => `
      <path d="M20 36 16.5 52M44 36l3.5 16" fill="none" stroke="${m}" stroke-width="5" stroke-linecap="round"/>`,
      (m, k) => `
      <rect x="10" y="28.5" width="44" height="7" rx="2.5" fill="${m}"/>
      <rect x="25" y="15" width="14" height="11" rx="2.5" fill="${k}"/>`,
    ],
    marks: ink('M14 31h18M36 31h14M13 33.2h10M27 33.2h22') + shine('M27.5 17.3h9'),
  },
  harnessed: {
    title: 'Harnessed',
    light: ['#8b5cf6', '#5b21b6', '#2e1065'],
    dark: ['#a78bfa', '#6d28d9', '#3b0f8c'],
    tint: '#ede9fe',
    // an "h" whose strap splits into three runners below the buckle
    layers: [
      (m) => `
      <g fill="none" stroke="${m}">
        <path stroke-width="9" d="M21 12.5V51.5M21 37a11.25 11.25 0 0 1 22.5 0v3"/>
        <path stroke-width="2.4" stroke-linecap="round" d="M39.6 46v5.2M43.5 46v5.2M47.4 46v5.2"/>
      </g>`,
      (m, k) => `
      <rect x="36.5" y="38.5" width="14" height="5" rx="1.8" fill="${k}"/>`,
    ],
    marks: ink('M18.4 15v34M23.6 15v11', ' stroke-dasharray="1.6 1.9"') + shine('M38.6 39.9h9.8'),
  },
  'real-enums': {
    title: 'Real Enums',
    light: ['#14b8a6', '#115e59', '#042f2e'],
    dark: ['#2dd4bf', '#0f766e', '#073b38'],
    tint: '#ccfbf1',
    // a list of values with one chosen: the chosen value stands forward
    flat: `
    <rect x="14" y="13.5" width="36" height="8.5" rx="4.25" fill="url(#f)" opacity="0.4"/>
    <rect x="14" y="42" width="36" height="8.5" rx="4.25" fill="url(#f)" opacity="0.4"/>`,
    layers: [
      (m, k, side) => `
      <rect x="11" y="26.25" width="42" height="11.5" rx="5.75" fill="${m}"/>${
        side ? '' : '<circle cx="17.75" cy="32" r="3" fill="url(#o)" stroke="#b45309" stroke-opacity="0.5" stroke-width="0.6"/>'
      }`,
    ],
    marks: ink('M17.5 14.7h29M17.5 43.2h29') + '<circle cx="16.8" cy="31" r="0.9" fill="#fff" fill-opacity="0.85"/>',
  },
  millwork: {
    title: 'Millwork',
    light: ['#84cc16', '#3f6212', '#1a2e05'],
    dark: ['#a3e635', '#4d7c0f', '#213a07'],
    tint: '#ecfccb',
    // a mill: rough stock in at the top, square finished parts out below
    flat: `
    <g opacity="0.5"><path d="M14 14.5 20 12.5l6 3.5 6-3.5 6 3.5 6-3 6 2V22.5H14Z" fill="url(#f)" stroke="url(#f)" stroke-width="1.5" stroke-linejoin="round"/></g>`,
    layers: [
      (m, k) => `
      <rect x="13.25" y="28" width="37.5" height="9.5" rx="2.5" fill="${m}"/>
      <rect x="13.25" y="41.5" width="23.25" height="9.5" rx="2.5" fill="${m}"/>
      <rect x="40" y="41.5" width="10.75" height="9.5" rx="2.5" fill="${k}"/>`,
    ],
    marks: ink('M17 31.4h22M43 31.4h4M16.5 34.2h12M32 34.2h15M16.5 45h9M28 45h5M16.5 48h14') + shine('M42.2 43.5h6.4'),
  },
  'ember-formwright': {
    title: 'Formwright',
    light: ['#6366f1', '#3730a3', '#1e1b4b'],
    dark: ['#818cf8', '#4338ca', '#25226b'],
    tint: '#e0e7ff',
    accent: ROSE,
    // a field: its label above, its input below, filled in correctly
    flat: `
    <rect x="13" y="13.5" width="20" height="6.5" rx="3.25" fill="url(#f)" opacity="0.5"/>`,
    layers: [
      (m, k, side) => `
      <rect x="13" y="26" width="38" height="22.5" rx="5.5" fill="${side ? 'none' : '#fff'}" fill-opacity="0.16" stroke="${m}" stroke-width="3.5"/>`,
      (m, k) => `
      <path d="M21.5 37.5 27 43l10.5-11" fill="none" stroke="${k}" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/>`,
    ],
    marks: ink('M17.5 29.7h29'),
  },
  'ember-joinery': {
    title: 'Joinery',
    light: ['#f59e0b', '#7c2d12', '#431407'],
    dark: ['#fbbf24', '#9a3412', '#4a1608'],
    tint: '#fef3c7',
    defs: `
    <mask id="k" maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64">
      <rect width="64" height="64" fill="#fff"/>
      <path d="${JOINT}" stroke="#000" stroke-width="3.4" stroke-linejoin="round"/>
    </mask>`,
    // a dovetail joint: the left board's pins, and the right board's two tails locked into them
    flat: `
    <path d="M16 12h17v40H16a4 4 0 0 1-4-4V16a4 4 0 0 1 4-4Z" fill="url(#f)" opacity="0.55" mask="url(#k)"/>`,
    layers: [
      (m) => `
      <path d="${JOINT}" fill="${m}" stroke="${m}" stroke-width="0.8" stroke-linejoin="round"/>`,
    ],
    marks: ink('M36 17h12M37 21.5h9M36 27h12M36 32h13M37 37h10M36 42h12M37 47h10M22 20h9M22 24.5h8M22 40h9M22 44.5h8'),
  },
  'ember-lattice': {
    title: 'Lattice',
    light: ['#d946ef', '#701a75', '#4a044e'],
    dark: ['#e879f9', '#86198f', '#580a5e'],
    tint: '#fae8ff',
    // a lattice: two sets of strips crossed over each other, with one crossing picked
    flat: `
    <g opacity="0.45"><path d="M15 15 49 49M34 14 50 30M14 34 30 50" fill="none" stroke="url(#f)" stroke-width="5" stroke-linecap="round"/></g>`,
    layers: [
      (m) => `
      <path d="M49 15 15 49M30 14 14 30M50 34 34 50" fill="none" stroke="${m}" stroke-width="5" stroke-linecap="round"/>`,
      (m, k) => `
      <rect x="27" y="27" width="10" height="10" rx="2" transform="rotate(45 32 32)" fill="${k}"/>`,
    ],
    marks: ink('M46.5 17.5 37 27M27 37 17.5 46.5M28.5 15.5 15.5 28.5M48.5 35.5 35.5 48.5'),
  },
  meridian: {
    title: 'Meridian',
    light: ['#f43f5e', '#9f1239', '#4c0519'],
    dark: ['#fb7185', '#be123c', '#5c0a20'],
    tint: '#ffe4e6',
    defs: `
    <clipPath id="c"><circle cx="31.5" cy="35" r="17"/></clipPath>`,
    // a globe with one bold meridian line, and a map pin that marks one place on the line
    layers: [
      (m, k, side) => `
      <circle cx="31.5" cy="35" r="17" fill="${m}"/>${
        side ? '' : '<path class="d" d="M31.5 18a9 17 0 0 1 0 34" fill="none" stroke="currentColor" stroke-opacity="0.85" stroke-width="3.2" clip-path="url(#c)"/>'
      }`,
      (m, k, side) => `
      <path d="M40.5 35.5c-1.6-4.4-7.6-8.2-7.6-15.6a7.6 7.6 0 0 1 15.2 0c0 7.4-6 11.2-7.6 15.6Z" fill="${k}"${
        side ? '/>' : ' stroke="#b45309" stroke-opacity="0.55" stroke-width="0.7"/><circle cx="40.5" cy="19.9" r="2.7" fill="#fff"/>'
      }`,
    ],
    marks:
      ink('M16.6 29h13M15.5 35h31M16.6 41h29.8M31.5 19a9 17 0 0 0 0 32', ' clip-path="url(#c)"') +
      shine('M36.6 15.2a5 5 0 0 1 5-2.4'),
  },
  scribe: {
    title: 'Scribe',
    // blue: no other gem uses it
    light: ['#3b82f6', '#1e40af', '#172554'],
    dark: ['#60a5fa', '#2563eb', '#1e3a8a'],
    tint: '#dbeafe',
    // a marking knife (a scribe): its bevelled blade point touches the dashed line that it scribes
    layers: [
      (m, k) => `
      <path d="M12.5 47.5H51.5" fill="none" stroke="${k}" stroke-width="2.8" stroke-linecap="round" stroke-dasharray="4.4 4.2"/>`,
      (m) => `
      <g${KNIFE}>
        <path d="M0 0V-21H-7V-5.25Z" fill="${m}" stroke="${m}" stroke-width="0.8" stroke-linejoin="round"/>
        <rect x="-9" y="-38" width="11" height="19" rx="3" fill="${m}"/>
      </g>`,
    ],
    marks: ink('M-7-10.5 0-5.25M-6.5-35v13M-3.5-36v15M-0.5-34.5v12', KNIFE),
  },
  switchyard: {
    title: 'Switchyard',
    light: ['#4f46e5', '#312e81', '#17153f'],
    dark: ['#818cf8', '#4338ca', '#25226b'],
    tint: '#e0e7ff',
    // a rail switch: one track in, two tracks out, a state at every end
    flat: `
    <g opacity="0.45"><path d="M32 38C32 27 20 28 20 17" fill="none" stroke="url(#f)" stroke-width="5" stroke-linecap="round"/><circle cx="20" cy="16" r="5.25" fill="url(#f)"/></g>`,
    layers: [
      (m) => `
      <path d="M32 50V38C32 27 44 28 44 17" fill="none" stroke="${m}" stroke-width="5" stroke-linecap="round"/>
      <circle cx="32" cy="49.5" r="5.25" fill="${m}"/>
      <circle cx="44" cy="16" r="5.25" fill="${m}"/>`,
    ],
    marks: ink('M46.2 16a2.2 2.2 0 1 1-4.4 0 2.2 2.2 0 0 1 4.4 0ZM34.2 49.5a2.2 2.2 0 1 1-4.4 0 2.2 2.2 0 0 1 4.4 0Z'),
  },
  'ember-marquetry': {
    title: 'Marquetry',
    light: ['#0f766e', '#134e4a', '#042f2e'],
    dark: ['#14b8a6', '#115e59', '#073b38'],
    tint: '#ccfbf1',
    // a marquetry star: eight inlaid points in two veneers
    layers: [
      (m, k, side) => `
      <g${STAR}>
        <path d="M49 15 37 31l-5 1 1-5ZM49 49 33 37l-1-5 5 1ZM15 49 27 33l5-1-1 5ZM15 15 31 27l1 5-5-1Z" fill="${side ? m : '#5eead4'}"/>
        <path d="M32 8l4 20-4 4-4-4ZM56 32 36 36l-4-4 4-4ZM32 56 28 36l4-4 4 4ZM8 32l20-4 4 4-4 4Z" fill="${m}"/>
      </g>`,
    ],
    marks: ink('M32 10v44M10 32h44M17.5 17.5l29 29M46.5 17.5l-29 29', STAR),
  },
  jig: {
    title: 'Jig',
    light: ['#0ea5e9', '#075985', '#082f49'],
    dark: ['#38bdf8', '#0369a1', '#0a3a5c'],
    tint: '#e0f2fe',
    // a clamp: a fixed frame, a screw through its lower arm, and the one part it holds
    flat: `
    <g opacity="0.6"><path d="M23 39.5V53M17 53H29M19.5 39H26.5" fill="none" stroke="url(#f)" stroke-width="3.4" stroke-linecap="round"/></g>`,
    layers: [
      (m, k) => `
      <path d="M23 21.5V13.5H46V45.5H23" fill="none" stroke="${m}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="15" y="25.75" width="16" height="10" rx="2.5" fill="${k}"/>`,
    ],
    marks: ink('M21.5 42.4l3-1M21.5 49.2l3-1M21.5 51.4l3-1') + shine('M17.6 27.9h10.8'),
  },
  benchdog: {
    title: 'Benchdog',
    light: ['#22c55e', '#14532d', '#052e16'],
    dark: ['#4ade80', '#15803d', '#07391c'],
    tint: '#dcfce7',
    // a bench top in section with two holes; two short square dogs hold one board between them
    layers: [
      (m, k) => `
      <rect x="16" y="22" width="5.5" height="23.5" rx="1.3" fill="${k}"/>
      <rect x="42.5" y="22" width="5.5" height="23.5" rx="1.3" fill="${k}"/>`,
      (m) => `
      <path d="M12 32h3v13.5h-3a2.5 2.5 0 0 1-2.5-2.5v-8.5a2.5 2.5 0 0 1 2.5-2.5ZM22.5 32h19v13.5h-19ZM49 32h3a2.5 2.5 0 0 1 2.5 2.5v8.5a2.5 2.5 0 0 1-2.5 2.5h-3Z" fill="${m}"/>
      <rect x="22.5" y="24.5" width="19" height="6.5" rx="1.5" fill="${m}"/>`,
    ],
    marks: ink('M25.5 36h13M27 39h10M25 42h14M25.5 27.8h13') + shine('M17.4 24.2h2.7M43.9 24.2h2.7'),
  },
  till: {
    title: 'Till',
    // brass, as on an old shop till: amber is Joinery's color
    light: ['#ca8a04', '#713f12', '#422006'],
    dark: ['#facc15', '#a16207', '#4a2507'],
    tint: '#fef3c7',
    // the front of a till drawer with its keyhole: the drawer keeps the values safe. The keyhole
    // is a hole, so it has no side, and it is in the dark color, so it reads at 16 px.
    layers: [
      (m) => `
      <rect x="11.5" y="19" width="41" height="28" rx="4" fill="${m}"/>`,
      (m, k, side) =>
        side
          ? ''
          : `
      <g class="d" fill="currentColor"><circle cx="32" cy="30.6" r="3.4"/><path d="M30.3 32.4h3.4l1 6.6h-5.4Z"/></g>`,
    ],
    marks:
      ink('M17.7 23h28.6a2.2 2.2 0 0 1 2.2 2.2v15.6a2.2 2.2 0 0 1-2.2 2.2H17.7a2.2 2.2 0 0 1-2.2-2.2V25.2a2.2 2.2 0 0 1 2.2-2.2Z') +
      shine('M14.2 21.2h35.6'),
  },
  skillsaw: {
    title: 'Skillsaw',
    // steel, as a saw blade is: rose is Meridian's color
    light: ['#64748b', '#334155', '#0f172a'],
    dark: ['#94a3b8', '#475569', '#1e293b'],
    tint: '#f1f5f9',
    // a circular saw blade: a disc with raked teeth and an arbor hole
    layers: [
      (m) => `
      <path d="${blade(8, 21.5, 15, 6)}" fill="${m}" fill-rule="evenodd" stroke="${m}" stroke-width="1" stroke-linejoin="round"/>`,
    ],
    marks: ink('M41.5 32a9.5 9.5 0 1 1-19 0 9.5 9.5 0 0 1 19 0Z'),
  },
  dovetail: {
    title: 'Dovetail',
    // cyan, as a live wire is: sky is Jig's color and teal is Real Enums' color
    light: ['#06b6d4', '#155e75', '#083344'],
    dark: ['#22d3ee', '#0e7490', '#0b3b4a'],
    tint: '#cffafe',
    // a dovetail joint seen from the end: the top board, and the bottom board's one tail locked
    // into it. A small gap shows that each board keeps its own shape.
    layers: [
      (m) => `
      <path d="M16 13H48a4 4 0 0 1 4 4V35.2H39.14L44.14 21.2H19.86L24.86 35.2H12V17a4 4 0 0 1 4-4Z" fill="${m}"/>`,
      (m, k) => `
      <path d="M12 36.8H27.14L22.14 22.8H41.86L36.86 36.8H52V47a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4Z" fill="${k}"/>`,
    ],
    marks: ink('M16 17h12M32 17h16M15.5 27h4.5M45 27h4M15.5 31.5h6M43.5 31.5h5M28.5 26.5v20M35.5 26.5v20M18 40.5v7M46 40.5v7') + shine('M25 24.2h14'),
  },
  foreman: {
    title: 'Foreman',
    // blue, as a blueprint is: sky is Jig's color and indigo is Switchyard's
    light: ['#3b82f6', '#1e3a8a', '#172554'],
    dark: ['#60a5fa', '#1e40af', '#1c2d6b'],
    tint: '#dbeafe',
    // a foreman's clipboard: the board, its clip, two open tasks, and one task checked off
    flat: `
    <g opacity="0.5"><path d="M21.5 26h21M21.5 31.5h13" fill="none" stroke="url(#f)" stroke-width="3" stroke-linecap="round"/></g>`,
    layers: [
      (m, k, side) => `
      <rect x="15" y="16.5" width="34" height="36" rx="5" fill="${side ? 'none' : '#fff'}" fill-opacity="0.16" stroke="${m}" stroke-width="3.5"/>
      <rect x="24" y="11" width="16" height="9" rx="2.5" fill="${m}"/>`,
      (m, k) => `
      <path d="M22 42 27 47l11-11.5" fill="none" stroke="${k}" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/>`,
    ],
    marks: ink('M28 15.5h8') + shine('M32.4 36.7l4.2-4.4'),
  },
  kiln: {
    title: 'Kiln',
    // fired clay, in the amber of the Kiln livery: darker than Joinery and Till, so the three differ
    light: ['#d97706', '#78350f', '#451a03'],
    dark: ['#f59e0b', '#92400e', '#4a1d06'],
    tint: '#fef3c7',
    // fire: yellow to red, so the flame reads on the amber tile
    accent: ['#fef08a', '#dc2626'],
    // a kiln: the brick arch on its floor, and the flame inside that fires the work
    layers: [
      (m, k, side) => `
      <path d="M17.5 48.5V31a14.5 14.5 0 0 1 29 0V48.5" fill="${side ? 'none' : '#fff'}" fill-opacity="0.16" stroke="${m}" stroke-width="4" stroke-linejoin="round"/>
      <path d="M12.5 50.5H51.5" fill="none" stroke="${m}" stroke-width="4" stroke-linecap="round"/>`,
      (m, k) => `
      <path d="M32 46.5c-4.6 0-7.6-3.1-7.6-7.3 0-3.6 2.2-5.8 3.5-8.6.5 2 1.5 3.2 2.7 3.8-.3-4.2 1.6-7.6 4.3-10 -.4 3.7 1.3 6.1 2.9 8.3 1.4 2 2.3 3.8 2.3 6.5 0 4.2-3.1 7.3-8.1 7.3Z" fill="${k}"/>`,
    ],
    marks: ink('M20.5 22.5l3 2.4M32 16.5v3.8M43.5 22.5l-3 2.4') + shine('M35.3 27.5c-.2 1.8.4 3.2 1.3 4.4'),
  },
  spline: {
    title: 'Spline',
    // magenta, as a pen plotter draws: fuchsia is Lattice's color and rose is Meridian's
    light: ['#db2777', '#831843', '#500724'],
    dark: ['#f472b6', '#be185d', '#5c0a33'],
    tint: '#fce7f3',
    // two nodes of a flowchart and the curved edge between them: the edge is what Spline draws,
    // so it and its two handles are in the accent
    layers: [
      (m) => `
      <rect x="10.5" y="13" width="19" height="14" rx="3.5" fill="${m}"/>
      <rect x="34.5" y="37" width="19" height="14" rx="3.5" fill="${m}"/>`,
      (m, k) => `
      <path d="M29.5 20C42 20 22 44 34.5 44" fill="none" stroke="${k}" stroke-width="3.6" stroke-linecap="round"/>
      <circle cx="29.5" cy="20" r="2.8" fill="${k}"/>
      <circle cx="34.5" cy="44" r="2.8" fill="${k}"/>`,
    ],
    marks: ink('M14.5 20h8') + ink('M38.5 44h8') + shine('M31.2 18.6c2.6 0.2 4.2 1 5.2 2.4'),
  },
  lumberyard: {
    title: 'Lumberyard',
    // planed wood, the livery of the Lumberyard site: a muted brown, not the bright amber of Kiln
    light: ['#b07a45', '#6b4423', '#2a1a0d'],
    dark: ['#d9a46c', '#8a5a2b', '#2e1d0e'],
    tint: '#f6ead9',
    // a stack of three boards, the pages, and a comment bubble on top: the comment is what
    // Lumberyard holds, so the bubble is in the accent
    layers: [
      (m) => `
      <rect x="10.5" y="27" width="34" height="7.5" rx="2.4" fill="${m}"/>
      <rect x="16" y="36.5" width="34" height="7.5" rx="2.4" fill="${m}"/>
      <rect x="10.5" y="46" width="34" height="7.5" rx="2.4" fill="${m}"/>`,
      (m, k) => `
      <rect x="29" y="10.5" width="24.5" height="12.5" rx="4" fill="${k}"/>
      <path d="M34.5 22.5L33 28L40.5 22.5Z" fill="${k}"/>`,
    ],
    marks: ink('M15 30.8h13M21 40.3h15M15 49.8h11') + shine('M32.5 12.6c3.4-.3 7.2-.3 10.6 0'),
  },
  veneer: {
    title: 'Veneer',
    // red, the one hue that no other tool has
    light: ['#dc2626', '#7f1d1d', '#450a0a'],
    dark: ['#f87171', '#b91c1c', '#4c0d0d'],
    tint: '#fee2e2',
    // a solid block with a thin sheet on it that lifts at one edge: the block is the Ember app,
    // the sheet is the HTML that Veneer renders on the server, so the sheet is in the accent
    layers: [
      (m) => `
      <rect x="11" y="27" width="42" height="23" rx="3.5" fill="${m}"/>`,
      (m, k) => `
      <path d="M13 21.5H41c4.5 0 8-2.2 10-6.5" fill="none" stroke="${k}" stroke-width="4.4" stroke-linecap="round"/>`,
    ],
    marks: ink('M16.5 34h15M22.5 39.5h18M16.5 45h11') + shine('M18 20.2h12'),
  },
  truss: {
    title: 'Truss',
    // rust, the red-oxide primer of structural steel: the Truss livery, which no other tool uses
    light: ['#9a3412', '#7c2d12', '#3b1306'],
    dark: ['#c2410c', '#9a3412', '#4a1a08'],
    tint: '#ffedd5',
    // a Warren truss: two chords and the zigzag webs between them. The gusset plate at the
    // center joint is where the members meet, the point that the solver fixes, so it is in the accent
    layers: [
      (m) => `
      <path d="M18.5 23H45.5M12 42H52" fill="none" stroke="${m}" stroke-width="4" stroke-linecap="round"/>
      <path d="M12 42 18.5 23 25 42 32 23 39 42 45.5 23 52 42" fill="none" stroke="${m}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`,
      (m, k) => `
      <rect x="26.5" y="17.5" width="11" height="10" rx="2.4" fill="${k}"/>`,
    ],
    marks: ink('M14.5 42h7M42.5 42h7') + shine('M28.5 19.2h7'),
  },
  inlay: {
    title: 'Inlay',
    // emerald: the Inlay livery. Benchdog green is lighter and more yellow
    light: ['#10b981', '#065f46', '#022c22'],
    dark: ['#34d399', '#047857', '#053b2c'],
    tint: '#d1fae5',
    // an inlay: a panel with a diamond of a different wood set into it, flush. A small gap shows
    // that each piece keeps its own grain. The diamond is the document that Inlay holds, so it is
    // in the accent
    layers: [
      (m) => `
      <path d="M14 14H50a4 4 0 0 1 4 4V46a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4V18a4 4 0 0 1 4-4ZM32 17.6 17.6 32 32 46.4 46.4 32Z" fill="${m}" fill-rule="evenodd"/>`,
      (m, k) => `
      <rect x="-8.5" y="-8.5" width="17" height="17" rx="2.4" fill="${k}" transform="translate(32 32) rotate(45)"/>`,
    ],
    marks: ink('M14 19.5h9M41 19.5h9M14 44.5h9M41 44.5h9M14 25h3.5M46.5 39h3.5') + shine('M26.6 24.6l3.6-3.6'),
  },
  ledger: {
    title: 'Ledger',
    // sage, the green of ledger paper and the Ledger livery. Inlay emerald is darker and more
    // blue, and Benchdog green is more yellow
    light: ['#4fae74', '#1d6640', '#0c3520'],
    dark: ['#8fd6a6', '#2b8152', '#14532d'],
    tint: '#dcfce7',
    // a ledger page, tall and narrow: three ruled lines of entries, then an amber double rule
    // under the total. The total is the state that Ledger folds from the events, so the rule is
    // in the accent
    layers: [
      (m, k, side) => `
      <rect x="17" y="11" width="30" height="40" rx="3.5" fill="${m}"/>${
        side ? '' : '<path class="d" d="M22 19H42M22 25.5H42M22 32H42" fill="none" stroke="currentColor" stroke-opacity="0.62" stroke-width="2.6" stroke-linecap="round"/>'
      }`,
      (m, k) => `
      <path d="M28 40H42M28 45H42" fill="none" stroke="${k}" stroke-width="2.8" stroke-linecap="round"/>`,
    ],
    marks: ink('M34 15.5V35.5') + shine('M29 38.9h4'),
  },
  biscuit: {
    title: 'Biscuit',
    // purple, the Biscuit livery. Harnessed violet is more blue, and Lattice fuchsia is more pink
    light: ['#9333ea', '#581c87', '#2e0f4d'],
    dark: ['#c084fc', '#7e22ce', '#3b1466'],
    tint: '#f3e8ff',
    // a biscuit joint: two boards, edge to edge, and the oval wafer that sits across the seam.
    // The boards are the app and a service. The wafer is the connector that Biscuit makes, so it
    // is in the accent
    layers: [
      (m) => `
      <rect x="10.5" y="15" width="19.5" height="34" rx="3" fill="${m}"/>
      <rect x="34" y="15" width="19.5" height="34" rx="3" fill="${m}"/>`,
      (m, k) => `
      <path d="M18.5 32C22.5 24.6 27 22.5 32 22.5S41.5 24.6 45.5 32C41.5 39.4 37 41.5 32 41.5S22.5 39.4 18.5 32Z" fill="${k}"/>`,
    ],
    marks: ink('M15 21v22M20.5 44.5v-6M43.5 19.5v6M49 21v22') + shine('M24.5 28.6c4.6-3.2 10.4-3.2 15 0'),
  },
  railyard: {
    title: 'Railyard',
    // purple, the hue between Harnessed violet and Lattice fuchsia, which no other tool uses
    light: ['#9333ea', '#581c87', '#2e0a4a'],
    dark: ['#a855f7', '#6b21a8', '#3b0764'],
    tint: '#f3e8ff',
    // a shipping container on a flat wagon on a rail. The container is the image that Railyard
    // deploys, so it is in the accent
    layers: [
      (m) => `
      <path d="M11 49H53" fill="none" stroke="${m}" stroke-width="2.8" stroke-linecap="round"/>
      <rect x="12" y="37" width="40" height="5" rx="1.6" fill="${m}"/>
      <circle cx="20" cy="45" r="3.6" fill="${m}"/>
      <circle cx="44" cy="45" r="3.6" fill="${m}"/>`,
      (m, k) => `
      <rect x="15" y="17" width="34" height="18" rx="2.6" fill="${k}"/>`,
    ],
    marks: ink('M22 21v10M28.5 21v10M35 21v10M41.5 21v10') + shine('M18.5 18.7h10'),
  },
};

// The Workbench mark has two copies on the site. Each library gem has one.
const OUT = {
  'ember-workbench': ['../../images/logo.svg', '../../../images/ember-workbench.svg'],
};
// The favicon is the same gem at a lower level of detail: no material marks, and the icon is
// 12% larger, so it reads at 16 px. The site uses the Workbench one. The others are the
// source for the copies in each library.
const GROW = 'translate(32 32) scale(1.12) translate(-32 -32) ';
const FAVICON = { 'ember-workbench': ['../../images/favicon.svg'] };

for (const [name, spec] of Object.entries(gems)) {
  const svg = gem(spec);
  assert(!svg.includes('undefined'), `${name}: a value is missing from the spec`);
  assert(!svg.includes('${'), `${name}: a paint did not go into the markup`);
  for (const file of OUT[name] ?? [`../../images/logos/${name}.svg`]) {
    writeFileSync(new URL(file, import.meta.url), svg);
  }
  for (const file of FAVICON[name] ?? [`./favicons/${name}.svg`]) {
    writeFileSync(new URL(file, import.meta.url), gem({ ...spec, marks: '' }, GROW));
  }
}

// ---------------------------------------------------------------------------------------------
// The host gems: one for each host of ../../works-on/hosts.json, the frameworks, services and
// stores that a Workbench package plugs into. They follow the motif, with three changes:
// - The colours keep the hue of the host. They are not its brand colours, and no gem copies a logo.
// - A framework or a runtime shows a monogram (monograms.json: Inter ExtraBold as paths, written
//   by monograms.py). Any other host shows the object of its kind, so two search engines differ
//   only in hue, and the rack names each gem under it.
// - Each host gem has the amber socket at the bottom: the place where a Workbench package plugs in.
const SOCKET = (m, k) => `
      <rect x="21" y="46" width="22" height="4.6" rx="2.3" fill="${k}"/>`;
const monograms = JSON.parse(readFileSync(new URL('./monograms.json', import.meta.url), 'utf8'));
const stroke = (m, d, w) =>
  `<path d="${d}" fill="none" stroke="${m}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const GLYPHS = {
  // the two letters of a framework or a runtime
  mono: (host) => {
    const d = monograms[host.monogram];
    assert(d, `${host.id}: run monograms.py for "${host.monogram}"`);
    return { layers: [(m) => `
      <path d="${d}" fill="${m}"/>`, SOCKET] };
  },
  // a database or a query layer: a cylinder with two rings
  db: () => ({
    layers: [(m) => `
      <path d="M19.5 17.5c0-2.8 5.6-5 12.5-5s12.5 2.2 12.5 5v19.5c0 2.8-5.6 5-12.5 5s-12.5-2.2-12.5-5Z" fill="${m}"/>`, SOCKET],
    marks: ink('M19.5 17.5c0 2.8 5.6 5 12.5 5s12.5-2.2 12.5-5M19.5 24.5c0 2.8 5.6 5 12.5 5s12.5-2.2 12.5-5M19.5 31.5c0 2.8 5.6 5 12.5 5s12.5-2.2 12.5-5'),
  }),
  // a search engine: a lens
  lens: () => ({
    layers: [(m) => `
      <circle cx="28.5" cy="24" r="9.2" fill="none" stroke="${m}" stroke-width="5"/>${stroke(m, 'M35.3 30.8 41.5 37', 6)}`, SOCKET],
  }),
  // the browser: a window with its title bar
  window: () => ({
    layers: [(m) => `
      <rect x="15" y="14" width="34" height="27" rx="4" fill="${m}"/>`, SOCKET],
    marks: ink('M15.5 20.5h33M19 17.3h.1M22 17.3h.1M25 17.3h.1'),
  }),
  // an identity provider: a person
  badge: () => ({
    layers: [(m) => `
      <circle cx="32" cy="21.5" r="7.6" fill="${m}"/>
      <path d="M17.5 41.5c0-7.9 6.5-12.5 14.5-12.5s14.5 4.6 14.5 12.5Z" fill="${m}"/>`, SOCKET],
  }),
  // a platform or a cloud: a cloud
  cloud: () => ({
    layers: [(m) => `
      <path d="M22.5 40h19.5a8 8 0 0 0 1-15.9 10.5 10.5 0 0 0-20.2-2.3A9.1 9.1 0 0 0 22.5 40Z" fill="${m}"/>`, SOCKET],
  }),
  // a secret store: a key
  key: () => ({
    layers: [(m) => `
      <circle cx="23.5" cy="27" r="7.6" fill="none" stroke="${m}" stroke-width="5"/>${stroke(m, 'M31 27h14M40.5 27v7M45 27v5', 4.8)}`, SOCKET],
  }),
  // a policy engine: a shield
  shield: () => ({
    layers: [(m) => `
      <path d="M32 12.5 45.5 17.8v9.8c0 8.4-5.7 14.2-13.5 17-7.8-2.8-13.5-8.6-13.5-17v-9.8Z" fill="${m}"/>`, SOCKET],
    marks: ink('M26.5 28.5l3.9 3.9 7.4-7.4'),
  }),
  // telemetry: a pulse
  pulse: () => ({ layers: [(m) => `
      ${stroke(m, 'M13.5 30.5h8.5l4.2-9.5 6.3 18.5 4.8-12 2.7 3h10.5', 4.6)}`, SOCKET] }),
  // feature flags: a flag on a pole
  flag: () => ({
    layers: [(m) => `
      <rect x="19" y="12" width="4.4" height="31" rx="2.2" fill="${m}"/>
      <path d="M22.5 14h21l-4.8 7.5 4.8 7.5h-21Z" fill="${m}"/>`, SOCKET],
  }),
  // a realtime service: a source and two waves
  waves: () => ({ layers: [(m) => `
      <circle cx="32" cy="36" r="4.6" fill="${m}"/>${stroke(m, 'M24.5 28.5a10.6 10.6 0 0 1 15 0M19 23a18.4 18.4 0 0 1 26 0', 4.4)}`, SOCKET] }),
  // a job runner: a queue of three jobs
  queue: () => ({
    layers: [(m) => `
      <rect x="17" y="13.5" width="30" height="7" rx="2.5" fill="${m}"/>
      <rect x="17" y="23.5" width="30" height="7" rx="2.5" fill="${m}"/>
      <rect x="17" y="33.5" width="30" height="7" rx="2.5" fill="${m}"/>`, SOCKET],
  }),
  // a model provider: a spark
  spark: () => ({
    layers: [(m) => `
      <path d="M32 11.5c1.8 10.4 4.6 13.2 15 15-10.4 1.8-13.2 4.6-15 15-1.8-10.4-4.6-13.2-15-15 10.4-1.8 13.2-4.6 15-15Z" fill="${m}"/>`, SOCKET],
  }),
};
// A colour, mixed with white (t > 0) or with black (t < 0).
const mix = (hex, t) => {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(t > 0 ? v + (255 - v) * t : v * (1 + t)));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
};
const { hosts } = JSON.parse(readFileSync(new URL('../../works-on/hosts.json', import.meta.url), 'utf8'));
mkdirSync(new URL('../../images/hosts/', import.meta.url), { recursive: true });
for (const host of hosts) {
  const glyph = GLYPHS[host.glyph];
  assert(glyph, `${host.id}: no glyph "${host.glyph}"`);
  const [a, b] = host.colors;
  const svg = gem({
    title: host.name,
    light: [a, b, mix(b, -0.55)],
    dark: [mix(a, 0.15), mix(b, 0.12), mix(b, -0.45)],
    tint: mix(a, 0.85),
    ...glyph(host),
  });
  assert(!svg.includes('undefined'), `${host.id}: a value is missing from the spec`);
  writeFileSync(new URL(`../../images/hosts/${host.id}.svg`, import.meta.url), svg);
}
