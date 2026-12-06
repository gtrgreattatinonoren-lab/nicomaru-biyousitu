// ゲームB「カラーレシピ・パズル」の色の計算ルール(ゲーム用に単純化したもの)
// ・明るさ(レベル)は1〜15
// ・明るくするほど、髪の中に残る色(残留色素)が 赤 → オレンジ → 黄 と変わる
// ・反対色(補色)で打ち消せる:赤⇔緑 / オレンジ⇔青 / 黄⇔紫
const ColorModel = (() => {
  // レベルごとに見えてくる下地の色(ゲーム用の目安)
  function underlying(L) {
    if (L <= 4) return { R: 3, O: 1, Y: 0 };
    if (L <= 6) return { R: 2, O: 2, Y: 0 };
    if (L <= 8) return { R: 1, O: 2, Y: 1 };
    if (L <= 10) return { R: 0, O: 2, Y: 2 };
    if (L <= 12) return { R: 0, O: 1, Y: 2 };
    if (L <= 14) return { R: 0, O: 0, Y: 2 };
    return { R: 0, O: 0, Y: 1 };
  }

  // 薬剤カード  dL=明るさの変化 / bleach=色素も削る / pig=足す色素 / dmg=ダメージ
  const AGENTS = {
    bleach:   { name: "ブリーチ", dL: 3, bleach: true, pig: {}, dmg: 3, desc: "+3レベル。前に入れた色素も削る。ダメージ大" },
    hilift:   { name: "ハイリフトカラー", dL: 2, pig: {}, dmg: 2, desc: "+2レベル。色味は足さない" },
    ash:      { name: "アッシュカラー", dL: 1, pig: { B: 2 }, dmg: 1, desc: "+1レベル。青み2(オレンジを消す)" },
    matte:    { name: "マットカラー", dL: 1, pig: { G: 2 }, dmg: 1, desc: "+1レベル。緑み2(赤みを消す)" },
    violet:   { name: "バイオレットカラー", dL: 1, pig: { P: 2 }, dmg: 1, desc: "+1レベル。紫み2(黄みを消す)" },
    beige:    { name: "ベージュカラー", dL: 1, pig: { B: 1, P: 1 }, dmg: 1, desc: "+1レベル。青み1・紫み1" },
    pink:     { name: "ピンクカラー", dL: 0, pig: { R: 2, P: 1 }, dmg: 1, desc: "赤み2・紫み1" },
    orange:   { name: "オレンジカラー", dL: 0, pig: { O: 2 }, dmg: 1, desc: "オレンジみ2" },
    darken:   { name: "トーンダウンカラー", dL: -3, pig: { R: 1, O: 1 }, dmg: 1, desc: "-3レベル。赤み1・オレンジみ1" },
    pShampoo: { name: "紫シャンプー", dL: 0, pig: { P: 1 }, dmg: 0, desc: "紫み1。ダメージなし" },
    bShampoo: { name: "アッシュシャンプー", dL: 0, pig: { B: 1 }, dmg: 0, desc: "青み1。ダメージなし" },
    treat:    { name: "トリートメント", dL: 0, pig: {}, dmg: -2, desc: "ダメージ-2" },
  };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function start(st) {
    return { L: st.L, dye: { R: 0, O: 0, Y: 0, G: 0, B: 0, P: 0, ...(st.dye || {}) }, dmg: st.dmg || 0 };
  }

  function apply(s, id) {
    const a = AGENTS[id];
    const n = { L: clamp(s.L + a.dL, 1, 15), dye: { ...s.dye }, dmg: Math.max(0, s.dmg + a.dmg) };
    if (a.bleach) Object.keys(n.dye).forEach((k) => { n.dye[k] = 0; });
    Object.entries(a.pig).forEach(([k, v]) => { n.dye[k] += v; });
    return n;
  }

  // 見た目の色味(+は暖色、-は反対色)
  function net(s) {
    const u = underlying(s.L);
    return {
      r: u.R + s.dye.R - s.dye.G,
      o: u.O + s.dye.O - s.dye.B,
      y: u.Y + s.dye.Y - s.dye.P,
    };
  }

  function check(s, t) {
    const n = net(s);
    const inR = (v, [a, b]) => v >= a && v <= b;
    const res = {
      L: inR(s.L, t.L), r: inR(n.r, t.r), o: inR(n.o, t.o), y: inR(n.y, t.y),
      dmg: s.dmg <= t.dmgMax,
    };
    res.ok = res.L && res.r && res.o && res.y && res.dmg;
    return res;
  }

  function describe(s) {
    const n = net(s);
    const parts = [];
    const f = (v, pos, neg) => { if (v > 0) parts.push(`${pos}${v}`); if (v < 0) parts.push(`${neg}${-v}`); };
    f(n.r, "赤み", "緑み"); f(n.o, "オレンジみ", "青み"); f(n.y, "黄み", "紫み");
    return parts.length ? parts.join("・") : "ニュートラル";
  }

  // 画面に出す色(だいたいの見た目)
  function toCSS(s) {
    const n = net(s);
    const axes = [
      [n.r, 5], [n.o, 28], [n.y, 50],
    ];
    let x = 0, y = 0;
    axes.forEach(([v, h]) => {
      const hue = v >= 0 ? h : h + 180; // 反対色
      const m = Math.abs(v);
      x += m * Math.cos(hue * Math.PI / 180);
      y += m * Math.sin(hue * Math.PI / 180);
    });
    const mag = Math.hypot(x, y);
    let hue = mag > 0.2 ? Math.atan2(y, x) * 180 / Math.PI : 30;
    if (hue < 0) hue += 360;
    const sat = mag > 0.2 ? 18 + Math.min(mag, 4) * 13 : 10;
    const light = 10 + (s.L - 1) * 5.6;
    return `hsl(${hue.toFixed(0)}, ${sat.toFixed(0)}%, ${light.toFixed(0)}%)`;
  }

  return { AGENTS, underlying, start, apply, net, check, describe, toCSS };
})();

// 確認用プログラム(node)から読み込めるようにする
if (typeof module !== "undefined") module.exports = ColorModel;
