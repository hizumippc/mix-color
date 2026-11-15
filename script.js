/* いろまぜデコケーキ
   サーバーなしで動くカラーコード練習ゲーム。問題は毎回ランダムに作ります。 */

const CONFIG = {
  // 公開したページのURL（シェアのリンクに使います）
  publicUrl: "https://hizumippc.github.io/mix-color/",
  rounds: 10,
  hashtags: ["いろまぜデコケーキ", "カラーコード", "Webデザイン"],
};

/* 点数のルール（1問100点） */
const SCORE = {
  mixPerStep: 4,   // 混ぜる問題：赤・緑・青のズレ1段階ごとに -4点
  pickRetry: 50,   // 選ぶ問題：2回目で正解なら50点（1回目なら100点）
  hint: 10,        // ヒント：-10点
};

/* ---------- Googleアナリティクス（タグは index.html の head に直接書いています） ---------- */
function track(name, params) {
  if (typeof window.gtag === "function") window.gtag("event", name, params || {});
}

/* ---------- 乱数（同じシードなら同じ問題になる） ---------- */
function hashSeed(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return h >>> 0;
}
function makeRng(seedStr) {
  let a = hashSeed(seedStr);
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function newSeed() { return Math.random().toString(36).slice(2, 10); }
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const randInt = (rng, min, max) => min + Math.floor(rng() * (max - min + 1));
function shuffle(rng, arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/* ---------- 色のどうぐ ---------- */
const HEX = "0123456789ABCDEF";
const CH_NAMES = ["赤", "緑", "青"];
const short = (c) => "#" + c.map((v) => HEX[v]).join("");
const long = (c) => "#" + c.map((v) => HEX[v] + HEX[v]).join("");
const diffSum = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0);
const sameColor = (a, b) => diffSum(a, b) === 0;
function amountWord(v) {
  if (v === 0) return "なし";
  if (v <= 4) return "少し";
  if (v <= 9) return "半分くらい";
  if (v <= 13) return "多め";
  return "いっぱい";
}
function describe(c) {
  return c.map((v, i) => `${CH_NAMES[i]}<code>${HEX[v]}</code>（${amountWord(v)}）`).join("・");
}

/* ---------- お客さんと問題 ---------- */
const CUSTOMERS = [
  ["うさぎ", "うさぎさん"], ["くま", "くまさん"], ["ねこ", "ねこさん"], ["いぬ", "いぬさん"], ["ひつじ", "ひつじさん"],
  ["きつね", "きつねさん"], ["ぶた", "ぶたさん"], ["ひよこ", "ひよこさん"], ["ねずみ", "ねずみさん"], ["かえる", "かえるさん"],
];
// 注文のセリフは「この色のクリーム〜」に統一し、語尾だけ変える
const ENDINGS = ["でお願いします！", "でお願い！", "でデコレーションして！", "にして！", "で作って！"];
const BODIES = [
  { name: "バニラ", side: "#fff3e3", top: "#fffaf2" },
  { name: "チョコ", side: "#8a5a40", top: "#a06c50" },
  { name: "チーズ", side: "#f7dca4", top: "#fbe9c4" },
  { name: "いちご", side: "#ffd9e2", top: "#ffe8ee" },
];
const START = [15, 15, 15]; // まっ白な生クリームからスタート

function randomColor(rng, levels) {
  for (;;) {
    const c = [0, 1, 2].map(() => (levels ? pick(rng, levels) : randInt(rng, 0, 15)));
    const flat = c[0] === c[1] && c[1] === c[2];
    if (!flat && diffSum(c, START) >= 6) return c;
  }
}
function shifted(rng, c, minD, maxD, chCount) {
  const out = c.slice();
  const chs = shuffle(rng, [0, 1, 2]).slice(0, chCount);
  chs.forEach((ch) => {
    const d = randInt(rng, minD, maxD);
    let v = out[ch] + (rng() < 0.5 ? d : -d);
    if (v < 0 || v > 15) v = out[ch] + (v < 0 ? d : -d);
    out[ch] = Math.max(0, Math.min(15, v));
  });
  return out;
}
function makeChoices(rng, target, count, hard) {
  const list = [target];
  let guard = 0;
  while (list.length < count && guard++ < 500) {
    const c = hard ? shifted(rng, target, 2, 4, randInt(rng, 1, 2)) : shifted(rng, target, 6, 10, randInt(rng, 1, 2));
    const minGap = hard ? 2 : 6;
    if (list.every((x) => diffSum(x, c) >= minGap)) list.push(c);
  }
  return shuffle(rng, list);
}

/* 1〜3問目：混ぜる（色は0・8・Fだけ）／4〜5問目：選ぶ（ちがいが大きい）
   6〜8問目：混ぜる（どの色も）／9〜10問目：選ぶ（ちがいが小さい） */
function freshColor(rng, levels, used) {
  for (let k = 0; k < 50; k++) {
    const c = randomColor(rng, levels);
    if (!used.some((u) => diffSum(u, c) < 3)) { used.push(c); return c; }
  }
  const c = randomColor(rng, levels); used.push(c); return c;
}
function makeRound(rng, i, usedCustomers, usedColors) {
  let who;
  do { who = pick(rng, CUSTOMERS); } while (usedCustomers.has(who[1]) && usedCustomers.size < CUSTOMERS.length);
  usedCustomers.add(who[1]);
  const base = { who, ending: pick(rng, ENDINGS), body: pick(rng, BODIES) };
  if (i < 3) return { ...base, type: "mix", target: freshColor(rng, [0, 8, 15], usedColors) };
  if (i < 5) { const t = freshColor(rng, [0, 4, 8, 12, 15], usedColors); return { ...base, type: "pick", target: t, choices: makeChoices(rng, t, 3, false) }; }
  if (i < 8) return { ...base, type: "mix", target: freshColor(rng, null, usedColors) };
  const t = freshColor(rng, null, usedColors);
  return { ...base, type: "pick", target: t, choices: makeChoices(rng, t, 4, true) };
}

/* ---------- お客さんの顔（SVG） ---------- */
// 64×64。輪郭線なし・平らな色・もち型の顔・小さい点の目を下の方に離して・ω口
const INK = "#5a4036";
const eyes = (y = 41, dx = 8.5, r = 2.4) => `<circle cx="${32 - dx}" cy="${y}" r="${r}" fill="${INK}"/><circle cx="${32 + dx}" cy="${y}" r="${r}" fill="${INK}"/>`;
const omega = (y = 45) => `<path d="M29 ${y} q1.5 2.2 3 0 q1.5 2.2 3 0" fill="none" stroke="${INK}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`;
const nose = (y = 43.5, rx = 1.8, ry = 1.3) => `<ellipse cx="32" cy="${y}" rx="${rx}" ry="${ry}" fill="${INK}"/>`;
// もち型の顔（横に広く、下がふっくら）
const mochi = (fill, top = 20, w = 24, bottom = 56) =>
  `<path d="M${32 - w} ${bottom - 15} C${32 - w} ${top + 5} ${32 - w * 0.55} ${top} 32 ${top} C${32 + w * 0.55} ${top} ${32 + w} ${top + 5} ${32 + w} ${bottom - 15} C${32 + w} ${bottom - 3} ${32 + w * 0.6} ${bottom} 32 ${bottom} C${32 - w * 0.6} ${bottom} ${32 - w} ${bottom - 3} ${32 - w} ${bottom - 15} Z" fill="${fill}"/>`;

const ANIMALS = {
  うさぎ: () => `
    <path d="M20 26 C14 14 16 4 21 4 C27 4 28 16 27 25 Z" fill="#f5d5d8"/><path d="M21 22 C18 14 19 8 21 8 C24 8 24 15 24 21 Z" fill="#ecb9bf"/>
    <path d="M44 26 C50 14 48 4 43 4 C37 4 36 16 37 25 Z" fill="#f5d5d8"/><path d="M43 22 C46 14 45 8 43 8 C40 8 40 15 40 21 Z" fill="#ecb9bf"/>
    ${mochi("#f5d5d8", 21)}${eyes()}${nose(43.8, 1.5, 1.1)}${omega(45.5)}`,
  ねこ: () => `
    <path d="M10 32 Q9 14 14 12 Q18 12 27 22 Z" fill="#ead9c2"/><path d="M54 32 Q55 14 50 12 Q46 12 37 22 Z" fill="#ead9c2"/>
    <path d="M13.5 16 Q16 15 21 20 L15 25 Z M50.5 16 Q48 15 43 20 L49 25 Z" fill="#d8bf9f"/>
    ${mochi("#ead9c2", 20)}${eyes()}${omega(44.5)}
    <path d="M7 41 L15 42 M7 45 L15 44.5 M57 41 L49 42 M57 45 L49 44.5" stroke="${INK}" stroke-width="1.2" stroke-linecap="round" opacity=".55"/>`,
  いぬ: () => `
    ${mochi("#e8d3b8", 20)}
    <path d="M14 22 C6 22 4 34 6 42 C7 47 13 47 15 42 C17 36 18 28 16 22 Z" fill="#c9ab88"/>
    <path d="M50 22 C58 22 60 34 58 42 C57 47 51 47 49 42 C47 36 46 28 48 22 Z" fill="#c9ab88"/>
    <ellipse cx="32" cy="46" rx="8" ry="6" fill="#f6ecdf"/>${eyes(40, 8)}${nose(43.5, 2.4, 1.8)}${omega(45.8)}`,
  くま: () => `
    <circle cx="15" cy="21" r="7.5" fill="#d2b896"/><circle cx="15" cy="21" r="3.8" fill="#bf9f7a"/>
    <circle cx="49" cy="21" r="7.5" fill="#d2b896"/><circle cx="49" cy="21" r="3.8" fill="#bf9f7a"/>
    ${mochi("#d2b896", 19)}<ellipse cx="32" cy="46" rx="9" ry="6.5" fill="#f1e5d5"/>${eyes(40)}${nose(43.5, 2.4, 1.8)}${omega(45.8)}`,
  ひつじ: () => {
    const wool = [[32, 13], [22, 15], [42, 15], [13, 22], [51, 22], [9, 32], [55, 32], [10, 42], [54, 42], [16, 50], [48, 50], [25, 55], [39, 55]];
    return `${wool.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9" fill="#ebe6de"/>`).join("")}
    <ellipse cx="12" cy="33" rx="6.5" ry="3.6" fill="#ecd5b4" transform="rotate(-18 12 33)"/>
    <ellipse cx="52" cy="33" rx="6.5" ry="3.6" fill="#ecd5b4" transform="rotate(18 52 33)"/>
    ${mochi("#f6e8d3", 26, 17, 54)}
    ${[[25, 25], [32, 23], [39, 25]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6" fill="#ebe6de"/>`).join("")}
    ${eyes(41, 7.5)}${omega(45)}`;
  },
  ぶた: () => `
    <path d="M12 28 Q10 14 15 13 Q20 13 25 21 Z" fill="#f2cfcf"/><path d="M52 28 Q54 14 49 13 Q44 13 39 21 Z" fill="#f2cfcf"/>
    ${mochi("#f2cfcf", 19)}${eyes(39, 9)}
    <ellipse cx="32" cy="45" rx="7.5" ry="5" fill="#e8b4b6"/>
    <ellipse cx="29.5" cy="45" rx="1.4" ry="2" fill="${INK}"/><ellipse cx="34.5" cy="45" rx="1.4" ry="2" fill="${INK}"/>`,
  ひよこ: () => `
    <path d="M32 21 Q27 12 23 14 Q28 17 30 22 Z M32 21 Q31 10 35 8 Q34 14 34 21 Z M32 21 Q37 13 41 15 Q36 17 34 22 Z" fill="#efdc9e"/>
    ${mochi("#f4e6b4", 19)}${eyes(40, 9)}
    <path d="M28.5 43 Q32 40 35.5 43 Q32 47 28.5 43 Z" fill="#e3b77a"/>`,
  ねずみ: () => `
    <circle cx="14" cy="22" r="11" fill="#d9d6d4"/><circle cx="14" cy="22" r="6.5" fill="#ecd3d3"/>
    <circle cx="50" cy="22" r="11" fill="#d9d6d4"/><circle cx="50" cy="22" r="6.5" fill="#ecd3d3"/>
    ${mochi("#d9d6d4", 22, 21)}${eyes(41, 8)}<circle cx="32" cy="45" r="2.2" fill="#d6a3a6"/>
    <path d="M8 43 L16 44 M8 47 L16 46.5 M56 43 L48 44 M56 47 L48 46.5" stroke="${INK}" stroke-width="1.2" stroke-linecap="round" opacity=".5"/>`,
  かえる: () => `
    <circle cx="19" cy="27" r="8.5" fill="#cfdfc2"/><circle cx="45" cy="27" r="8.5" fill="#cfdfc2"/>
    ${mochi("#cfdfc2", 26, 25, 54)}
    <circle cx="19" cy="27" r="2.6" fill="${INK}"/><circle cx="45" cy="27" r="2.6" fill="${INK}"/>
    <path d="M24 44 Q32 49 40 44" fill="none" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>
    <ellipse cx="15" cy="43" rx="3" ry="1.8" fill="#e9c6c6"/><ellipse cx="49" cy="43" rx="3" ry="1.8" fill="#e9c6c6"/>`,
  きつね: () => `
    <path d="M9 32 Q8 10 12 8 Q17 8 28 21 Z" fill="#e8c9a4"/><path d="M55 32 Q56 10 52 8 Q47 8 36 21 Z" fill="#e8c9a4"/>
    <path d="M12 13 Q15 12 22 19 L14 24 Z M52 13 Q49 12 42 19 L50 24 Z" fill="#f7efe4"/>
    ${mochi("#e8c9a4", 19)}
    <path d="M8 41 C14 40 22 42 32 48 C42 42 50 40 56 41 C56 52 46 56 32 56 C18 56 8 52 8 41 Z" fill="#f7efe4"/>
    ${eyes(39, 9)}${nose(46, 2.2, 1.7)}${omega(48)}`,
};
// 絵の大きさ（66）は全員同じ。絵の外枠の中心に合わせて、上下左右の余白をそろえる
const ANIMAL_VIEW = {"うさぎ":"-1 -3 66 66","ねこ":"-1 1 66 66","いぬ":"-1 5 66 66","くま":"-1 1.75 66 66","ひつじ":"-1 1 66 66","ぶた":"-1 1.5 66 66","ひよこ":"-1 -1 66 66","ねずみ":"-1 0.5 66 66","かえる":"-1 3.25 66 66","きつね":"-1 -1 66 66"};
function animalSvg(name) {
  return `<svg viewBox="${ANIMAL_VIEW[name]}" aria-hidden="true">${ANIMALS[name]()}</svg>`;
}

/* ---------- 絵（SVG） ---------- */
function rosette(x, y, s, fill, delay) {
  const anim = delay == null ? "" : ` class="squeeze" style="animation-delay:${delay}ms"`;
  // 星口金でしぼったうず巻きを、ケーキと同じ斜め上から見た形（ふっくらした輪を3段かさねる）
  // 外側の輪郭だけ太線、段の境目と溝は細線。溝は段が小さくなるほど本数を減らして、すき間の幅をそろえる
  const T = 0.42;
  const tiers = [[22, -3, 9, 6], [15.5, -11, 8, 4], [9.5, -18, 7, 3]]; // [半径, 上のふちのy, 輪の高さ, 溝で分ける数]
  const thin = "rgba(0,0,0,.10)";
  const shape = (r, cy, h) => {
    const ry = r * T, by = cy + h;
    return `M${-r * 0.8} ${cy - ry * 0.4} Q${-r * 1.08} ${cy + h * 0.2} ${-r} ${by - ry * 0.2}
      A${r} ${ry} 0 0 0 ${r} ${by - ry * 0.2} Q${r * 1.08} ${cy + h * 0.2} ${r * 0.8} ${cy - ry * 0.4}
      A${r * 0.8} ${ry * 0.8} 0 0 0 ${-r * 0.8} ${cy - ry * 0.4} Z`;
  };
  const lower = (r, cy, h) => { // 段の下側のふち（下の段との境目）
    const ry = r * T, by = cy + h;
    return `M${-r * 0.8} ${cy - ry * 0.4} Q${-r * 1.08} ${cy + h * 0.2} ${-r} ${by - ry * 0.2} A${r} ${ry} 0 0 0 ${r} ${by - ry * 0.2} Q${r * 1.08} ${cy + h * 0.2} ${r * 0.8} ${cy - ry * 0.4}`;
  };
  const tipD = "M-5 -19 C-4 -25 0 -27 4 -30 C2.5 -26 5 -22 5 -19 Q0 -17 -5 -19 Z";
  // 1) 全体の太い輪郭（あとで中を塗りつぶすので、外側だけが残る）
  //    線が重なるところだけ濃くならないよう、まとめて半透明にする
  let out = `<g opacity=".16">` + tiers.map(([r, cy, h]) => `<path d="${shape(r, cy, h)}" stroke="#000" stroke-width="3" stroke-linejoin="round"/>`).join("")
    + `<path d="${tipD}" stroke="#000" stroke-width="3" stroke-linejoin="round"/></g>`;
  // 2) 中の塗り＋細い線
  tiers.forEach(([r, cy, h, n], t) => {
    const ry = r * T, by = cy + h;
    out += `<path d="${shape(r, cy, h)}" fill="${fill}" class="cream"/>`;
    for (let k = 1; k < n; k++) {
      const a = Math.PI * k / n;
      const x0 = -r * 0.85 * Math.cos(a), y0 = cy - ry * 0.2 + ry * 0.5 * Math.sin(a);
      const x1 = -r * Math.cos(a - 0.35), y1 = by - ry * 0.2 + ry * Math.sin(a - 0.35) - 1;
      out += `<path d="M${x0} ${y0} Q${(x0 + x1) / 2 - 1.5} ${(y0 + y1) / 2} ${x1} ${y1}" fill="none" stroke="${thin}" stroke-width="1" stroke-linecap="round"/>`;
    }
    if (t > 0) out += `<path d="${lower(r, cy, h)}" fill="none" stroke="${thin}" stroke-width="1"/>`;
  });
  out += `<path d="${tipD}" fill="${fill}" class="cream"/><path d="M-5 -19 Q0 -17 5 -19" fill="none" stroke="${thin}" stroke-width="1"/>`;
  // 置いた点＝クリームの底のまん中になるよう、全体を少し上にずらす
  return `<g transform="translate(${x} ${y}) scale(${s}) translate(0 -4)"><g${anim}>
    <ellipse cx="0" cy="5" rx="22" ry="6" fill="rgba(0,0,0,.10)"/>
    ${out}
  </g></g>`;
}
function rosetteSpots() {
  const spots = [];
  // 上面（中心 220,146／横140・縦32の楕円）と同じつぶれ方の輪に、6つを等間隔で置く。真ん中に1つ
  // （8つだと、真ん中と前後のクリームがたてに重なって団子に見えるため6つ）
  const RX = 106, RY = RX * 32 / 140;
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    spots.push({ x: 220 + RX * Math.cos(a), y: 146 + RY * Math.sin(a) });
  }
  spots.push({ x: 220, y: 146, center: true });
  return spots;
}
/* cream: null なら点線の目印だけ。bag: しぼり袋の色（混ぜている途中の色） */
function cakeSvg(body, cream, bag, animate, crop) {
  // 奥（上）にあるものから順に描くと、手前のクリームが奥のクリームに重なって自然に見える
  const spots = rosetteSpots().sort((p, q) => p.y - q.y || (p.center ? -1 : 1));
  const draw = (p, i) => cream
    ? rosette(p.x, p.y, p.center ? 1.05 : 0.85, cream, animate ? i * 60 : null)
    : `<ellipse cx="${p.x}" cy="${p.y}" rx="17" ry="6" fill="none" stroke="#c9c9cf" stroke-width="2" stroke-dasharray="4 4"/>`;
  const bagSvg = bag ? `<g transform="translate(372 18) rotate(28)">
      <path d="M-26 0 L26 0 L4 92 L-4 92 Z" fill="#fdfbf8" stroke="#d9c9c0" stroke-width="2"/>
      <path d="M-17 34 L17 34 L4 92 L-4 92 Z" fill="${bag}" class="cream"/>
      <path d="M-5 92 L5 92 L3 106 L-3 106 Z" fill="#c7b7ad"/>
      <rect x="-30" y="-8" width="60" height="12" rx="6" fill="#e9dcd4"/>
    </g>` : "";
  return `<svg viewBox="${crop ? "56 92 328 204" : "0 0 440 300"}" role="img" aria-label="ケーキ">
    <ellipse cx="220" cy="268" rx="196" ry="26" fill="#e9ebee"/>
    <ellipse cx="220" cy="264" rx="196" ry="26" fill="#ffffff" stroke="rgba(0,0,0,.18)" stroke-width="2.4"/>
    <ellipse cx="220" cy="262" rx="160" ry="18" fill="none" stroke="rgba(0,0,0,.07)" stroke-width="1.5"/>
    <path d="M80 146 L80 248 A140 28 0 0 0 360 248 L360 146 A140 32 0 0 0 80 146 Z" fill="none" stroke="rgba(0,0,0,.2)" stroke-width="4.8" stroke-linejoin="round"/>
    <rect x="80" y="146" width="280" height="102" fill="${body.side}"/>
    <ellipse cx="220" cy="248" rx="140" ry="28" fill="${body.side}"/>
    <path d="M80 192 A140 30 0 0 0 360 192 L360 204 A140 30 0 0 1 80 204 Z" fill="rgba(255,255,255,.6)"/>
    <path d="M80 204 A140 30 0 0 0 360 204" fill="none" stroke="rgba(0,0,0,.07)" stroke-width="2"/>
    <ellipse cx="220" cy="146" rx="140" ry="32" fill="${body.top}"/>
    <path d="M80 146 A140 32 0 0 0 360 146" fill="none" stroke="rgba(0,0,0,.12)" stroke-width="1.6"/>
    ${spots.map(draw).join("")}
    ${bagSvg}
  </svg>`;
}
function bowlSvg(fill) {
  return `<svg viewBox="0 0 90 60" aria-hidden="true">
    <path d="M18 30 Q22 8 45 8 Q68 8 72 30 Z" fill="${fill}" stroke="rgba(0,0,0,.14)" stroke-width="2"/>
    <path d="M30 22 Q36 14 46 14" fill="none" stroke="rgba(255,255,255,.6)" stroke-width="3" stroke-linecap="round"/>
    <path d="M6 30 L84 30 Q80 56 45 56 Q10 56 6 30 Z" fill="#fdfbf8" stroke="#d9c9c0" stroke-width="2"/>
  </svg>`;
}

/* ---------- 状態 ---------- */
const $ = (id) => document.getElementById(id);
const state = {
  seed: "", rounds: [], round: 0, results: [], fromShare: false,
  mix: START.slice(), hintUsed: false, misses: 0, done: false,
};
const current = () => state.rounds[state.round];

function showScreen(name) {
  document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("is-active", s.id === "screen-" + name));
  window.scrollTo(0, 0);
}

/* ---------- 1問ぶんの表示 ---------- */
function renderRound() {
  const r = current();
  state.mix = START.slice(); state.hintUsed = false; state.misses = 0; state.done = false;
  $("round-num").textContent = `${state.round + 1} / ${state.rounds.length}`;
  $("score-now").textContent = totalScore();
  $("customer").innerHTML = animalSvg(r.who[0]);

  const bubble = $("bubble");
  if (r.type === "mix") {
    bubble.innerHTML = `<span class="bubble-text"><span class="who">${r.who[1]}の注文</span>この色の<wbr>クリーム<span class="nb">${r.ending}</span></span>
      <span class="want"><span class="swatch" style="background:${long(r.target)}"></span></span>`;
  } else {
    bubble.innerHTML = `<span class="bubble-text"><span class="who">${r.who[1]}の注文</span>このコードの<wbr>色の<wbr>クリーム<span class="nb">${r.ending}</span></span>
      <span class="want"><code class="order-code">${short(r.target)}</code></span>`;
  }

  $("mixer").hidden = r.type !== "mix";
  $("mixer").classList.remove("is-locked");
  $("bowls").hidden = r.type !== "pick";
  $("btn-check").hidden = r.type !== "mix";
  $("btn-next").hidden = true;
  $("compare").hidden = true;
  $("msg").className = "msg";
  $("msg").innerHTML = r.type === "mix"
    ? "つまみで色を混ぜて、「しぼる！」を押そう。"
    : "コードに合うクリームを選ぼう。";

  const hintBtn = $("btn-hint");
  hintBtn.disabled = false;

  if (r.type === "mix") { updateMixer(); }
  else { renderBowls(); }
  renderStage(null);
}

function renderStage(cream, animate) {
  const r = current();
  // 混ぜる問題は、答える前からケーキのクリームといっしょに今の色を見せる（しぼり袋も同じ色）
  const mixing = r.type === "mix" && !cream;
  $("stage").innerHTML = cakeSvg(r.body, mixing ? long(state.mix) : cream, mixing ? long(state.mix) : null, animate);
}

function updateMixer() {
  document.querySelectorAll(".dial").forEach((d) => {
    const ch = Number(d.dataset.ch), v = state.mix[ch];
    const input = d.querySelector("input");
    input.value = v;
    input.style.setProperty("--p", (v / 15 * 100) + "%");
    d.querySelector(".dial-val").textContent = HEX[v];
    const [minus, plus] = d.querySelectorAll(".dial-btn");
    minus.disabled = state.done || v <= 0;
    plus.disabled = state.done || v >= 15;
  });
  if (!state.done) {
    document.querySelectorAll("#stage .cream").forEach((el) => el.setAttribute("fill", long(state.mix)));
  }
}

function renderBowls() {
  const r = current();
  $("bowls").innerHTML = r.choices.map((c, k) => `
    <button type="button" class="bowl" data-k="${k}" aria-label="${k + 1}番のクリーム">
      ${bowlSvg(long(c))}
      <span class="bowl-label">${k + 1}番</span>
      <span class="bowl-code" hidden>${short(c)}</span>
    </button>`).join("");
}

/* ---------- 答え合わせ ---------- */
function mixScore(target, mine) {
  return Math.max(0, 100 - diffSum(target, mine) * SCORE.mixPerStep);
}
function finishRound(score, mine) {
  const r = current();
  const final = Math.max(0, score - (state.hintUsed ? SCORE.hint : 0));
  state.results.push({ score: final, mine, target: r.target, body: r.body });
  state.done = true;
  $("score-now").textContent = totalScore();
  $("btn-check").hidden = true;
  $("btn-hint").disabled = true;
  $("btn-next").hidden = false;
  $("btn-next").textContent = state.round + 1 < state.rounds.length ? "つぎへ" : "結果を見る";
  renderStage(long(mine), true);

  const cmp = $("compare");
  cmp.innerHTML = `
    <div class="compare-item">注文<span class="swatch" style="background:${long(r.target)}"></span><code>${short(r.target)}</code></div>
    <div class="compare-item">あなた<span class="swatch" style="background:${long(mine)}"></span><code>${short(mine)}</code></div>
    <div class="compare-score">${final}<small>点</small></div>`;
  cmp.hidden = false;
  $("btn-next").focus();
}

function check() {
  const r = current();
  if (r.type !== "mix" || state.done) return;
  const mine = state.mix.slice();
  const score = mixScore(r.target, mine);
  const d = diffSum(r.target, mine);
  const msg = $("msg");
  let head;
  if (d === 0) head = "ぴったり！お客さんも大よろこびです。";
  else if (score >= 80) head = "おしい！ほとんど同じ色です。";
  else if (score >= 50) head = "まあまあ。少しちがう色になりました。";
  else head = "ちょっとちがう色になっちゃった…";
  msg.className = "msg " + (score >= 80 ? "ok" : "ng");
  msg.innerHTML = head + explainHtml(r.target, mine);
  $("mixer").classList.add("is-locked");
  finishRound(score, mine);
  updateMixer();
}

function choose(k) {
  const r = current();
  if (r.type !== "pick" || state.done) return;
  const c = r.choices[k];
  const btn = document.querySelector(`.bowl[data-k="${k}"]`);
  const msg = $("msg");
  if (sameColor(c, r.target)) {
    btn.classList.add("is-right");
    revealBowls();
    msg.className = "msg ok";
    msg.innerHTML = (state.misses ? "2回目で正解！" : "正解！") + explainHtml(r.target, null);
    finishRound(state.misses ? SCORE.pickRetry : 100, c);
    return;
  }
  btn.classList.add("is-wrong");
  btn.disabled = true;
  btn.querySelector(".bowl-code").hidden = false;
  state.misses++;
  if (state.misses >= 2) {
    revealBowls();
    msg.className = "msg ng";
    msg.innerHTML = "ざんねん！正しいクリームに色をつけました。" + explainHtml(r.target, null);
    const right = r.choices.findIndex((x) => sameColor(x, r.target));
    document.querySelector(`.bowl[data-k="${right}"]`).classList.add("is-right");
    finishRound(0, c);
  } else {
    msg.className = "msg ng";
    msg.innerHTML = `それは <code>${short(c)}</code> のクリームです。もう一度えらんでみよう（2回目で正解なら${SCORE.pickRetry}点）。`;
  }
}
function revealBowls() {
  document.querySelectorAll(".bowl").forEach((b) => { b.disabled = true; b.querySelector(".bowl-code").hidden = false; });
}

/* 答え合わせのあとの解説 */
function explainHtml(target, mine) {
  let html = `<span class="explain">注文の <code>${short(target)}</code> は ${describe(target)}。<code>${long(target)}</code> と書いても同じ色です。`;
  if (mine && !sameColor(mine, target)) {
    const tips = [0, 1, 2].filter((i) => mine[i] !== target[i]).map((i) =>
      `${CH_NAMES[i]}が${Math.abs(mine[i] - target[i])}段階${mine[i] < target[i] ? "少なかった" : "多かった"}`);
    html += `<br>あなたの色は ${tips.join("、")}です。`;
  }
  return html + "</span>";
}

function hint() {
  const r = current();
  if (state.hintUsed || state.done) return;
  state.hintUsed = true;
  $("btn-hint").disabled = true;
  const msg = $("msg");
  msg.className = "msg";
  if (r.type === "mix") {
    const diffs = [0, 1, 2].map((i) => r.target[i] - state.mix[i]);
    const ch = [0, 1, 2].reduce((a, b) => (Math.abs(diffs[b]) > Math.abs(diffs[a]) ? b : a), 0);
    if (diffs[ch] === 0) msg.innerHTML = `ヒント：もうぴったりです！「しぼる！」を押そう（-${SCORE.hint}点）`;
    else msg.innerHTML = `ヒント：いちばんズレているのは<b>${CH_NAMES[ch]}</b>。もっと${diffs[ch] > 0 ? "増やして" : "減らして"}みよう（-${SCORE.hint}点）`;
  } else {
    msg.innerHTML = `ヒント：<code>${short(r.target)}</code> は ${describe(r.target)}です（-${SCORE.hint}点）`;
  }
}

function next() {
  if (state.round + 1 >= state.rounds.length) { showResult(); return; }
  state.round++;
  renderRound();
}

function totalScore() { return state.results.reduce((a, b) => a + b.score, 0); }

/* ---------- 開始と結果 ---------- */
function startGame(seed) {
  state.seed = seed;
  const rng = makeRng(seed);
  const used = new Set(), colors = [];
  state.rounds = Array.from({ length: CONFIG.rounds }, (_, i) => makeRound(rng, i, used, colors));
  state.round = 0; state.results = [];
  showScreen("game");
  renderRound();
  track("game_start", { seed });
}

function shareUrl() {
  let base = CONFIG.publicUrl;
  if (!base && location.protocol.startsWith("http")) base = location.origin + location.pathname;
  return base ? `${base}?seed=${state.seed}` : "";
}

function titleFor(score) {
  if (score >= 90) return ["看板パティシエ", "色の注文で行列ができる腕前です。"];
  if (score >= 70) return ["パティシエ", "たいていの色はおまかせできます。"];
  if (score >= 40) return ["見習いパティシエ", "コツがつかめてきました。"];
  return ["ケーキ屋さん修行中", "「カラーコードのしくみ」も見てみよう。"];
}

function showResult() {
  const score = Math.round(totalScore() / state.results.length);
  const [title, comment] = titleFor(score);
  $("result-label").textContent = "本日のデコケーキ完成度";
  $("result-score").textContent = score;
  $("result-title").textContent = title;
  $("result-comment").textContent = comment;
  $("result-cakes").innerHTML = state.results.map((res, k) =>
    `<div class="mini" title="${k + 1}問目：注文 ${short(res.target)} ／ あなた ${short(res.mine)}">
      ${cakeSvg(res.body, long(res.mine), null, false, true)}<b>${res.score}</b>
    </div>`).join("");

  const text = `「いろまぜデコケーキ」でカラーコードに挑戦🎂\n完成度 ${score}点（${title}）\n同じ注文で勝負してみる？`;
  const params = new URLSearchParams({ text, hashtags: CONFIG.hashtags.join(",") });
  const url = shareUrl();
  if (url) params.set("url", url);
  $("btn-share").href = "https://twitter.com/intent/tweet?" + params.toString();
  showScreen("result");
  track("game_finish", { seed: state.seed, score });
}

/* ---------- イベント ---------- */
function init() {
  const y = $("copy-year"); if (y) y.textContent = new Date().getFullYear();
  $("start-visual").innerHTML =
    cakeSvg(BODIES[0], "#FF88AA", null, false, true) + cakeSvg(BODIES[1], "#88FFCC", null, false, true) + cakeSvg(BODIES[2], "#FFEE66", null, false, true);

  const q = new URLSearchParams(location.search);
  const urlSeed = q.get("seed");
  if (urlSeed && /^[a-z0-9]{1,16}$/i.test(urlSeed)) {
    state.seed = urlSeed; state.fromShare = true;
    const note = $("seed-note");
    note.hidden = false;
    note.textContent = "シェアされた問題です。友だちと同じ10人の注文であそべます。";
  }

  $("btn-start").addEventListener("click", () => startGame(state.fromShare ? state.seed : newSeed()));

  document.querySelectorAll(".dial").forEach((d) => {
    const ch = Number(d.dataset.ch);
    d.querySelector("input").addEventListener("input", (e) => {
      if (state.done) return;
      state.mix[ch] = Number(e.target.value); updateMixer();
    });
    d.querySelectorAll(".dial-btn").forEach((b) => b.addEventListener("click", () => {
      if (state.done) return;
      state.mix[ch] = Math.max(0, Math.min(15, state.mix[ch] + Number(b.dataset.step))); updateMixer();
    }));
  });
  $("bowls").addEventListener("click", (e) => {
    const b = e.target.closest(".bowl");
    if (b && !b.disabled) choose(Number(b.dataset.k));
  });
  $("btn-check").addEventListener("click", check);
  $("btn-hint").addEventListener("click", hint);
  $("btn-next").addEventListener("click", next);
  $("btn-again").addEventListener("click", () => { state.fromShare = false; startGame(newSeed()); });
  $("btn-same").addEventListener("click", () => startGame(state.seed));
  $("btn-top").addEventListener("click", () => { state.fromShare = false; $("seed-note").hidden = true; showScreen("start"); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && $("screen-game").classList.contains("is-active")) {
      e.preventDefault();
      if (!$("btn-check").hidden) check(); else if (!$("btn-next").hidden) next();
    }
  });
}
init();
