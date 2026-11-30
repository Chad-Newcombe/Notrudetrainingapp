// Draws the NR wordmark app icon in light, dark and tinted versions, and the web icons.
// Run: node scripts/brand/render-app-icon.mjs
// The letters are Space Grotesk 600 outlines (font units, 1000 per em, y up), so rendering needs no font installed.
import sharp from "sharp";

const N = { d: "M69.499755859375 0V700H298.80126953125L463.52447509765625 80.900634765625H480.47454833984375V700H598.9253540039062V0H369.62384033203125L204.900634765625 619.2743530273438H187.9505615234375V0Z", adv: 668 };
const R = { d: "M69.499755859375 0V700H368.2501220703125Q434.07513427734375 700 483.1626281738281 677.1749877929688Q532.2501220703125 654.3499755859375 559.5126037597656 612.4374694824219Q586.7750854492188 570.5249633789062 586.7750854492188 513.1749877929688V501.52496337890625Q586.7750854492188 437.12506103515625 556.0751342773438 397.8625793457031Q525.3751831054688 358.60009765625 481.02520751953125 341.47503662109375V324.52496337890625Q520.1502685546875 322.699951171875 542.500244140625 297.9873962402344Q564.8502197265625 273.27484130859375 564.8502197265625 230.57489013671875V0H444.7493896484375V213.67474365234375Q444.7493896484375 239.07464599609375 431.37445068359375 254.42462158203125Q417.99951171875 269.77459716796875 387.9495849609375 269.77459716796875H189.6005859375V0ZM189.6005859375 378.92535400390625H355.6500244140625Q408.07464599609375 378.92535400390625 437.37445068359375 406.3502197265625Q466.67425537109375 433.77508544921875 466.67425537109375 480.32476806640625V489.4498291015625Q466.67425537109375 535.99951171875 437.9619445800781 563.4243774414062Q409.2496337890625 590.8492431640625 355.6500244140625 590.8492431640625H189.6005859375Z", adv: 632 };
const CAP = 700;

/** One icon: background, letters, and the orange stop sitting on the baseline. */
function icon({ size = 1024, bg, ink, stop, transparent = false }) {
  const em = size * 0.383; // font size: cap height is about 27% of the icon
  const k = em / 1000;
  const track = -0.04 * em; // tight, like the headlines
  const square = CAP * k * 0.37;
  const gap = square * 0.3;
  const width = (N.adv + R.adv) * k + track + gap + square;
  const x = (size - width) / 2;
  const base = size / 2 + (CAP * k) / 2;
  const glyph = (g, gx) => `<path transform="translate(${gx.toFixed(1)} ${base.toFixed(1)}) scale(${k} ${-k})" d="${g.d}" fill="${ink}"/>`;
  const sqX = x + (N.adv + R.adv) * k + track + gap;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">`
    + (transparent ? "" : `<rect width="${size}" height="${size}" fill="${bg}"/>`)
    + glyph(N, x) + glyph(R, x + N.adv * k + track)
    + `<rect x="${sqX.toFixed(1)}" y="${(base - square).toFixed(1)}" width="${square.toFixed(1)}" height="${square.toFixed(1)}" fill="${stop}"/></svg>`;
}

const LIGHT = { bg: "#F2EFEA", ink: "#161514", stop: "#E5532D" };
const DARK = { bg: "#161514", ink: "#F2EFEA", stop: "#F0693F" };
// iOS tints this grayscale version itself; the stop stays a lighter gray so it still reads as the dot.
const TINTED = { bg: "#000000", ink: "#FFFFFF", stop: "#BDBDBD" };

// The App Store rejects icons with an alpha channel.
const png = (svg, file) => sharp(Buffer.from(svg)).removeAlpha().png().toFile(file);
const dir = "ios/App/App/Assets.xcassets/AppIcon.appiconset";
await png(icon(LIGHT), `${dir}/AppIcon-512@2x.png`);
await png(icon(DARK), `${dir}/AppIcon-dark.png`);
await png(icon(TINTED), `${dir}/AppIcon-tinted.png`);
await png(icon({ ...LIGHT, size: 512 }), "public/icons/icon-512.png");
await png(icon({ ...LIGHT, size: 192 }), "public/icons/icon-192.png");
console.log("icons written");
