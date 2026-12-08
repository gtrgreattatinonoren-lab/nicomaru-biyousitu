// ゲームC「SALON SPIRITS」(サロンコアを使うカードバトル)
//
// ■ 勝ち方:相手のライフを0にする(相手が山札を引けなくなっても勝ち)
// ■ ターンの流れ
//   1. コア:リザーブにサロンコア+1(いちばん最初のターンはなし)
//   2. ドロー:カードを1枚引く(いちばん最初のターンはなし)
//   3. リフレッシュ:休憩中のユニットが元にもどる/休憩室のコアがリザーブにもどる
//   4. メイン:コアを払ってカードを出す/ユニットにコアをのせてレベルアップ
//   5. アタック:ユニットでアタック。相手はトラップ・ブロックで守れる
// ■ ブロックされなかったアタックは「髪へのダメージ」になり、相手のライフが減る。
//   減ったライフのコアは、ダメージを受けた側のリザーブに入る。
(() => {
  const { shuffle, pick, $, esc, store, toast, modal, money } = SC;
  const C = BATTLE_CARDS;

  const DECK_SIZE = 30;
  const MAX_COPIES = 3;
  const START_LIFE = 5;
  const MAX_LIFE = 7;
  const START_RESERVE = 4;
  const START_HAND = 4;
  const MAX_FIELD = 5;
  const MAX_ITEMS = 3;
  const PACK_PRICE = 1000;
  const PACK_SIZE = 5;
  const LOSE_REWARD = 50;
  const MAX_REDUCE = 3; // 軽減の上限(どのカードも、コストはこれより多くは下がらない)
  const MAX_DECKS = 5;  // 保存できるデッキの数
  const RARITY_ORDER = { N: 0, R: 1, SR: 2 };
  const TYPE_LABEL = { unit: "ユニット", tech: "技", trap: "トラップ", item: "アイテム" };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const colorOf = (id) => COLORS[C[id].attr];

  // ===== コレクションとデッキの保存 =====
  function getCollection() {
    let col = store.get("battle:collection", null);
    if (!col) col = {};
    // 初期カードは1回だけ配る(売ったカードが勝手にもどらないように)
    let changed = false;
    if (!store.get("battle:starterGiven", false)) {
      Object.entries(STARTER_COLLECTION).forEach(([id, n]) => { if ((col[id] || 0) < n) { col[id] = n; changed = true; } });
      store.set("battle:starterGiven", true);
    }
    // 今はないカードのデータを消す
    Object.keys(col).forEach((id) => { if (!C[id]) { delete col[id]; changed = true; } });
    if (changed) store.set("battle:collection", col);
    return col;
  }
  const setCollection = (c) => store.set("battle:collection", c);
  // デッキは最大${MAX_DECKS}個まで保存できる。{ name, cards } の配列で保存し、active は使うデッキの番号
  function getDecks() {
    let decks = store.get("battle:decks", null);
    if (!Array.isArray(decks) || !decks.length) {
      // 以前の「デッキ1つだけ」の保存データがあれば引きつぐ
      const old = store.get("battle:deck", null);
      const col = getCollection();
      const first = Array.isArray(old) && isValidDeck(old, col) ? old : autoBuild(col);
      decks = [{ name: "デッキ1", cards: first }];
      store.set("battle:decks", decks);
      store.set("battle:active", 0);
    }
    // 今はないカードが入っていたら取りのぞく
    decks.forEach((d) => { d.cards = (d.cards || []).filter((id) => C[id]); });
    return decks;
  }
  const setDecks = (d) => store.set("battle:decks", d);
  function getActive() {
    const decks = getDecks();
    const a = store.get("battle:active", 0);
    return a >= 0 && a < decks.length ? a : 0;
  }
  const setActive = (i) => store.set("battle:active", i);
  function getDeck() { return getDecks()[getActive()].cards; }
  const colorSummary = (cards) => Object.keys(COLORS).map((a) => [a, cards.filter((id) => C[id].attr === a).length]).filter(([, n]) => n)
    .sort((x, y) => y[1] - x[1]).map(([a, n]) => `<span class="mini-color" style="--attr:${COLORS[a].color}">${COLORS[a].name}${n}</span>`).join("");
  function countOf(arr) { const c = {}; arr.forEach((id) => { c[id] = (c[id] || 0) + 1; }); return c; }
  function isValidDeck(deck, col) {
    if (deck.length !== DECK_SIZE) return false;
    return Object.entries(countOf(deck)).every(([id, n]) => C[id] && n <= MAX_COPIES && n <= (col[id] || 0));
  }

  // カードの強さの目安(おまかせ編成とCPUが使う)
  function value(id) {
    const k = C[id];
    let v = RARITY_ORDER[k.rarity] * 1.5;
    if (k.type === "unit") {
      const lv = k.levels;
      v += lv[0][1] + lv[lv.length - 1][1] * 0.4 - k.cost * 0.8 + k.kw * 0.8 + ((k.dmg || 1) - 1) * 2;
      if (k.extra) v += 1.5;
    } else v += 2.5;
    return v;
  }

  // 2色を中心に30枚のデッキを組む。colors を渡すとその2色で組む
  function autoBuild(col, colors) {
    const owned = (id) => Math.min(col[id] || 0, MAX_COPIES);
    if (!colors) {
      const score = {};
      Object.keys(C).forEach((id) => { score[C[id].attr] = (score[C[id].attr] || 0) + owned(id) * Math.max(0.5, value(id)); });
      colors = Object.keys(score).sort((a, b) => score[b] - score[a]).slice(0, 2);
    }
    const limit = { tech: 6, trap: 5, item: 3 };
    const used = { tech: 0, trap: 0, item: 0, heavy: 0 };
    const deck = [];
    const tryAdd = (id) => {
      const k = C[id];
      if (deck.length >= DECK_SIZE || countOf(deck)[id] >= owned(id)) return false;
      if (limit[k.type] && used[k.type] >= limit[k.type]) return false;
      if (k.cost >= 5 && used.heavy >= 8) return false;
      deck.push(id);
      if (limit[k.type]) used[k.type]++;
      if (k.cost >= 5) used.heavy++;
      return true;
    };
    const byVal = (a, b) => value(b) - value(a);
    const main = Object.keys(C).filter((id) => colors.includes(C[id].attr) && owned(id)).sort(byVal);
    const rest = Object.keys(C).filter((id) => !colors.includes(C[id].attr) && owned(id)).sort(byVal);
    for (let pass = 0; pass < MAX_COPIES; pass++) main.forEach(tryAdd);
    for (let pass = 0; pass < MAX_COPIES; pass++) rest.forEach(tryAdd);
    // それでも足りなければ制限なしで埋める
    for (const id of [...main, ...rest]) { while (deck.length < DECK_SIZE && countOf(deck)[id] < owned(id)) deck.push(id); }
    return deck.slice(0, DECK_SIZE);
  }

  // ===== カードのルール計算 =====
  function lvIndex(u) {
    const lv = C[u.id].levels;
    let i = 0;
    lv.forEach((l, j) => { if (u.cores >= l[0]) i = j; });
    return i;
  }
  const power = (u) => C[u.id].levels[lvIndex(u)][1] + (u.temp || 0);
  const symbols = (P, attr) => P.field.filter((u) => C[u.id].attr === attr).length + P.items.filter((it) => C[it.id].attr === attr).length;
  // 軽減:自分の場に同じ色のカードが1枚あるごとにコスト-1。カードの「軽減」の数まで、かつ全体の上限 MAX_REDUCE まで
  const reduceOf = (P, id) => Math.min(C[id].reduce || 0, MAX_REDUCE, symbols(P, C[id].attr));
  const costOf = (P, id) => Math.max(0, C[id].cost - reduceOf(P, id));
  const needOf = (P, id) => costOf(P, id) + (C[id].type === "unit" ? 1 : 0); // ユニットはのせるコア1個も必要
  const hasItem = (P, eff) => P.items.filter((it) => C[it.id].effect[eff]);
  const guardBonus = (P, u) => (C[u.id].attr === "接客" ? C[u.id].kw : 0) + itemSum(P, "guardUp");
  const attackBonus = (P, u) => (C[u.id].attr === "カット" ? C[u.id].kw : 0) + itemSum(P, "atkUp");
  // アイテムの効果の合計(同じ効果のアイテムが2つあれば2つ分)
  const itemSum = (P, eff) => P.items.reduce((s, it) => s + (C[it.id].effect[eff] === true ? 1 : C[it.id].effect[eff] || 0), 0);

  function kwText(id) {
    const k = C[id];
    if (k.type !== "unit") return "";
    const c = COLORS[k.attr];
    const plus = k.attr === "カット" || k.attr === "接客" ? "+" : "";
    return `【${c.kw}${plus}${k.kw}】`;
  }
  const KW_HELP = {
    "カット": "アタック時 技術力+", "カラー": "出したとき ライフ+", "パーマ": "出したとき 相手1体のコアを減らす",
    "ケア": "出したとき リザーブにコア+", "接客": "ブロック時 技術力+", "スタイリング": "アタック時 相手の山札を上から捨てる",
  };

  // イラストがまだないカードは、色ごとのマークを表示する
  const ART_ICON = { "カット": "✂️", "カラー": "🎨", "パーマ": "🌀", "ケア": "🌿", "接客": "🤝", "スタイリング": "💇" };

  // ===== カードの一覧で使う「しぼりこみ」 =====
  // f = { color: "all" か 属性名, type: "all" か unit/tech/trap/item, owned: true なら持っているカードだけ }
  function filterBarHTML(f, opt = {}) {
    const chip = (key, val, label, style = "") => `<button class="btn mini ${f[key] === val ? "" : "ghost"}" data-fk="${key}" data-fv="${val}" style="${style}">${label}</button>`;
    return `<div class="filter-bar">
      <div class="btn-row">${chip("color", "all", "全色")}${Object.entries(COLORS).map(([a, c]) => chip("color", a, c.name, `--attr:${c.color}`)).join("")}</div>
      ${opt.noType ? "" : `<div class="btn-row">${chip("type", "all", "全種類")}${Object.entries(TYPE_LABEL).map(([t, l]) => chip("type", t, l)).join("")}
        ${opt.owned ? `<label class="own-chk"><input type="checkbox" data-own ${f.owned ? "checked" : ""}> 持っているカードだけ</label>` : ""}</div>`}
    </div>`;
  }
  function wireFilter(f, redraw) {
    $("#app").querySelectorAll("[data-fk]").forEach((el) => { el.onclick = () => { f[el.dataset.fk] = el.dataset.fv; redraw(); }; });
    const own = $("#app").querySelector("[data-own]");
    if (own) own.onchange = () => { f.owned = own.checked; redraw(); };
  }
  const passFilter = (id, f, col) => (f.color === "all" || C[id].attr === f.color) && (!f.type || f.type === "all" || C[id].type === f.type) && (!f.owned || (col && col[id]));

  // ===== カードの見た目 =====
  function tcgHTML(id, opt = {}) {
    const k = C[id];
    const c = COLORS[k.attr];
    const inst = opt.inst;
    const cls = ["tcg", k.type, `r-${k.rarity}`, k.attr === "接客" ? "white" : "", opt.cls || "", inst?.tapped ? "tapped" : "", opt.can ? "can" : ""].join(" ");
    let body = "";
    if (k.type === "unit") {
      const lvs = k.levels.map((l, i) => `<span class="${inst && lvIndex(inst) === i ? "on" : ""}">Lv${i + 1}<small>◆${l[0]}</small>${l[1]}</span>`).join("");
      body = `<div class="t-text"><b>${kwText(id)}</b>${k.text ? `<br>${k.text}` : ""}</div><div class="t-lv">${lvs}</div>`;
    } else {
      body = `<div class="t-text"><b>【${TYPE_LABEL[k.type]}】</b>${k.text}</div>`;
    }
    const costNow = opt.player ? costOf(opt.player, id) : k.cost;
    const down = costNow < k.cost;
    return `<div class="${cls}" ${opt.data || ""} style="--attr:${c.color}">
      <div class="t-head"><span class="t-cost ${down ? "down" : ""}" title="${down ? `元のコスト${k.cost}から${k.cost - costNow}軽減` : ""}">${costNow}</span><span class="t-attr">${c.name}・${k.attr}</span><span class="t-rar">${k.rarity}</span></div>
      <div class="t-art"><span class="t-icon">${ART_ICON[k.attr]}</span><img src="img/cards/${id}.jpg" alt="" loading="lazy" onerror="this.remove()"><span class="t-type">${TYPE_LABEL[k.type]}</span>${k.reduce ? `<span class="t-red">軽減 最大${Math.min(k.reduce, MAX_REDUCE)}</span>` : ""}</div>
      <div class="t-name">${k.name}</div>
      ${body}
      ${inst ? `<div class="t-power">${power(inst)}${inst.temp ? "↑" : ""}</div><div class="t-cores">${"◆".repeat(inst.cores)}</div>` : ""}
      ${inst?.tapped ? '<div class="t-state">休憩中</div>' : ""}
      ${opt.badge ? `<div class="t-badge">${opt.badge}</div>` : ""}
    </div>`;
  }

  // ===== メニュー =====
  function showMenu() {
    const col = getCollection();
    const owned = Object.keys(C).filter((id) => col[id]).length;
    $("#app").innerHTML = `
      <img class="hero-img" src="img/battle.jpg" alt="" onerror="this.style.display='none'">
      <div class="panel center">
        <h2 style="font-size:1.4rem">SALON SPIRITS</h2>
        <p>サロンコアでスタイリストを場に出して、アタック!<br>相手の<b>ライフ</b>を0にしたら勝ち。</p>
        <div class="stats" style="justify-content:center">
          <span class="stat">💎 <b>${money.fmt(money.get())}</b></span>
          <span class="stat">📚 図鑑 ${owned}/${Object.keys(C).length}種</span>
        </div>
        <div class="color-legend">${Object.entries(COLORS).map(([a, c]) => `<span style="--attr:${c.color}">${c.name}・${a}<small>【${c.kw}】</small></span>`).join("")}</div>
      </div>
      ${deckPanelHTML()}
      <div class="panel">
        <h2>対戦相手をえらぶ</h2>
        ${RIVALS.map((r, i) => `<div class="rival" data-r="${i}">
          <div><b>${esc(r.name)}</b><br><span class="muted">${esc(r.desc)}</span></div>
          <div class="center"><span class="stat">勝利 +${r.reward}SM</span></div></div>`).join("")}
      </div>
      <div class="btn-row" style="justify-content:center">
        <button class="btn sub" id="packBtn">🎁 カードパック</button>
        <button class="btn ghost" id="deckBtn">🃏 デッキ編集</button>
        <button class="btn ghost" id="colBtn">📚 コレクション・売却</button>
        <button class="btn ghost" id="tradeBtn">🤝 トレード</button>
        <button class="btn ghost" id="ruleBtn2">📖 遊び方</button>
      </div>
      <p class="muted center">サロンマネーは「サロンワーク・デイズ」「カラーレシピ・パズル」でも貯まります。</p>`;
    $("#app").querySelectorAll("[data-r]").forEach((el) => { el.onclick = () => startBattle(+el.dataset.r); });
    $("#packBtn").onclick = showPackShop;
    $("#deckBtn").onclick = showDeckList;
    $("#ruleBtn2").onclick = showRules;
    $("#colBtn").onclick = () => showCollection();
    $("#tradeBtn").onclick = showTrade;
    $("#app").querySelector("#deckSel").onchange = (e) => { setActive(+e.target.value); showMenu(); };
  }

  // メニューに出す「使うデッキ」のパネル
  function deckPanelHTML() {
    const decks = getDecks();
    const a = getActive();
    const d = decks[a];
    const ok = isValidDeck(d.cards, getCollection());
    return `<div class="panel">
        <h2>使うデッキ</h2>
        <select id="deckSel" class="deck-sel">${decks.map((x, i) => `<option value="${i}" ${i === a ? "selected" : ""}>${esc(x.name)}(${x.cards.length}/${DECK_SIZE}枚)</option>`).join("")}</select>
        <p class="muted" style="margin:6px 0 0">${colorSummary(d.cards) || "—"}
          ${ok ? "" : `<br><span class="warn">このデッキはまだ${DECK_SIZE}枚そろっていないので対戦に使えません</span>`}</p>
      </div>`;
  }

  // ===== カードパック =====
  function rollRarity(slot) {
    const r = Math.random();
    if (slot === PACK_SIZE - 1) return r < 0.17 ? "SR" : "R"; // 最後の1枚はレア以上
    return r < 0.05 ? "SR" : r < 0.30 ? "R" : "N";
  }
  function openPack() {
    const ids = Object.keys(C);
    const got = [];
    for (let i = 0; i < PACK_SIZE; i++) {
      const rar = rollRarity(i);
      got.push(pick(ids.filter((id) => C[id].rarity === rar)));
    }
    return got;
  }
  function showPackShop() {
    const bal = money.get();
    $("#app").innerHTML = `
      <div class="panel center">
        <h2>カードパック</h2>
        <img src="img/pack.jpg" alt="" style="width:180px;border-radius:12px;box-shadow:var(--shadow)" onerror="this.style.display='none'">
        <p>1パック <b>${money.fmt(PACK_PRICE)}</b>・${PACK_SIZE}枚入り<br><span class="muted">N 70%/R 25%/SR 5%(5枚目はR以上確定)</span></p>
        <p>所持:💎 <b>${money.fmt(bal)}</b></p>
        <div class="btn-row" style="justify-content:center">
          <button class="btn" id="buyBtn" ${bal < PACK_PRICE ? "disabled" : ""}>購入して開ける</button>
          <button class="btn ghost" id="backBtn">もどる</button>
        </div>
        ${bal < PACK_PRICE ? '<p class="muted">サロンマネーが足りません。サロンワーク・デイズやカラーレシピ・パズルで貯めよう!</p>' : ""}
      </div>`;
    $("#backBtn").onclick = showMenu;
    $("#buyBtn").onclick = () => {
      if (!money.spend(PACK_PRICE)) { toast("サロンマネーが足りません"); return; }
      const col = getCollection();
      const got = openPack();
      const html = `<div class="cards pack-open">${got.map((id, i) => {
        const isNew = !col[id];
        col[id] = (col[id] || 0) + 1;
        return `<div class="flip" style="animation-delay:${i * 0.15}s">${tcgHTML(id, { badge: isNew ? "NEW!" : "" })}</div>`;
      }).join("")}</div>`;
      setCollection(col);
      modal("パック開封!", html, [{ label: "もう1パック", onClick: () => { showPackShop(); if (money.get() >= PACK_PRICE) $("#buyBtn").click(); } }, { label: "とじる", cls: "ghost", onClick: showPackShop }]);
    };
  }

  // ===== 持っているカードの増減(売却・トレードで使う) =====
  const SELL_PRICE = { N: 50, R: 200, SR: 600 }; // 売ったときにもらえるサロンマネー
  const total = (col) => Object.values(col).reduce((a, b) => a + b, 0);
  // デッキに入っている枚数が、持っている枚数より多くなったら、デッキから取りのぞく
  function fitDecks(col) {
    const decks = getDecks();
    let changed = 0;
    decks.forEach((d) => {
      const left = { ...col };
      d.cards = d.cards.filter((id) => { if ((left[id] || 0) > 0) { left[id]--; return true; } changed++; return false; });
    });
    setDecks(decks);
    return changed;
  }
  // delta = { カードID: 増やす枚数(減らすときはマイナス) }。足りなければ false
  function changeCollection(delta) {
    const col = getCollection();
    for (const [id, n] of Object.entries(delta)) if (!C[id] || (col[id] || 0) + n < 0) return false;
    Object.entries(delta).forEach(([id, n]) => { col[id] = (col[id] || 0) + n; if (col[id] <= 0) delete col[id]; });
    setCollection(col);
    return fitDecks(col);
  }
  // 手放したあとも、最低 DECK_SIZE 枚は残るようにする(デッキが組めなくならないように)
  const canLose = (n) => total(getCollection()) - n >= DECK_SIZE;
  // いちばん多くデッキに入れている枚数
  const maxInDecks = (id) => Math.max(0, ...getDecks().map((d) => d.cards.filter((x) => x === id).length));
  const cardsText = (m) => Object.entries(m).map(([id, n]) => `${esc(C[id].name)}(${C[id].rarity})×${n}`).join("、") || "なし";

  // ===== コレクション・売却 =====
  const colFilter = { color: "all", type: "all" };
  function showCollection(filter = "all") {
    const col = getCollection();
    const attrOrder = Object.keys(COLORS);
    const ids = Object.keys(C).filter((id) => col[id]).filter((id) => filter === "all" || C[id].rarity === filter).filter((id) => passFilter(id, colFilter))
      .sort((a, b) => attrOrder.indexOf(C[a].attr) - attrOrder.indexOf(C[b].attr) || C[a].cost - C[b].cost);
    const extra = Object.keys(col).reduce((s, id) => s + Math.max(0, col[id] - MAX_COPIES) * SELL_PRICE[C[id].rarity], 0);
    $("#app").innerHTML = `
      <div class="panel">
        <h2>コレクション・売却 <small class="muted">${total(col)}枚</small></h2>
        <p class="muted" style="margin:0">売るとサロンマネーがもらえます:N ${SELL_PRICE.N}/R ${SELL_PRICE.R}/SR ${SELL_PRICE.SR} SM<br>
          カードは最低${DECK_SIZE}枚は残ります。デッキに入っているカードを売ると、そのデッキから外れます。</p>
        <p style="margin:6px 0">所持:💎 <b>${money.fmt(money.get())}</b></p>
        ${filterBarHTML(colFilter)}
        <div class="btn-row">
          ${["all", "N", "R", "SR"].map((f) => `<button class="btn mini ${f === filter ? "" : "ghost"}" data-f="${f}">${f === "all" ? "すべて" : f}</button>`).join("")}
        </div>
        <div class="btn-row">
          <button class="btn sub" id="sellExtraBtn" ${extra ? "" : "disabled"}>${MAX_COPIES}枚をこえる分をまとめて売る(+${extra} SM)</button>
          <button class="btn ghost" id="backBtn">もどる</button>
        </div>
      </div>
      <div class="panel"><div class="deck-list">${ids.map((id) => {
        const k = C[id]; const c = COLORS[k.attr];
        return `<div class="deck-row sell-row" style="--attr:${c.color}">
          <span class="dot"></span><span class="dr-cost">${k.cost}</span>
          <span class="dr-name" data-info="${id}"><b>${k.name}</b> <span class="t-rar">${k.rarity}</span><br><small class="muted">デッキ使用 最大${maxInDecks(id)}枚</small></span>
          <span class="dr-num">×${col[id]}</span>
          <button class="btn mini sub" data-sell="${id}">売る<br><small>+${SELL_PRICE[k.rarity]}</small></button>
        </div>`;
      }).join("") || '<p class="muted">このレアリティのカードは持っていません</p>'}</div></div>`;
    const q = (s) => $("#app").querySelectorAll(s);
    q("[data-f]").forEach((el) => { el.onclick = () => showCollection(el.dataset.f); });
    wireFilter(colFilter, () => showCollection(filter));
    q("[data-info]").forEach((el) => { el.onclick = () => modal(C[el.dataset.info].name, tcgHTML(el.dataset.info, { cls: "big" })); });
    q("[data-sell]").forEach((el) => { el.onclick = () => {
      const id = el.dataset.sell; const k = C[id];
      if (!canLose(1)) { toast(`カードは最低${DECK_SIZE}枚残す必要があります`); return; }
      const inDeck = maxInDecks(id) >= (col[id] || 0);
      modal("カードを売りますか?", `${tcgHTML(id)}<p>「${esc(k.name)}」を1枚売って <b>+${SELL_PRICE[k.rarity]} SM</b>${inDeck ? '<br><span class="warn">デッキに入っているので、そのデッキから1枚外れます</span>' : ""}</p>`, [
        { label: "売る", onClick: () => {
          const moved = changeCollection({ [id]: -1 });
          if (moved === false) return;
          money.add(SELL_PRICE[k.rarity]);
          toast(`+${SELL_PRICE[k.rarity]} SM${moved ? "(デッキから外れました)" : ""}`);
          showCollection(filter);
        } }, { label: "やめる", cls: "ghost" }]);
    }; });
    $("#sellExtraBtn").onclick = () => {
      const delta = {};
      Object.keys(col).forEach((id) => { if (col[id] > MAX_COPIES) delta[id] = MAX_COPIES - col[id]; });
      modal("まとめて売りますか?", `<p>同じカードを${MAX_COPIES}枚だけ残して、それ以上の分を売ります。<br><b>+${extra} SM</b></p>`, [
        { label: "売る", onClick: () => { changeCollection(delta); money.add(extra); toast(`+${extra} SM`); showCollection(filter); } },
        { label: "やめる", cls: "ghost" }]);
    };
    $("#backBtn").onclick = showMenu;
  }

  // ===== トレード(トレードコードで他のプレイヤーと交換) =====
  // サーバーを使わないので、コード(文字列)をLINEなどで送り合って交換します。
  //  1. Aさん:出すカード・ほしいカードを選んで「申し込みコード」を作る(出すカードは預かり中になる)
  //  2. Bさん:申し込みコードを入力して受ける → カードが入れかわり「返事コード」ができる
  //  3. Aさん:返事コードを入力 → ほしいカードを受け取って完了
  // ※ コードは改ざんチェック付きですが、完全な不正防止はできません(サーバーがないため)
  const TRADE_SALT = "salon-spirits-trade-v1";
  function hash(str) { let h = 2166136261; for (const ch of str) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); }
  function encodeTrade(obj) {
    const json = JSON.stringify(obj);
    const b64 = btoa(String.fromCharCode(...new TextEncoder().encode(json))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    return `SS1-${b64}-${hash(TRADE_SALT + b64)}`;
  }
  function decodeTrade(code) {
    const m = String(code).trim().replace(/\s+/g, "").match(/^SS1-([A-Za-z0-9_-]+)-([a-z0-9]+)$/);
    if (!m || hash(TRADE_SALT + m[1]) !== m[2]) return null;
    try {
      const bin = atob(m[1].replace(/-/g, "+").replace(/_/g, "/"));
      const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
      const okMap = (x) => x && typeof x === "object" && Object.entries(x).every(([id, n]) => C[id] && Number.isInteger(n) && n > 0 && n <= 10);
      if (!["offer", "reply"].includes(o.t) || typeof o.id !== "string" || !okMap(o.give) || !okMap(o.want)) return null;
      return o;
    } catch { return null; }
  }
  // 相手の名前に「さん」をつける(すでについていれば、そのまま)
  const who2 = (n) => (n ? esc(/(さん|様|ちゃん|くん)$/.test(n) ? n : n + "さん") : "相手");
  const tradeName = () => store.get("battle:tradeName", "");
  const getPending = () => store.get("battle:tradePending", []); // 自分が出した申し込み(預かり中)
  const setPending = (p) => store.set("battle:tradePending", p);
  const getUsed = () => store.get("battle:tradeUsed", []);       // 使ったコードのID(同じコードを2回使えないように)
  const addUsed = (id) => store.set("battle:tradeUsed", [...getUsed(), id].slice(-200));

  function codeBox(code, note) {
    return `<p>${note}</p><textarea class="trade-code" readonly>${code}</textarea>
      <div class="btn-row"><button class="btn mini" id="copyCode">コピー</button>${navigator.share ? '<button class="btn mini sub" id="shareCode">送る</button>' : ""}</div>`;
  }
  function wireCodeBox(code) {
    const ta = document.querySelector(".modal .trade-code");
    const cp = document.querySelector("#copyCode");
    if (cp) cp.onclick = async () => {
      try { await navigator.clipboard.writeText(code); toast("コピーしました"); }
      catch { ta.select(); document.execCommand && document.execCommand("copy"); toast("コードを長押ししてコピーしてください"); }
    };
    const sh = document.querySelector("#shareCode");
    if (sh) sh.onclick = () => navigator.share({ text: `SALON SPIRITS トレードコード\n${code}` }).catch(() => {});
  }

  function showTrade() {
    const pend = getPending();
    $("#app").innerHTML = `
      <div class="panel">
        <h2>トレード</h2>
        <p class="muted" style="margin:0">「トレードコード」をLINEなどで送り合って、ほかのプレイヤーとカードを交換します。</p>
        <ol class="muted small-list">
          <li>出す人:カードを選んで<b>申し込みコード</b>を作って送る</li>
          <li>受ける人:コードを入力して交換 →<b>返事コード</b>を送り返す</li>
          <li>出した人:返事コードを入力して完了</li>
        </ol>
        <label class="deck-name">あなたの名前(相手に表示) <input id="tName" maxlength="12" value="${esc(tradeName())}"></label>
        <div class="btn-row">
          <button class="btn" id="newTradeBtn">申し込みコードを作る</button>
          <button class="btn sub" id="enterCodeBtn">コードを入力</button>
          <button class="btn ghost" id="backBtn">もどる</button>
        </div>
      </div>
      <div class="panel">
        <h2>返事待ちの申し込み <small class="muted">${pend.length}件</small></h2>
        ${pend.map((p, i) => `<div class="deck-slot">
          <div class="ds-info"><small class="muted">${new Date(p.at).toLocaleString("ja-JP")}</small><br>
            出す:${cardsText(p.give)}<br>ほしい:${cardsText(p.want)}</div>
          <div class="btn-row"><button class="btn mini sub" data-show="${i}">コード表示</button><button class="btn mini ghost" data-cancel="${i}">取り消す</button></div>
        </div>`).join("") || '<p class="muted">ありません</p>'}
      </div>`;
    $("#tName").oninput = (e) => store.set("battle:tradeName", e.target.value.slice(0, 12));
    $("#newTradeBtn").onclick = () => showTradeBuilder();
    $("#enterCodeBtn").onclick = enterCode;
    $("#backBtn").onclick = showMenu;
    $("#app").querySelectorAll("[data-show]").forEach((el) => { el.onclick = () => {
      const code = pend[+el.dataset.show].code;
      modal("申し込みコード", codeBox(code, "このコードを相手に送ってください。")); wireCodeBox(code);
    }; });
    $("#app").querySelectorAll("[data-cancel]").forEach((el) => { el.onclick = () => {
      const i = +el.dataset.cancel;
      modal("申し込みを取り消しますか?", `<p>預けていたカードが手元にもどります。<br><span class="warn">相手がすでに交換していた場合、相手のカードは返ってこなくなります。相手に確認してから取り消してください。</span></p>`, [
        { label: "取り消す", onClick: () => {
          const p = getPending(); const [x] = p.splice(i, 1); setPending(p);
          changeCollection(x.give); addUsed(x.id); toast("カードがもどりました"); showTrade();
        } }, { label: "やめる", cls: "ghost" }]);
    }; });
  }

  // 出すカード・ほしいカードを選ぶ画面
  function showTradeBuilder() {
    const col = getCollection();
    const give = {}, want = {};
    const attrOrder = Object.keys(COLORS);
    const all = Object.keys(C).sort((a, b) => RARITY_ORDER[C[b].rarity] - RARITY_ORDER[C[a].rarity] || attrOrder.indexOf(C[a].attr) - attrOrder.indexOf(C[b].attr));
    const sum = (m) => Object.values(m).reduce((a, b) => a + b, 0);
    const row = (id, map, max, key) => {
      const k = C[id];
      return `<div class="deck-row trade-row" style="--attr:${COLORS[k.attr].color}">
        <span class="dot"></span><span class="dr-name" data-info="${id}"><b>${k.name}</b> <span class="t-rar">${k.rarity}</span>${key === "g" ? `<br><small class="muted">所持${col[id]}</small>` : ""}</span>
        <span class="dr-num">${map[id] || 0}</span>
        <button class="btn ghost mini" data-${key}m="${id}" ${map[id] ? "" : "disabled"}>−</button>
        <button class="btn mini" data-${key}p="${id}" ${(map[id] || 0) < max ? "" : "disabled"}>+</button></div>`;
    };
    let tab = "g";
    const tf = { color: "all", type: "all" };
    const draw = () => {
      $("#app").innerHTML = `
        <div class="panel">
          <h2>申し込みコードを作る</h2>
          <p style="margin:0">出す:${cardsText(give)}<br>ほしい:${cardsText(want)}</p>
          <p class="muted" style="margin:4px 0">ほしいカードは空でもOK(プレゼントになります)。出すカードは返事が来るまで預かり中になります。</p>
          <div class="btn-row">
            <button class="btn mini ${tab === "g" ? "" : "ghost"}" data-tab="g">出すカード</button>
            <button class="btn mini ${tab === "w" ? "" : "ghost"}" data-tab="w">ほしいカード</button>
          </div>
          <div class="btn-row">
            <button class="btn" id="makeBtn" ${sum(give) ? "" : "disabled"}>コードを作る</button>
            <button class="btn ghost" id="backBtn">もどる</button>
          </div>
        </div>
        <div class="panel">${filterBarHTML(tf)}<div class="deck-list">${tab === "g"
          ? all.filter((id) => col[id] && passFilter(id, tf)).map((id) => row(id, give, col[id], "g")).join("")
          : all.filter((id) => passFilter(id, tf)).map((id) => row(id, want, MAX_COPIES, "w")).join("")}</div></div>`;
      const q = (s) => $("#app").querySelectorAll(s);
      const bump = (map, id, d) => { map[id] = (map[id] || 0) + d; if (map[id] <= 0) delete map[id]; draw(); };
      q("[data-gp]").forEach((el) => { el.onclick = () => bump(give, el.dataset.gp, 1); });
      q("[data-gm]").forEach((el) => { el.onclick = () => bump(give, el.dataset.gm, -1); });
      q("[data-wp]").forEach((el) => { el.onclick = () => bump(want, el.dataset.wp, 1); });
      q("[data-wm]").forEach((el) => { el.onclick = () => bump(want, el.dataset.wm, -1); });
      q("[data-tab]").forEach((el) => { el.onclick = () => { tab = el.dataset.tab; draw(); }; });
      q("[data-info]").forEach((el) => { el.onclick = () => modal(C[el.dataset.info].name, tcgHTML(el.dataset.info, { cls: "big" })); });
      wireFilter(tf, draw);
      $("#backBtn").onclick = showTrade;
      $("#makeBtn").onclick = () => {
        if (!canLose(sum(give))) { toast(`カードは最低${DECK_SIZE}枚残す必要があります`); return; }
        const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
        const code = encodeTrade({ t: "offer", id, from: tradeName(), give, want });
        const neg = Object.fromEntries(Object.entries(give).map(([k, n]) => [k, -n]));
        if (changeCollection(neg) === false) { toast("カードが足りません"); return; }
        setPending([...getPending(), { id, code, give, want, at: Date.now() }]);
        modal("申し込みコードができました", codeBox(code, "このコードを相手に送ってください。出すカードは預かり中になりました。"), [{ label: "OK", onClick: showTrade }]);
        wireCodeBox(code);
      };
    };
    draw();
  }

  function enterCode() {
    const m = modal("トレードコードを入力", `<textarea class="trade-code" id="codeIn" placeholder="SS1-…"></textarea>`, [
      { label: "読みこむ", keepOpen: true, onClick: () => handleCode($("#codeIn").value) }, { label: "やめる", cls: "ghost" }]);
    m.querySelector("#codeIn").focus();
  }
  function handleCode(code) {
    const o = decodeTrade(code);
    if (!o) { toast("コードが正しくありません(全部コピーできているか確認してください)"); return; }
    if (o.t === "offer") {
      if (getPending().some((p) => p.id === o.id)) { toast("これは自分の申し込みコードです"); return; }
      if (getUsed().includes(o.id)) { toast("このコードはもう使われています"); return; }
      const col = getCollection();
      const lack = Object.entries(o.want).filter(([id, n]) => (col[id] || 0) < n);
      const wantN = Object.values(o.want).reduce((a, b) => a + b, 0);
      const can = !lack.length && canLose(Math.max(0, wantN - Object.values(o.give).reduce((a, b) => a + b, 0)));
      modal(`${who2(o.from)}からのトレード`, `
        <p><b>もらえる</b>:${cardsText(o.give)}</p>
        <p><b>わたす</b>:${cardsText(o.want)}</p>
        ${lack.length ? `<p class="warn">わたすカードが足りません:${cardsText(Object.fromEntries(lack))}</p>` : ""}
        ${!lack.length && !can ? `<p class="warn">カードは最低${DECK_SIZE}枚残す必要があります</p>` : ""}`, [
        { label: "交換する", cls: can ? "" : "ghost", onClick: () => {
          if (!can) { toast("交換できません"); return; }
          const delta = { ...o.give };
          Object.entries(o.want).forEach(([id, n]) => { delta[id] = (delta[id] || 0) - n; });
          const moved = changeCollection(delta);
          if (moved === false) { toast("交換できませんでした"); return; }
          addUsed(o.id);
          const reply = encodeTrade({ t: "reply", id: o.id, from: tradeName(), give: o.want, want: o.give });
          modal("交換しました!", `<div class="cards pack-open">${Object.keys(o.give).map((id) => tcgHTML(id)).join("")}</div>
            ${codeBox(reply, "<b>この返事コードを相手に送り返してください。</b>相手が入力すると、相手にカードが届きます。")}`, [{ label: "OK", onClick: showTrade }]);
          wireCodeBox(reply);
        } }, { label: "やめる", cls: "ghost" }]);
    } else {
      const pend = getPending();
      const i = pend.findIndex((p) => p.id === o.id);
      if (i < 0) { toast(getUsed().includes(o.id) ? "このトレードはもう完了しています" : "この返事コードに合う申し込みがありません"); return; }
      const [p] = pend.splice(i, 1);
      setPending(pend); addUsed(o.id);
      if (Object.keys(p.want).length) changeCollection(p.want);
      modal("トレード完了!", Object.keys(p.want).length
        ? `<p>${who2(o.from)}からカードが届きました。</p><div class="cards pack-open">${Object.keys(p.want).map((id) => tcgHTML(id)).join("")}</div>`
        : "<p>プレゼントが相手に届きました。</p>", [{ label: "OK", onClick: showTrade }]);
    }
  }

  // ===== デッキ一覧(複数のデッキを保存・切りかえ) =====
  function showDeckList() {
    const decks = getDecks();
    const a = getActive();
    const col = getCollection();
    $("#app").innerHTML = `
      <div class="panel">
        <h2>デッキ一覧 <small class="muted">${decks.length}/${MAX_DECKS}</small></h2>
        <p class="muted" style="margin:0">デッキは${MAX_DECKS}個まで保存できます。「使う」にしたデッキで対戦します。</p>
        ${decks.map((d, i) => {
          const ok = isValidDeck(d.cards, col);
          return `<div class="deck-slot ${i === a ? "active" : ""}">
            <div class="ds-info"><b>${esc(d.name)}</b> ${i === a ? '<span class="stat">使用中</span>' : ""}<br>
              <small class="${ok ? "muted" : "warn"}">${d.cards.length}/${DECK_SIZE}枚${ok ? "" : "(未完成)"}</small> ${colorSummary(d.cards)}</div>
            <div class="btn-row">
              <button class="btn mini" data-use="${i}" ${i === a || !ok ? "disabled" : ""}>使う</button>
              <button class="btn sub mini" data-edit="${i}">編集</button>
              <button class="btn ghost mini" data-copy="${i}" ${decks.length >= MAX_DECKS ? "disabled" : ""}>コピー</button>
              <button class="btn ghost mini" data-del="${i}" ${decks.length <= 1 ? "disabled" : ""}>削除</button>
            </div>
          </div>`;
        }).join("")}
        <div class="btn-row">
          <button class="btn" id="newDeckBtn" ${decks.length >= MAX_DECKS ? "disabled" : ""}>＋ 新しいデッキ</button>
          <button class="btn ghost" id="backBtn">もどる</button>
        </div>
      </div>`;
    const q = (sel) => $("#app").querySelectorAll(sel);
    q("[data-use]").forEach((el) => { el.onclick = () => { setActive(+el.dataset.use); toast("使うデッキを変えました"); showDeckList(); }; });
    q("[data-edit]").forEach((el) => { el.onclick = () => showDeckEditor(+el.dataset.edit); });
    q("[data-copy]").forEach((el) => { el.onclick = () => {
      const src = decks[+el.dataset.copy];
      decks.push({ name: (src.name + "のコピー").slice(0, 16), cards: src.cards.slice() });
      setDecks(decks); toast("コピーしました"); showDeckList();
    }; });
    q("[data-del]").forEach((el) => { el.onclick = () => {
      const i = +el.dataset.del;
      modal("デッキを削除しますか?", `<p>「${esc(decks[i].name)}」を削除します。カードはなくなりません。</p>`, [
        { label: "削除する", onClick: () => {
          const cur = getActive();
          decks.splice(i, 1); setDecks(decks);
          setActive(i === cur ? 0 : i < cur ? cur - 1 : cur);
          toast("削除しました"); showDeckList();
        } }, { label: "やめる", cls: "ghost" }]);
    }; });
    $("#newDeckBtn").onclick = () => { showDeckEditor(-1); };
    $("#backBtn").onclick = showMenu;
  }

  // ===== デッキ編集 =====
  // slot:編集するデッキの番号(-1 は新しいデッキ)
  function showDeckEditor(slot = getActive()) {
    const col = getCollection();
    const decks = getDecks();
    const isNew = slot < 0 || slot >= decks.length;
    let name = isNew ? `デッキ${decks.length + 1}` : decks[slot].name;
    let deck = isNew ? [] : decks[slot].cards.slice();
    let dirty = false;
    const attrOrder = Object.keys(COLORS);
    const allIds = Object.keys(C).sort((a, b) => attrOrder.indexOf(C[a].attr) - attrOrder.indexOf(C[b].attr) || C[a].cost - C[b].cost);
    const f = { color: "all", type: "all", owned: true };
    const draw = () => {
      const ids = allIds.filter((id) => passFilter(id, f, col));
      const cnt = countOf(deck);
      const byType = (t) => deck.filter((id) => C[id].type === t).length;
      const colorCnt = attrOrder.map((a) => [a, deck.filter((id) => C[id].attr === a).length]).filter(([, n]) => n);
      $("#app").innerHTML = `
        <div class="panel">
          <h2>デッキ編集 <span class="${deck.length === DECK_SIZE ? "" : "warn"}">${deck.length}/${DECK_SIZE}枚</span></h2>
          <label class="deck-name">デッキ名 <input id="deckName" maxlength="16" value="${esc(name)}"></label>
          <p class="muted" style="margin:0">ユニット${byType("unit")}・技${byType("tech")}・トラップ${byType("trap")}・アイテム${byType("item")}/同じカードは${MAX_COPIES}枚まで<br>
            色:${colorCnt.map(([a, n]) => `${COLORS[a].name}${n}`).join(" ") || "—"}(同じ色を多くすると軽減でコストが下がる)<br>${DECK_SIZE}枚そろっていなくても保存できます(対戦には${DECK_SIZE}枚必要)</p>
          <div class="btn-row">
            <button class="btn" id="saveBtn" ${deck.length ? "" : "disabled"}>保存</button>
            <button class="btn sub" id="autoBtn">おまかせ編成</button>
            <button class="btn ghost" id="clearBtn" ${deck.length ? "" : "disabled"}>空にする</button>
            <button class="btn ghost" id="backBtn">もどる</button>
          </div>
        </div>
        <div class="panel">${filterBarHTML(f, { owned: true })}<p class="muted" style="margin:4px 0">${ids.length}種を表示</p><div class="deck-list">${ids.map((id) => {
          const k = C[id]; const c = COLORS[k.attr]; const own = col[id] || 0; const inD = cnt[id] || 0;
          if (!own) return `<div class="deck-row unknown" style="--attr:${c.color}"><span class="dot"></span><span class="dr-cost">${k.cost}</span><span class="dr-name">?????(${c.name})</span><span class="t-rar">${k.rarity}</span></div>`;
          const desc = k.type === "unit" ? `${kwText(id)} ${k.levels.map((l) => l[1]).join("→")}${k.text ? " " + k.text : ""}` : `【${TYPE_LABEL[k.type]}】${k.text}`;
          return `<div class="deck-row" style="--attr:${c.color}">
            <span class="dot"></span><span class="dr-cost">${k.cost}</span>
            <span class="dr-name" data-info="${id}"><b>${k.name}</b> <span class="t-rar">${k.rarity}</span><br><small class="muted">${desc}</small></span>
            <span class="dr-num">${inD}/${Math.min(own, MAX_COPIES)}<br><small class="muted">所持${own}</small></span>
            <button class="btn ghost mini" data-minus="${id}" ${inD ? "" : "disabled"}>−</button>
            <button class="btn mini" data-plus="${id}" ${inD < Math.min(own, MAX_COPIES) && deck.length < DECK_SIZE ? "" : "disabled"}>+</button>
          </div>`;
        }).join("")}</div></div>`;
      $("#app").querySelectorAll("[data-plus]").forEach((el) => { el.onclick = () => { deck.push(el.dataset.plus); dirty = true; draw(); }; });
      $("#app").querySelectorAll("[data-minus]").forEach((el) => { el.onclick = () => { deck.splice(deck.indexOf(el.dataset.minus), 1); dirty = true; draw(); }; });
      $("#deckName").oninput = (e) => { name = e.target.value; dirty = true; };
      wireFilter(f, draw);
      $("#app").querySelectorAll("[data-info]").forEach((el) => { el.onclick = () => modal(C[el.dataset.info].name, tcgHTML(el.dataset.info, { cls: "big" })); });
      $("#saveBtn").onclick = () => {
        const ds = getDecks();
        const entry = { name: name.trim().slice(0, 16) || `デッキ${ds.length + 1}`, cards: deck.slice() };
        if (isNew) { ds.push(entry); slot = ds.length - 1; } else ds[slot] = entry;
        setDecks(ds);
        // 完成したデッキはそのまま「使うデッキ」にする
        if (isValidDeck(entry.cards, col)) setActive(slot);
        toast(isValidDeck(entry.cards, col) ? "デッキを保存しました(このデッキを使います)" : `保存しました(あと${DECK_SIZE - deck.length}枚で完成)`);
        showDeckList();
      };
      $("#autoBtn").onclick = () => { deck = autoBuild(col); dirty = true; draw(); toast("2色を中心に組みました"); };
      $("#clearBtn").onclick = () => { deck = []; dirty = true; draw(); };
      $("#backBtn").onclick = () => {
        if (!dirty) { showDeckList(); return; }
        modal("保存せずにもどりますか?", "<p>変更した内容は消えます。</p>", [
          { label: "もどる", onClick: showDeckList }, { label: "編集を続ける", cls: "ghost" }]);
      };
    };
    draw();
  }

  // ===== バトル本体 =====
  let G = null;
  let uidSeq = 0;

  const newPlayer = (name, deck) => ({ name, life: START_LIFE, reserve: START_RESERVE, rest: 0, deck: shuffle(deck), hand: [], field: [], items: [], shieldUsed: false });
  const opp = (P) => (P === G.me ? G.cpu : G.me);
  const who = (P) => (P === G.me ? "あなた" : esc(P.name));
  const canAttack = (u) => !u.tapped && G.turnNo > 1; // いちばん最初のターンはアタックできない
  function log(t) { G.log.unshift(t); G.log = G.log.slice(0, 50); }

  function drawCard(P) {
    if (!P.deck.length) return false;
    P.hand.push(P.deck.pop());
    return true;
  }

  function startBattle(ri) {
    if (!isValidDeck(getDeck(), getCollection())) {
      modal("デッキが未完成です", `<p>使うデッキが${DECK_SIZE}枚そろっていません。デッキ一覧で完成させるか、別のデッキを「使う」にしてください。</p>`,
        [{ label: "デッキ一覧へ", onClick: showDeckList }, { label: "とじる", cls: "ghost" }]);
      return;
    }
    const rival = RIVALS[ri];
    const pool = {};
    Object.keys(C).forEach((id) => { if (rival.rarity.includes(C[id].rarity)) pool[id] = MAX_COPIES; });
    const rivalColors = shuffle(Object.keys(COLORS)).slice(0, 2);
    G = { rival, ri, log: [], over: false, busy: true, turnNo: 0 };
    G.me = newPlayer("あなた", getDeck());
    G.cpu = newPlayer(rival.name, autoBuild(pool, rivalColors));
    for (let i = 0; i < START_HAND; i++) { drawCard(G.me); drawCard(G.cpu); }
    const first = Math.random() < 0.5 ? G.me : G.cpu;
    log(`対戦開始!相手は${rivalColors.map((a) => COLORS[a].name).join("・")}のデッキ。${who(first)}の先攻です。`);
    beginTurn(first);
  }

  function beginTurn(P) {
    if (G.over) return;
    G.active = P;
    G.turnNo++;
    if (G.turnNo > 1) {
      const up = 1 + itemSum(P, "coreUp");
      P.reserve += up;
      for (let i = 0; i < 1 + itemSum(P, "drawUp"); i++) {
        if (!drawCard(P)) { log(`${who(P)}の山札がなくなった!`); return finish(opp(P)); }
      }
      const lifeUp = P.items.find((it) => C[it.id].effect.lifeUp);
      if (lifeUp && P.life <= C[lifeUp.id].effect.lifeUp) { P.life += 1; log(`  「${C[lifeUp.id].name}」でライフ+1`); }
      const wt = itemSum(P, "waveTurn");
      if (wt) { const t = autoTarget(opp(P), "wave", wt); if (t) drainCores(opp(P), t, wt); }
    }
    // リフレッシュ
    P.field.forEach((u) => { u.tapped = false; u.temp = 0; });
    P.reserve += P.rest; P.rest = 0;
    P.shieldUsed = false; opp(P).shieldUsed = false;
    log(`―― ${who(P)}のターン ――`);
    if (P === G.cpu) { G.busy = true; render(); cpuTurn(); }
    else { G.busy = false; render(); }
  }

  // ----- ユニットの退場・コアの移動 -----
  function removeUnit(P, u, why) {
    P.field = P.field.filter((x) => x !== u);
    P.reserve += Math.max(0, u.cores); // のっていたコアは持ち主のリザーブへ
    log(`  「${C[u.id].name}」が${why || "退場"}`);
  }
  function drainCores(P, u, n) {
    const k = Math.min(n, u.cores);
    u.cores -= k; P.rest += k;
    log(`  「${C[u.id].name}」のコア${k}個が休憩室へ`);
    if (u.cores <= 0) { P.field = P.field.filter((x) => x !== u); log(`  → コアがなくなり「${C[u.id].name}」が退場`); }
  }

  // 効果の対象を自動でえらぶ(相手のいちばん強いユニット)
  function autoTarget(O, kind, n) {
    let list = O.field.slice();
    if (kind === "destroy") list = list.filter((u) => power(u) <= n);
    if (kind === "tap") list = list.filter((u) => !u.tapped);
    if (kind === "wave") {
      const kill = list.filter((u) => u.cores <= n);
      if (kill.length) list = kill;
    }
    return list.sort((a, b) => power(b) - power(a))[0] || null;
  }
  function targetsFor(P, eff) {
    const O = opp(P);
    if (eff.destroy) return O.field.filter((u) => power(u) <= eff.destroy);
    if (eff.tap) return O.field.filter((u) => !u.tapped);
    if (eff.buff) return P.field;
    return null;
  }

  // 相手の山札を上からn枚捨てる(青の得意技)。山札がなくなると、次に引けずに負けになる
  function millCards(O, n) {
    const k = Math.min(n, O.deck.length);
    O.deck.splice(O.deck.length - k, k);
    if (k) log(`  ${who(O)}の山札を${k}枚捨てた(残り${O.deck.length}枚)`);
  }
  function applyEffect(P, eff, target) {
    const O = opp(P);
    if (eff.draw) { for (let i = 0; i < eff.draw; i++) drawCard(P); log(`  カードを${eff.draw}枚引いた`); }
    if (eff.life) { P.life = Math.min(MAX_LIFE, P.life + eff.life); log(`  ライフ+${eff.life}(${P.life})`); }
    if (eff.cores) { P.reserve += eff.cores; log(`  リザーブにコア+${eff.cores}`); }
    if (eff.destroy) { const t = target || autoTarget(O, "destroy", eff.destroy); if (t) removeUnit(O, t); }
    if (eff.tap) { const t = target || autoTarget(O, "tap"); if (t) { t.tapped = true; log(`  「${C[t.id].name}」を休憩させた`); } }
    if (eff.wave) { const t = autoTarget(O, "wave", eff.wave); if (t) drainCores(O, t, eff.wave); }
    if (eff.mill) millCards(O, eff.mill);
    if (eff.refresh) {
      const list = P.field.filter((u) => u.tapped).sort((a, b) => power(b) - power(a)).slice(0, eff.refresh);
      list.forEach((u) => { u.tapped = false; });
      if (list.length) log(`  ${list.map((u) => `「${C[u.id].name}」`).join("")}が元にもどった(回復)`);
    }
    if (eff.buff && target) { target.temp = (target.temp || 0) + eff.buff; log(`  「${C[target.id].name}」の技術力+${eff.buff}`); }
  }

  // 固有スキル(色ごと)+追加効果
  function onPlayUnit(P, u) {
    const k = C[u.id];
    if (k.attr === "カラー") applyEffect(P, { life: k.kw });
    if (k.attr === "パーマ") applyEffect(P, { wave: k.kw });
    if (k.attr === "ケア") applyEffect(P, { cores: k.kw });
    if (k.extra?.onPlay) applyEffect(P, k.extra.onPlay);
  }
  function onAttackUnit(P, u) {
    const k = C[u.id];
    if (k.attr === "カット") { u.temp = (u.temp || 0) + k.kw; log(`  【スピードカット】技術力+${k.kw}`); }
    if (k.attr === "スタイリング") { log(`  【仕上げ】`); millCards(opp(P), k.kw); }
    const atk = itemSum(P, "atkUp");
    if (atk) { u.temp = (u.temp || 0) + atk; log(`  アイテムの効果で技術力+${atk}`); }
    const mill = itemSum(P, "millUp");
    if (mill) millCards(opp(P), mill);
    if (k.extra?.onAttack) applyEffect(P, k.extra.onAttack);
  }

  function playCard(P, handIdx, target) {
    const id = P.hand[handIdx];
    const k = C[id];
    const cost = costOf(P, id);
    P.reserve -= cost; P.rest += cost;
    P.hand.splice(handIdx, 1);
    if (k.type === "unit") {
      P.reserve -= 1;
      const u = { uid: ++uidSeq, id, cores: 1, tapped: false, temp: 0 };
      P.field.push(u);
      log(`${who(P)}:「${k.name}」を場に出した(コスト${cost})`);
      onPlayUnit(P, u);
    } else if (k.type === "item") {
      P.items.push({ uid: ++uidSeq, id });
      log(`${who(P)}:アイテム「${k.name}」を置いた`);
    } else {
      log(`${who(P)}:技「${k.name}」を使った`);
      applyEffect(P, k.effect, target);
    }
  }

  // ----- アタック -----
  async function attack(P, uid) {
    const D = opp(P);
    const a = P.field.find((u) => u.uid === uid);
    const ak = C[a.id];
    a.tapped = true;
    log(`${who(P)}:「${ak.name}」でアタック!`);
    onAttackUnit(P, a);
    render();
    // トラップ
    const tr = D === G.cpu ? cpuTrap(a, D) : await playerTrap(a, D);
    let negate = false;
    if (tr) {
      const tk = C[D.hand[tr.idx]];
      const cost = costOf(D, D.hand[tr.idx]);
      D.reserve -= cost; D.rest += cost;
      D.hand.splice(tr.idx, 1);
      log(`${who(D)}:トラップ「${tk.name}」発動!`);
      const e = tk.effect;
      if (e.negate) { negate = true; log("  このアタックの髪へのダメージは0になる"); }
      if (e.destroyAttacker && power(a) <= e.destroyAttacker) removeUnit(P, a);
      if (e.drainAttacker) drainCores(P, a, e.drainAttacker);
      if (e.bounceAttacker && P.field.includes(a)) { P.field = P.field.filter((x) => x !== a); P.reserve += a.cores; P.hand.push(a.id); log(`  「${ak.name}」が手札にもどった`); }
      // トラップのそのほかの効果(カードを引く・ライフ・コア・山札を捨てる・回復)
      const { draw, life, cores, mill, refresh } = e;
      if (draw || life || cores || mill || refresh) applyEffect(D, { draw, life, cores, mill, refresh });
      render();
    }
    if (!P.field.includes(a)) { log("  → アタック終了"); render(); return; }
    // ブロック
    const blockers = ak.extra?.unblockable ? [] : D.field.filter((u) => !u.tapped);
    const b = blockers.length ? (D === G.cpu ? cpuChooseBlock(a, blockers, D) : await playerChooseBlock(a, blockers, D)) : null;
    if (b) {
      b.tapped = true;
      b.temp = (b.temp || 0) + guardBonus(D, b);
      const ap = power(a), bp = power(b);
      log(`  「${C[b.id].name}」がブロック!(${ap} 対 ${bp})`);
      if (ap > bp) removeUnit(D, b);
      else if (bp > ap) removeUnit(P, a);
      else { removeUnit(D, b); removeUnit(P, a); }
      b.temp = 0;
    } else {
      let dmg = ak.dmg || 1;
      if (negate) dmg = 0;
      const shield = hasItem(D, "shield");
      if (dmg > 0 && shield.length && !D.shieldUsed) { dmg -= 1; D.shieldUsed = true; log(`  「${C[shield[0].id].name}」で髪へのダメージ-1`); }
      if (dmg > 0) {
        dmg = Math.min(dmg, D.life);
        D.life -= dmg; D.reserve += dmg;
        log(`  💥 髪に${dmg}ダメージ!${who(D)}のライフ${D.life}`);
      } else log("  髪へのダメージを防いだ!");
    }
    a.temp = 0;
    if (ak.extra?.vigilant && P.field.includes(a)) { a.tapped = false; log(`  「${ak.name}」は休憩せずに元にもどった`); }
    render();
    checkWin();
  }

  function checkWin() {
    if (G.over) return true;
    if (G.cpu.life <= 0) { finish(G.me); return true; }
    if (G.me.life <= 0) { finish(G.cpu); return true; }
    return false;
  }

  function finish(winner) {
    G.over = true; G.busy = true;
    render();
    const win = winner === G.me;
    const earned = win ? G.rival.reward : LOSE_REWARD;
    const bal = money.add(earned);
    if (win) { const w = store.get("battle:wins", {}); w[G.ri] = (w[G.ri] || 0) + 1; store.set("battle:wins", w); }
    modal(win ? "🎉 勝利!" : "敗北…", `<p>${win ? `「${esc(G.rival.name)}」に勝ちました!` : "次はデッキを見直して再挑戦!"}</p>
      <p>💎 サロンマネー <b>+${money.fmt(earned)}</b>(所持 ${money.fmt(bal)})</p>`,
      [{ label: "もう一度", onClick: () => startBattle(G.ri) }, { label: "メニューへ", cls: "ghost", onClick: showMenu }]);
  }

  // ===== プレイヤーの操作 =====
  function playable(P, id) {
    const k = C[id];
    if (k.type === "trap") return false;
    if (needOf(P, id) > P.reserve) return false;
    if (k.type === "unit" && P.field.length >= MAX_FIELD) return false;
    if (k.type === "item" && P.items.length >= MAX_ITEMS) return false;
    if (k.type === "tech") {
      const t = targetsFor(P, k.effect); if (t && t.length === 0) return false;
      if (k.effect.refresh && !k.effect.draw && !P.field.some((u) => u.tapped)) return false; // 回復する相手がいない
    }
    return true;
  }

  function onHandClick(i) {
    if (G.busy || G.active !== G.me) return;
    const P = G.me;
    const id = P.hand[i];
    const k = C[id];
    if (k.type === "trap") { toast("トラップは相手のアタック中に使えます"); return; }
    if (needOf(P, id) > P.reserve) { toast(`コアが足りません(必要${needOf(P, id)}${k.type === "unit" ? "=コスト+のせる1個" : ""})`); return; }
    if (!playable(P, id)) { toast(k.type === "unit" ? `場には${MAX_FIELD}体までです` : k.type === "item" ? `アイテムは${MAX_ITEMS}枚までです` : "効果の対象がいません"); return; }
    const targets = k.type === "tech" ? targetsFor(P, k.effect) : null;
    if (targets && targets.length) {
      const m = modal(`「${k.name}」の対象をえらぶ`, `<div class="cards">${targets.map((u) => tcgHTML(u.id, { inst: u, data: `data-t="${u.uid}"`, can: true })).join("")}</div>
        <p class="muted">${k.effect.buff ? "自分の" : "相手の"}ユニットをタップ</p>`, [{ label: "やめる", cls: "ghost" }]);
      m.querySelectorAll("[data-t]").forEach((el) => {
        el.onclick = () => { SC.closeModal(); const t = [...P.field, ...G.cpu.field].find((u) => u.uid === +el.dataset.t); playCard(P, i, t); render(); checkWin(); };
      });
      return;
    }
    playCard(P, i, null);
    render();
    checkWin();
  }

  // 自分のユニットをタップ → アタック/コアの出し入れ
  function onFieldClick(uid) {
    if (G.busy || G.active !== G.me) return;
    const P = G.me;
    const u = P.field.find((x) => x.uid === uid);
    if (!u) return;
    const k = C[u.id];
    const next = k.levels[lvIndex(u) + 1];
    const btns = [];
    if (canAttack(u)) btns.push({ label: "⚔ アタック", onClick: async () => { G.busy = true; await attack(P, uid); if (!G.over) { G.busy = false; render(); } } });
    btns.push({ label: "コア+1", cls: "sub", onClick: () => { if (P.reserve < 1) { toast("リザーブにコアがありません"); } else { P.reserve--; u.cores++; } render(); onFieldClick(uid); } });
    btns.push({ label: "コア−1", cls: "ghost", onClick: () => { if (u.cores <= 1) { toast("コアは最低1個必要です"); } else { u.cores--; P.reserve++; } render(); onFieldClick(uid); } });
    btns.push({ label: "とじる", cls: "ghost" });
    modal(k.name, `${tcgHTML(u.id, { inst: u, cls: "big" })}
      <p class="center">のっているコア <b>${u.cores}</b>/リザーブ <b>${P.reserve}</b><br>
      ${next ? `あと<b>${next[0] - u.cores}</b>個でLv${lvIndex(u) + 2}(技術力${next[1]})` : "最大レベルです"}<br>
      <span class="muted">${u.tapped ? "休憩中なのでアタックできません" : G.turnNo === 1 ? "最初のターンはアタックできません" : ""}</span></p>`, btns);
  }

  function playerTrap(a, D) {
    const usable = D.hand.map((id, i) => ({ id, i })).filter(({ id }) => {
      const k = C[id];
      if (k.type !== "trap" || costOf(D, id) > D.reserve) return false;
      if (k.effect.destroyAttacker && power(a) > k.effect.destroyAttacker) return false;
      return true;
    });
    if (!usable.length) return Promise.resolve(null);
    return new Promise((resolve) => {
      const m = modal("トラップを使いますか?", `<p>「${C[a.id].name}」(技術力${power(a)}・髪へのダメージ${C[a.id].dmg || 1})がアタックしてきた!</p>
        <div class="cards">${usable.map(({ id, i }) => tcgHTML(id, { data: `data-tr="${i}"`, can: true, player: D })).join("")}</div>
        <p class="muted">リザーブ ${D.reserve}。タップで発動</p>`, [{ label: "使わない", cls: "ghost", onClick: () => resolve(null) }]);
      m.querySelectorAll("[data-tr]").forEach((el) => { el.onclick = () => { SC.closeModal(); resolve({ idx: +el.dataset.tr }); }; });
    });
  }

  function playerChooseBlock(a, blockers, D) {
    return new Promise((resolve) => {
      const ak = C[a.id];
      const dmg = ak.dmg || 1;
      const html = `<p>「${ak.name}」(技術力${power(a)})がアタック中!</p>
        <p>ブロックするユニットをえらぶか、そのまま受けます(髪へのダメージ${dmg})。</p>
        <div class="cards">${blockers.map((b) => {
          const bp = power(b) + guardBonus(D, b);
          const res = bp > power(a) ? `勝てる(${bp})` : bp < power(a) ? `負ける(${bp})` : `相打ち(${bp})`;
          return tcgHTML(b.id, { inst: b, data: `data-b="${b.uid}"`, can: true, badge: res });
        }).join("")}</div>`;
      const m = modal("ブロックしますか?", html, [{ label: `受ける(ライフ-${dmg})`, cls: "ghost", onClick: () => resolve(null) }]);
      m.querySelectorAll("[data-b]").forEach((el) => { el.onclick = () => { SC.closeModal(); resolve(blockers.find((b) => b.uid === +el.dataset.b)); }; });
    });
  }

  // ===== CPUの考え方 =====
  function cpuChooseBlock(a, blockers, D) {
    const ap = power(a);
    const dmg = C[a.id].dmg || 1;
    const eff = (b) => power(b) + guardBonus(D, b);
    const wins = blockers.filter((b) => eff(b) > ap).sort((x, y) => power(x) - power(y));
    if (wins.length) return wins[0];
    const ties = blockers.filter((b) => eff(b) === ap && C[b.id].cost <= C[a.id].cost);
    if (ties.length) return ties[0];
    // ライフが少ないときは、負けるとわかっていてもブロックして守る
    if (D.life <= dmg + 1 || (D.life <= 3 && Math.random() < 0.6)) return blockers.slice().sort((x, y) => power(x) - power(y))[0];
    return null;
  }

  function cpuTrap(a, D) {
    const opts = D.hand.map((id, i) => ({ id, i, k: C[id] })).filter(({ id, k }) => k.type === "trap" && costOf(D, id) <= D.reserve
      && !(k.effect.destroyAttacker && power(a) > k.effect.destroyAttacker));
    if (!opts.length) return null;
    const blockers = C[a.id].extra?.unblockable ? [] : D.field.filter((u) => !u.tapped);
    const goodBlock = blockers.some((b) => power(b) + guardBonus(D, b) > power(a));
    if (goodBlock) return null;
    const dmg = C[a.id].dmg || 1;
    const big = C[a.id].cost >= 4 || power(a) >= 6;
    const rank = (o) => (o.k.effect.destroyAttacker ? 4 : o.k.effect.bounceAttacker ? 3 : o.k.effect.drainAttacker && a.cores <= o.k.effect.drainAttacker ? 3 : o.k.effect.negate ? 2 : 1);
    const best = opts.sort((x, y) => rank(y) - rank(x))[0];
    if (big || D.life <= dmg + 1 || Math.random() < 0.5) return { idx: best.i };
    return null;
  }

  function cpuPickPlay(P) {
    const keep = Math.min(...P.hand.filter((id) => C[id].type === "trap").map((id) => costOf(P, id)), 99);
    const budget = P.reserve - (keep < 99 ? keep : 0);
    let best = null;
    P.hand.forEach((id, i) => {
      const k = C[id];
      if (!playable(P, id)) return;
      const need = needOf(P, id);
      if (need > budget && !(k.type === "unit" && P.field.length === 0 && need <= P.reserve)) return;
      let score = value(id) + k.cost * 0.5;
      let target = null;
      if (k.type === "tech") {
        const e = k.effect;
        const ts = targetsFor(P, e);
        if (ts) target = ts.sort((a, b) => power(b) - power(a))[0];
        if (e.buff) score -= 4; // 攻撃前に使うのはもったいないので後回し
        if (e.destroy || e.tap) score += target ? power(target) : -9;
        if (e.life && P.life >= START_LIFE) score -= 3;
        if (e.mill) score += 1 + e.mill * 0.5;
        if (e.cores && !e.draw && !e.tap && !P.hand.some((h) => h !== id && needOf(P, h) > P.reserve && needOf(P, h) <= P.reserve + e.cores)) return;
      }
      if (k.type === "item") score += 1;
      if (!best || score > best.score) best = { i, score, target };
    });
    return best;
  }

  function cpuLevelUp(P) {
    const keep = Math.min(...P.hand.filter((id) => C[id].type === "trap").map((id) => costOf(P, id)), 99);
    let spare = P.reserve - (keep < 99 ? keep : 0);
    const units = P.field.slice().sort((a, b) => C[b.id].cost - C[a.id].cost);
    for (const u of units) {
      const next = C[u.id].levels[lvIndex(u) + 1];
      if (!next) continue;
      const need = next[0] - u.cores;
      if (need <= spare) { u.cores += need; P.reserve -= need; spare -= need; log(`${who(P)}:「${C[u.id].name}」をLv${lvIndex(u) + 1}に`); }
    }
  }

  async function cpuTurn() {
    const P = G.cpu;
    await sleep(600);
    for (let n = 0; n < 12 && !G.over; n++) {
      const play = cpuPickPlay(P);
      if (!play) break;
      playCard(P, play.i, play.target);
      render();
      if (checkWin()) return;
      await sleep(700);
    }
    cpuLevelUp(P);
    render();
    await sleep(500);
    const keepBack = P.life <= 2 ? 1 : 0;
    const attackers = P.field.filter(canAttack).sort((a, b) => power(b) - power(a));
    let sent = 0;
    for (const a of attackers) {
      if (G.over) return;
      if (!P.field.includes(a) || !canAttack(a)) continue;
      if (P.field.filter((u) => !u.tapped).length <= keepBack) break;
      const blockers = G.me.field.filter((u) => !u.tapped);
      const strongest = blockers.length ? Math.max(...blockers.map((b) => power(b) + guardBonus(G.me, b))) : -1;
      const ap = power(a) + attackBonus(G.cpu, a);
      const go = C[a.id].extra?.unblockable || !blockers.length || ap > strongest || G.me.life <= 2 || (ap === strongest && Math.random() < 0.4);
      if (!go) continue;
      await attack(P, a.uid);
      sent++;
      if (G.over) return;
      await sleep(700);
    }
    if (!G.over) beginTurn(G.me);
  }

  // ===== 画面表示 =====
  const hearts = (n) => "💗".repeat(Math.max(0, n)) || "0";
  const coresTxt = (n) => `◆${n}`;

  function render() {
    if (!G) return;
    const me = G.me, cpu = G.cpu;
    const myTurn = G.active === me && !G.busy;
    const items = (P) => (P.items.length ? `<div class="items">${P.items.map((it) => `<span class="item-chip" style="--attr:${colorOf(it.id).color}" title="${esc(C[it.id].text)}">🧴${C[it.id].name}</span>`).join("")}</div>` : "");
    $("#app").innerHTML = `
      <div class="bt-side cpu-side">
        <div class="stats">
          <span class="stat"><b>${esc(cpu.name)}</b></span>
          <span class="stat">ライフ ${hearts(cpu.life)}</span>
          <span class="stat">リザーブ ${coresTxt(cpu.reserve)}</span>
          <span class="stat">休憩室 ${coresTxt(cpu.rest)}</span>
          <span class="stat cpu-hand">手札 ${'<img src="img/back.jpg" alt="">'.repeat(Math.min(cpu.hand.length, 8))}${cpu.hand.length}</span>
          <span class="stat">山札 ${cpu.deck.length}</span>
        </div>
        ${items(cpu)}
        <div class="field">${cpu.field.map((u) => tcgHTML(u.id, { inst: u })).join("") || '<p class="muted">(場にユニットはいません)</p>'}</div>
      </div>
      <div class="log bt-log">${G.log.map((l) => `<p>${l}</p>`).join("")}</div>
      <div class="bt-side me-side">
        <div class="field" id="myField">${me.field.map((u) => tcgHTML(u.id, { inst: u, data: `data-u="${u.uid}"`, can: myTurn && canAttack(u), badge: myTurn && canAttack(u) ? "アタック可" : "" })).join("") || '<p class="muted">(場にユニットはいません)</p>'}</div>
        ${items(me)}
        <div class="stats">
          <span class="stat"><b>あなた</b></span>
          <span class="stat">ライフ ${hearts(me.life)}</span>
          <span class="stat">リザーブ <b>${coresTxt(me.reserve)}</b></span>
          <span class="stat">休憩室 ${coresTxt(me.rest)}</span>
          <span class="stat">山札 ${me.deck.length}</span>
        </div>
        <div class="hand" id="myHand">${me.hand.map((id, i) => tcgHTML(id, { data: `data-h="${i}"`, can: myTurn && playable(me, id), player: me })).join("")}</div>
        <div class="btn-row">
          <button class="btn" id="endBtn" ${myTurn ? "" : "disabled"}>${G.active === cpu && !G.over ? "相手のターン…" : "ターン終了"}</button>
          <button class="btn ghost" id="quitBtn">降参</button>
        </div>
        <p class="muted" style="margin:6px 0 0">手札をタップ=出す(左上=いまのコスト)/自分のユニットをタップ=アタック・コアの出し入れ</p>
      </div>`;
    $("#myHand").querySelectorAll("[data-h]").forEach((el) => { el.onclick = () => onHandClick(+el.dataset.h); });
    $("#myField").querySelectorAll("[data-u]").forEach((el) => { el.onclick = () => onFieldClick(+el.dataset.u); });
    $("#endBtn").onclick = () => { if (!myTurn) return; G.busy = true; beginTurn(G.cpu); };
    $("#quitBtn").onclick = () => modal("降参しますか?", "<p>負けになります(参加賞のサロンマネーはもらえます)。</p>", [
      { label: "降参する", onClick: () => { G.busy = true; finish(G.cpu); } }, { label: "続ける", cls: "ghost" }]);
  }

  function showRules() {
    modal("遊び方", `
      <p><b>勝ち方</b>:相手の<b>ライフ💗(${START_LIFE})</b>を0にする。相手が山札を引けなくなっても勝ち。</p>
      <p><b>サロンコア◆</b>:カードを出すのに使います。最初はリザーブに${START_RESERVE}個。</p>
      <ol>
        <li><b>コア</b>:ターンのはじめにリザーブにコア+1</li>
        <li><b>ドロー</b>:カードを1枚引く(いちばん最初のターンはコア・ドローなし)</li>
        <li><b>リフレッシュ</b>:休憩中のユニットが元にもどり、休憩室のコアがリザーブにもどる</li>
        <li><b>メイン</b>:コストぶんのコアを払ってカードを出す。払ったコアは休憩室へ。<br>
          ユニットは<b>コスト+のせるコア1個</b>が必要。のせたコアが増えると<b>レベルアップ</b>して技術力が上がる。<br>
          <b>軽減</b>:同じ色のカード(ユニット・アイテム)が自分の場にあると、1枚ごとにコスト-1。<br>
          ただし<b>上限あり</b>:そのカードに書かれた「軽減 最大○」の数まで(どのカードも最大${MAX_REDUCE}まで)。<br>
          例:コスト6・軽減 最大3のカードは、同じ色が場に3枚以上あってもコスト3まで。<br>
          手札のコストが<span class="t-cost down" style="display:inline-block;padding:0 7px;border-radius:50%">3</span>のように緑色なら、軽減されています。</li>
        <li><b>アタック</b>:ユニットをタップしてアタック(いちばん最初のターンはできない)。<br>
          相手は<b>トラップ</b>と<b>ブロック</b>で守れる。ブロックされたら技術力の大きい方が勝ち(同じなら相打ち)。<br>
          ブロックされなければ<b>髪へのダメージ</b>でライフ-1(減ったライフのコアは受けた側のリザーブへ)</li>
      </ol>
      <p><b>6つの色と固有スキル</b></p>
      <ul>${Object.entries(COLORS).map(([a, c]) => `<li><b>${c.name}・${a}</b>【${c.kw}】${KW_HELP[a]}<br><small>得意なこと:${c.trait}</small></li>`).join("")}</ul>
      <p class="muted">色ごとの得意なことは、初期のバトルスピリッツの色の傾向を参考にしたオリジナル設定です。</p>
      <p><b>トラップ</b>:相手のアタック中に使える。<b>アイテム</b>:場に置くと効果が続く。どちらも髪へのダメージを防ぐのに役立ちます。</p>
      <p><b>デッキ</b>:${DECK_SIZE}枚・同じカード${MAX_COPIES}枚まで。パックは💎${PACK_PRICE}SMで買えます。<br>
        デッキは${MAX_DECKS}個まで保存でき、メニューの「使うデッキ」で切りかえられます。</p>
      <p><b>売却</b>:いらないカードはサロンマネーに交換できます(N ${SELL_PRICE.N}/R ${SELL_PRICE.R}/SR ${SELL_PRICE.SR} SM)。<br>
        <b>トレード</b>:トレードコードを送り合って、ほかのプレイヤーとカードを交換できます。</p>
      <p class="muted">効果の対象は、ユニットの効果は自動で、技は自分でえらびます。</p>`);
  }

  window.addEventListener("DOMContentLoaded", () => {
    $("#rulesLink").onclick = (e) => { e.preventDefault(); showRules(); };
    showMenu();
  });

  // テスト用(ブラウザの開発ツールから状態を見るため)
  window.__battle = { get G() { return G; }, autoBuild, getCollection, value, getDecks, getActive, costOf, reduceOf, encodeTrade, decodeTrade, changeCollection, applyEffect, itemSum, onAttackUnit, beginTurn };
})();
