// ゲームB「カラーレシピ・パズル」画面と操作
(() => {
  const { $, esc, store, modal, toast, money } = SC;
  const M = ColorModel;
  const PROGRESS_KEY = "color:stars";

  let stageIdx = 0;
  let recipe = []; // 手札の何番目を使ったか(順番つき)

  const progress = () => store.get(PROGRESS_KEY, {});

  function stateAt(st, steps) {
    let s = M.start(st.start);
    steps.forEach((j) => { s = M.apply(s, st.hand[j]); });
    return s;
  }

  function swatch(s, label) {
    return `<div style="text-align:center">
      <div style="width:72px;height:72px;border-radius:50%;margin:0 auto 6px;background:${M.toCSS(s)};border:3px solid #fff;box-shadow:var(--shadow)"></div>
      <div style="font-size:.8rem"><b>${label}</b><br>${s.L}Lv・${M.describe(s)}<br>ダメージ ${s.dmg}</div></div>`;
  }

  function targetSwatch(t) {
    // ゴールの真ん中あたりの見た目を作る
    const mid = (a) => Math.round((a[0] + a[1]) / 2);
    const L = mid(t.L);
    const u = M.underlying(L);
    const want = { r: mid(t.r), o: mid(t.o), y: mid(t.y) };
    const dye = { R: 0, O: 0, Y: 0, G: 0, B: 0, P: 0 };
    const d = (v, pos, neg) => { if (v > 0) dye[pos] = v; else dye[neg] = -v; };
    d(want.r - u.R, "R", "G"); d(want.o - u.O, "O", "B"); d(want.y - u.Y, "Y", "P");
    return { L, dye, dmg: 0 };
  }

  function rangeText(name, [a, b], pos, neg) {
    const f = (v) => (v > 0 ? `${pos}${v}` : v < 0 ? `${neg}${-v}` : "0");
    return a === b ? `${name}:${f(a)}` : `${name}:${f(a)}〜${f(b)}`;
  }

  function render() {
    const st = COLOR_STAGES[stageIdx];
    const cur = stateAt(st, recipe);
    const ck = M.check(cur, st.target);
    const t = st.target;
    const mark = (ok) => (ok ? "✅" : "❌");
    $("#app").innerHTML = `
      <div class="stats"><span class="stat">ステージ <b>${stageIdx + 1}</b>/${COLOR_STAGES.length}</span>
        <span class="stat">使える枚数 <b>${recipe.length}</b>/${st.max}</span>
        <button class="btn ghost" id="selBtn" style="padding:3px 12px;font-size:.85rem">ステージ選択</button></div>
      <div class="panel customer">
        <h2>${esc(st.title)}</h2><p style="margin:0">${esc(st.customer)}</p>
      </div>
      <div class="panel">
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;align-items:start">
          ${swatch(M.start(st.start), "最初の髪")}
          ${swatch(cur, "いまの髪")}
          <div style="text-align:center">
            <div style="width:72px;height:72px;border-radius:50%;margin:0 auto 6px;background:${M.toCSS(targetSwatch(t))};border:3px dashed var(--rose)"></div>
            <div style="font-size:.8rem"><b>🎯 ゴール</b><br>${esc(t.label)}</div></div>
        </div>
        <div class="log" style="margin-top:10px">
          <p>${mark(ck.L)} 明るさ:${t.L[0]}〜${t.L[1]}Lv(いま ${cur.L}Lv)</p>
          <p>${mark(ck.r)} ${rangeText("赤⇔緑", t.r, "赤み", "緑み")}</p>
          <p>${mark(ck.o)} ${rangeText("オレンジ⇔青", t.o, "オレンジみ", "青み")}</p>
          <p>${mark(ck.y)} ${rangeText("黄⇔紫", t.y, "黄み", "紫み")}</p>
          <p>${mark(ck.dmg)} ダメージ ${t.dmgMax}以下(いま ${cur.dmg})</p>
        </div>
      </div>
      <div class="panel">
        <h2>レシピ <small class="muted">上から順に施術</small></h2>
        <div class="cards" id="recipe">${recipe.length ? recipe.map((j, n) => agentCard(st.hand[j], `data-r="${n}"`, n + 1)).join("") : '<p class="muted">下の薬剤カードをタップして追加</p>'}</div>
      </div>
      <div class="panel">
        <h2>使える薬剤</h2>
        <div class="cards" id="hand">${st.hand.map((id, j) => (recipe.includes(j) ? "" : agentCard(id, `data-h="${j}"`, null, recipe.length >= st.max))).join("")}</div>
        <div class="btn-row">
          <button class="btn" id="doBtn" ${recipe.length ? "" : "disabled"}>施術する</button>
          <button class="btn ghost" id="resetBtn">やり直す</button>
          <button class="btn ghost" id="hintBtn">ヒント</button>
        </div>
      </div>`;
    $("#hand").querySelectorAll("[data-h]").forEach((el) => {
      el.onclick = () => { if (recipe.length >= st.max) { toast(`このステージは${st.max}枚までです`); return; } recipe.push(+el.dataset.h); render(); };
    });
    $("#recipe").querySelectorAll("[data-r]").forEach((el) => { el.onclick = () => { recipe.splice(+el.dataset.r, 1); render(); }; });
    $("#doBtn").onclick = judge;
    $("#resetBtn").onclick = () => { recipe = []; render(); };
    $("#hintBtn").onclick = () => modal("ヒント", `<p>${esc(st.lesson)}</p><p class="muted">補色(反対色):赤⇔緑/オレンジ⇔青/黄⇔紫<br>明るくするほど、下地は 赤→オレンジ→黄 に変わります。</p>`);
    $("#selBtn").onclick = showSelect;
  }

  function agentCard(id, data, order, disabled) {
    const a = M.AGENTS[id];
    return `<div class="card ${disabled ? "disabled" : ""}" ${data}>
      ${order ? `<div class="c-cost">${order}</div>` : ""}
      <div class="c-name">${a.name}</div>
      <div class="c-desc">${a.desc}</div>
      <div class="c-foot"><span>明るさ ${a.dL > 0 ? "+" : ""}${a.dL}</span><span>ダメージ ${a.dmg > 0 ? "+" : ""}${a.dmg}</span></div>
    </div>`;
  }

  function judge() {
    const st = COLOR_STAGES[stageIdx];
    const cur = stateAt(st, recipe);
    const ck = M.check(cur, st.target);
    if (!ck.ok) {
      const why = [];
      if (!ck.L) why.push(cur.L < st.target.L[0] ? "明るさが足りません" : "明るすぎます");
      if (!ck.r || !ck.o || !ck.y) why.push("色味がゴールとずれています(✅❌の表を確認)");
      if (!ck.dmg) why.push("ダメージが大きすぎます");
      modal("おしい!", `<p>${why.join("<br>")}</p><p class="muted">ヒントボタンも見てみましょう。</p>`, [{ label: "もう一度" }]);
      return;
    }
    let n = 1;
    if (recipe.length <= st.par) n++;
    if (cur.dmg <= st.dmgGood) n++;
    const p = progress();
    const newStars = Math.max(0, n - (p[stageIdx] || 0));
    p[stageIdx] = Math.max(p[stageIdx] || 0, n);
    store.set(PROGRESS_KEY, p);
    // サロンマネー:初めて取った★1つにつき200、クリアごとに30
    const earned = newStars * 200 + 30;
    const bal = money.add(earned);
    const starTxt = "★".repeat(n) + "☆".repeat(3 - n);
    const last = stageIdx >= COLOR_STAGES.length - 1;
    modal("イメージ通り!", `<p class="stars" style="font-size:1.8rem">${starTxt}</p>
      <p class="muted">★1:クリア / ★2:${st.par}枚以内 / ★3:ダメージ${st.dmgGood}以下</p>
      <p>💎 サロンマネー <b>+${money.fmt(earned)}</b>(所持 ${money.fmt(bal)})</p>
      <p><b>ポイント</b><br>${esc(st.lesson)}</p>`,
      [last ? { label: "ステージ選択へ", onClick: showSelect } : { label: "次のステージ", onClick: () => go(stageIdx + 1) },
       { label: "もう一度", cls: "ghost", onClick: () => go(stageIdx) }]);
  }

  function go(i) { stageIdx = i; recipe = []; render(); window.scrollTo(0, 0); }

  function showSelect() {
    const p = progress();
    const total = Object.values(p).reduce((a, b) => a + b, 0);
    $("#app").innerHTML = `
      <img class="hero-img" src="img/color.jpg" alt="" onerror="this.style.display='none'">
      <div class="panel center">
        <h2 style="font-size:1.4rem">カラーレシピ・パズル</h2>
        <p>薬剤カードを組み合わせて、お客様の理想の髪色をつくろう!<br>補色(反対色)のしくみが楽しく身につきます。</p>
        <p class="muted">集めた★ ${total}/${COLOR_STAGES.length * 3}/💎 ${money.fmt(money.get())}<br>はじめて取った★1つにつき200SM、クリアするたびに30SM</p>
      </div>
      <div class="cards">${COLOR_STAGES.map((st, i) => `<div class="card" data-s="${i}">
        <div class="c-cost">${i + 1}</div><div class="c-name">${esc(st.title)}</div>
        <div class="c-desc">${esc(st.target.label)}</div>
        <div class="c-foot"><span class="stars">${"★".repeat(p[i] || 0)}${"☆".repeat(3 - (p[i] || 0))}</span></div></div>`).join("")}</div>
      <p class="muted">※色の変化はゲーム用に単純化しています。実際の施術では薬剤メーカーの説明書と髪の状態の確認を優先してください。</p>`;
    $("#app").querySelectorAll("[data-s]").forEach((el) => { el.onclick = () => go(+el.dataset.s); });
  }

  window.addEventListener("DOMContentLoaded", () => {
    $("#rulesLink").onclick = (e) => {
      e.preventDefault();
      modal("遊び方", `<ol><li>お客様の「ゴールの髪色」を確認します。</li>
        <li>薬剤カードをタップしてレシピに追加します(順番も大事)。レシピのカードをタップすると外せます。</li>
        <li>✅がすべてそろったら「施術する」でクリア!</li></ol>
        <p><b>色のルール</b></p><ul>
        <li>明るくするほど、髪の下地の色が <b>赤 → オレンジ → 黄</b> と変わる</li>
        <li>反対色で打ち消せる:<b>赤⇔緑/オレンジ⇔青/黄⇔紫</b></li>
        <li>ブリーチは前に入れた色素も削る</li></ul>
        <p class="muted">少ない枚数・少ないダメージでクリアすると★が増えます。</p>`);
    };
    showSelect();
  });
})();
