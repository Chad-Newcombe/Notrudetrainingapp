// Draws the NR wordmark once and renders it into the app icon (light, dark, tinted), the web icons,
// the iOS launch image (light and dark) and the in-app loader. Run: node scripts/brand/render-brand.mjs
// The letters are Space Grotesk 600 outlines (font units, 1000 per em, y up), so rendering needs no font installed.
import { writeFileSync } from "node:fs";
import sharp from "sharp";

const N = { d: "M69.499755859375 0V700H298.80126953125L463.52447509765625 80.900634765625H480.47454833984375V700H598.9253540039062V0H369.62384033203125L204.900634765625 619.2743530273438H187.9505615234375V0Z", adv: 668 };
const R = { d: "M69.499755859375 0V700H368.2501220703125Q434.07513427734375 700 483.1626281738281 677.1749877929688Q532.2501220703125 654.3499755859375 559.5126037597656 612.4374694824219Q586.7750854492188 570.5249633789062 586.7750854492188 513.1749877929688V501.52496337890625Q586.7750854492188 437.12506103515625 556.0751342773438 397.8625793457031Q525.3751831054688 358.60009765625 481.02520751953125 341.47503662109375V324.52496337890625Q520.1502685546875 322.699951171875 542.500244140625 297.9873962402344Q564.8502197265625 273.27484130859375 564.8502197265625 230.57489013671875V0H444.7493896484375V213.67474365234375Q444.7493896484375 239.07464599609375 431.37445068359375 254.42462158203125Q417.99951171875 269.77459716796875 387.9495849609375 269.77459716796875H189.6005859375V0ZM189.6005859375 378.92535400390625H355.6500244140625Q408.07464599609375 378.92535400390625 437.37445068359375 406.3502197265625Q466.67425537109375 433.77508544921875 466.67425537109375 480.32476806640625V489.4498291015625Q466.67425537109375 535.99951171875 437.9619445800781 563.4243774414062Q409.2496337890625 590.8492431640625 355.6500244140625 590.8492431640625H189.6005859375Z", adv: 632 };
const CAP = 700;

/** The wordmark as SVG, its cap-height box starting at (x, top); `em` is the font size in pixels. */
function wordmark(em, x, top, ink, stop, stopAttrs = "") {
  const k = em / 1000;
  const track = -0.04 * em; // tight, like the headlines
  const cap = CAP * k;
  const square = cap * 0.37;
  const gap = square * 0.3;
  const base = top + cap;
  const glyph = (g, gx) => `<path transform="translate(${gx.toFixed(1)} ${base.toFixed(1)}) scale(${k} ${-k})" d="${g.d}" fill="${ink}"/>`;
  const sqX = x + (N.adv + R.adv) * k + track + gap;
  return {
    width: (N.adv + R.adv) * k + track + gap + square,
    cap,
    svg: glyph(N, x) + glyph(R, x + N.adv * k + track)
      + `<rect x="${sqX.toFixed(1)}" y="${(base - square).toFixed(1)}" width="${square.toFixed(1)}" height="${square.toFixed(1)}" fill="${stop}"${stopAttrs}/>`,
  };
}

/** The wordmark centered on a square canvas `size` wide, `share` of its width. */
function centered(size, share, { bg, ink, stop }) {
  const probe = wordmark(1000, 0, 0, ink, stop);
  const em = (size * share) / (probe.width / 1000);
  const fit = wordmark(em, 0, 0, ink, stop);
  const mark = wordmark(em, (size - fit.width) / 2, (size - fit.cap) / 2, ink, stop);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" fill="${bg}"/>${mark.svg}</svg>`;
}

const LIGHT = { bg: "#F2EFEA", ink: "#161514", stop: "#E5532D" };
const DARK = { bg: "#161514", ink: "#F2EFEA", stop: "#F0693F" };
// iOS tints this grayscale version itself; the stop stays a lighter gray so it still reads as the dot.
const TINTED = { bg: "#000000", ink: "#FFFFFF", stop: "#BDBDBD" };
const ICON_SHARE = 0.59;
// The launch image is 2732 square and iOS scales it to fill the screen, so on a phone only the middle
// slice shows; at 0.176 of its width the wordmark is about 40% of a portrait phone's width.
const SPLASH = 2732;
const SPLASH_SHARE = 0.176;

// The App Store rejects icons with an alpha channel.
const png = (svg, file) => sharp(Buffer.from(svg)).removeAlpha().png().toFile(file);
const icons = "ios/App/App/Assets.xcassets/AppIcon.appiconset";
await png(centered(1024, ICON_SHARE, LIGHT), `${icons}/AppIcon-512@2x.png`);
await png(centered(1024, ICON_SHARE, DARK), `${icons}/AppIcon-dark.png`);
await png(centered(1024, ICON_SHARE, TINTED), `${icons}/AppIcon-tinted.png`);
await png(centered(512, ICON_SHARE, LIGHT), "public/icons/icon-512.png");
await png(centered(192, ICON_SHARE, LIGHT), "public/icons/icon-192.png");
const splash = "ios/App/App/Assets.xcassets/Splash.imageset";
await png(centered(SPLASH, SPLASH_SHARE, LIGHT), `${splash}/splash-light.png`);
await png(centered(SPLASH, SPLASH_SHARE, DARK), `${splash}/splash-dark.png`);

// The loader draws the same wordmark at the same size and place, in the app's own theme colors,
// with the stop breathing. Its box is the whole launch image, so CSS sizes it exactly like iOS does.
const loader = wordmark(1000, 0, 0, "currentColor", "var(--app-accent)");
const em = (SPLASH * SPLASH_SHARE) / (loader.width / 1000);
const fit = wordmark(em, 0, 0, "currentColor", "var(--app-accent)");
const mark = wordmark(em, (SPLASH - fit.width) / 2, (SPLASH - fit.cap) / 2, "currentColor", "var(--app-accent)", ' class="boot-stop"');
writeFileSync("lib/brand/boot-art.ts", `// Generated by scripts/brand/render-brand.mjs; edit that script, not this file.
export const BOOT_MARK = ${JSON.stringify(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SPLASH} ${SPLASH}">${mark.svg}</svg>`)};
`);
console.log("Rendered icons, launch images and loader art.");
