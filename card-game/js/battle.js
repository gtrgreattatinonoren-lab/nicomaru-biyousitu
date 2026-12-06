// ゲームC「指名争奪バトル」(カードバトル)
// スタイリストを場に出してアタック!相手の「評判」を0にしたら勝ち。
// A・Bで貯めたサロンマネーでカードパックを買い、デッキを強くしていく。
(() => {
  const { shuffle, pick, $, esc, store, toast, modal, money } = SC;
  const C = BATTLE_CARDS;

  const DECK_SIZE = 20;
  const MAX_COPIES = 3;
  const START_REP = 6;      // 評判(これが0になったら負け)
  const MAX_REP = 10;
  const START_HAND = 4;
  const MAX_FIELD = 5;
  const MAX_ENERGY = 8;     // やる気の上限
  const PACK_PRICE = 1000;
  const PACK_SIZE = 5;
  const LOSE_REWARD = 50;
  const ATTR_COLOR = { "カット": "#e88a7d", "カラー": "#e3b23c", "パーマ": "#a58fd6", "ケア": "#5fb39d", "接客": "#6f9fd8" };
  const RARITY_ORDER = { N: 0, R: 1, SR: 2 };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ===== コレクションとデッキの保存 =====
  function getCollection() {
    let col = store.get("battle:collection", null);
    if (!col) { col = { ...STARTER_COLLECTION }; store.set("battle:collection", col); }
    return col;
  }
  const setCollection = (c) => store.set("battle:collection", c);
  function getDeck() {
    let d = store.get("battle:deck", null);
    if (!d || !isValidDeck(d, getCollection())) { d = autoBuild(getCollection()); store.set("battle:deck", d); }
    return d;
  }
  function isValidDeck(deck, col) {
    if (deck.length !== DECK_SIZE) return false;
    const cnt = countOf(deck);
    return Object.entries(cnt).every(([id, n]) => C[id] && n <= MAX_COPIES && n <= (col[id] || 0));
  }
  function countOf(arr) { const c = {}; arr.forEach((id) => { c[id] = (c[id] || 0) + 1; }); return c; }

  // カードの強さの目安(おまかせ編成とCPUが使う)
  function value(id) {
    const k = C[id];
    let v = RARITY_ORDER[k.rarity] * 1.5;
    if (k.type === "unit") v += k.power - k.cost * 0.8 + (k.rush ? 1 : 0) + (k.double ? 1.5 : 0) + (k.guard ? 0.5 : 0) + (k.unblockable ? 2 : 0);
    const e = k.onPlay || {};
    v += (e.draw || 0) * 0.8 + (e.heal || 0) * 0.5 + (e.destroy ? 1 + e.destroy * 0.3 : 0) + (e.buff || 0) * 0.5 + (e.tap ? 0.8 : 0) + (e.energy ? 0.8 : 0);
    return v;
  }

  // 持っているカードから20枚のデッキを自動で作る(スタイリスト14枚+技6枚が目安)
  function autoBuild(col) {
    const pool = [];
    Object.entries(col).forEach(([id, n]) => { for (let i = 0; i < Math.min(n, MAX_COPIES); i++) pool.push(id); });
    const byVal = (a, b) => value(b) - value(a) || C[a].cost - C[b].cost;
    const units = pool.filter((id) => C[id].type === "unit").sort(byVal);
    const skills = pool.filter((id) => C[id].type === "skill").sort(byVal);
    // 重いカードばかりにならないよう、コスト5以上は6枚まで
    const deck = [];
    let heavy = 0;
    for (const id of units) {
      if (deck.length >= 14) break;
      if (C[id].cost >= 5) { if (heavy >= 6) continue; heavy++; }
      deck.push(id);
    }
    for (const id of skills) { if (deck.length >= DECK_SIZE) break; deck.push(id); }
    for (const id of units) { if (deck.length >= DECK_SIZE) break; if (countOf(deck)[id] >= Math.min(MAX_COPIES, col[id])) continue; deck.push(id); }
    return deck.slice(0, DECK_SIZE);
  }

  // ===== カードの見た目 =====
  function tcgHTML(id, opt = {}) {
    const k = C[id];
    const inst = opt.inst;
    const power = inst ? inst.power : k.power;
    const cls = ["tcg", k.type, `r-${k.rarity}`, opt.cls || "", inst?.tapped ? "tapped" : "", opt.can ? "can" : ""].join(" ");
    return `<div class="${cls}" ${opt.data || ""} style="--attr:${ATTR_COLOR[k.attr]}">
      <div class="t-head"><span class="t-cost">${k.cost}</span><span class="t-attr">${k.attr}</span><span class="t-rar">${k.rarity}</span></div>
      <div class="t-art" style="background-image:url('img/cards/${id}.jpg')"></div>
      <div class="t-name">${k.name}</div>
      <div class="t-text">${k.type === "skill" ? "【技】" : ""}${k.text || "—"}</div>
      ${k.type === "unit" ? `<div class="t-power">${power}${inst && power !== k.power ? "↑" : ""}</div>` : ""}
      ${inst?.tapped ? '<div class="t-state">休憩中</div>' : inst?.fresh && !k.rush ? '<div class="t-state">準備中</div>' : ""}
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
        <h2 style="font-size:1.4rem">指名争奪バトル</h2>
        <p>スタイリストを場に出してアタック!<br>相手の<b>評判</b>を0にしたら勝ち。</p>
        <div class="stats" style="justify-content:center">
          <span class="stat">💎 <b>${money.fmt(money.get())}</b></span>
          <span class="stat">📚 図鑑 ${owned}/${Object.keys(C).length}種</span>
        </div>
      </div>
      <div class="panel">
        <h2>対戦相手をえらぶ</h2>
        ${RIVALS.map((r, i) => `<div class="rival" data-r="${i}">
          <div><b>${esc(r.name)}</b><br><span class="muted">${esc(r.desc)}</span></div>
          <div class="center"><span class="stat">勝利 +${r.reward}SM</span></div></div>`).join("")}
      </div>
      <div class="btn-row" style="justify-content:center">
        <button class="btn sub" id="packBtn">🎁 カードパック</button>
        <button class="btn ghost" id="deckBtn">🃏 デッキ編集</button>
      </div>
      <p class="muted center">サロンマネーは「サロンワーク・デイズ」「カラーレシピ・パズル」でも貯まります。</p>`;
    $("#app").querySelectorAll("[data-r]").forEach((el) => { el.onclick = () => startBattle(+el.dataset.r); });
    $("#packBtn").onclick = showPackShop;
    $("#deckBtn").onclick = showDeckEditor;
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

  // ===== デッキ編集 =====
  function showDeckEditor() {
    const col = getCollection();
    let deck = getDeck().slice();
    const ids = Object.keys(C).sort((a, b) => C[a].cost - C[b].cost || a.localeCompare(b));
    const draw = () => {
      const cnt = countOf(deck);
      const units = deck.filter((id) => C[id].type === "unit").length;
      $("#app").innerHTML = `
        <div class="panel">
          <h2>デッキ編集 <span class="${deck.length === DECK_SIZE ? "" : "warn"}">${deck.length}/${DECK_SIZE}枚</span></h2>
          <p class="muted" style="margin:0">スタイリスト${units}枚・技${deck.length - units}枚/同じカードは${MAX_COPIES}枚まで</p>
          <div class="btn-row">
            <button class="btn" id="saveBtn" ${deck.length === DECK_SIZE ? "" : "disabled"}>保存</button>
            <button class="btn sub" id="autoBtn">おまかせ編成</button>
            <button class="btn ghost" id="backBtn">もどる</button>
          </div>
        </div>
        <div class="panel"><div class="deck-list">${ids.map((id) => {
          const k = C[id]; const own = col[id] || 0; const inD = cnt[id] || 0;
          if (!own) return `<div class="deck-row unknown"><span class="dot"></span><span class="dr-cost">${k.cost}</span><span class="dr-name">?????</span><span class="t-rar">${k.rarity}</span></div>`;
          return `<div class="deck-row" style="--attr:${ATTR_COLOR[k.attr]}">
            <span class="dot"></span><span class="dr-cost">${k.cost}</span>
            <span class="dr-name" data-info="${id}"><b>${k.name}</b> <span class="t-rar">${k.rarity}</span><br>
              <small class="muted">${k.type === "unit" ? `技術力${k.power} ` : "【技】"}${k.text}</small></span>
            <span class="dr-num">${inD}/${Math.min(own, MAX_COPIES)}<br><small class="muted">所持${own}</small></span>
            <button class="btn ghost mini" data-minus="${id}" ${inD ? "" : "disabled"}>−</button>
            <button class="btn mini" data-plus="${id}" ${inD < Math.min(own, MAX_COPIES) && deck.length < DECK_SIZE ? "" : "disabled"}>+</button>
          </div>`;
        }).join("")}</div></div>`;
      $("#app").querySelectorAll("[data-plus]").forEach((el) => { el.onclick = () => { deck.push(el.dataset.plus); draw(); }; });
      $("#app").querySelectorAll("[data-minus]").forEach((el) => { el.onclick = () => { deck.splice(deck.indexOf(el.dataset.minus), 1); draw(); }; });
      $("#app").querySelectorAll("[data-info]").forEach((el) => { el.onclick = () => modal(C[el.dataset.info].name, tcgHTML(el.dataset.info, { cls: "big" })); });
      $("#saveBtn").onclick = () => { store.set("battle:deck", deck); toast("デッキを保存しました"); showMenu(); };
      $("#autoBtn").onclick = () => { deck = autoBuild(col); draw(); toast("強いカード中心に組みました"); };
      $("#backBtn").onclick = () => { if (deck.length !== DECK_SIZE || !isValidDeck(deck, col)) { toast("保存せずにもどりました"); } showMenu(); };
    };
    draw();
  }

  // ===== バトル本体 =====
  let G = null;
  let uidSeq = 0;

  function newPlayer(side, name, deck) {
    return { side, name, rep: START_REP, deck: shuffle(deck), hand: [], field: [], energy: 0, maxEnergy: 0 };
  }
  const opp = (P) => (P === G.me ? G.cpu : G.me);
  const canAttack = (u) => !u.tapped && (!u.fresh || C[u.id].rush);
  const blockPower = (u) => u.power + (C[u.id].guard ? 2 : 0);

  function log(t) { G.log.unshift(t); G.log = G.log.slice(0, 40); }

  function drawCard(P) {
    if (!P.deck.length) return false;
    P.hand.push(P.deck.pop());
    return true;
  }

  function startBattle(ri) {
    const deck = getDeck();
    const rival = RIVALS[ri];
    const rivalPool = {};
    Object.keys(C).forEach((id) => { if (rival.rarity.includes(C[id].rarity)) rivalPool[id] = MAX_COPIES; });
    G = { rival, ri, log: [], over: false, busy: false, turnNo: 0, me: null, cpu: null };
    G.me = newPlayer("me", "あなた", deck);
    G.cpu = newPlayer("cpu", rival.name, autoBuild(rivalPool));
    for (let i = 0; i < START_HAND; i++) { drawCard(G.me); drawCard(G.cpu); }
    G.first = Math.random() < 0.5 ? G.me : G.cpu;
    log(`対戦開始!${G.first === G.me ? "あなた" : esc(rival.name)}の先攻です。`);
    beginTurn(G.first);
  }

  function beginTurn(P) {
    if (G.over) return;
    G.active = P;
    G.turnNo++;
    P.maxEnergy = Math.min(MAX_ENERGY, P.maxEnergy + 1);
    P.energy = P.maxEnergy;
    P.field.forEach((u) => { u.tapped = false; u.fresh = false; });
    const skipDraw = G.turnNo === 1; // 先攻の最初のターンは引かない
    if (!skipDraw && !drawCard(P)) {
      log(`${P === G.me ? "あなた" : esc(P.name)}の山札がなくなった!`);
      return finish(opp(P));
    }
    log(`―― ${P === G.me ? "あなた" : esc(P.name)}のターン(やる気${P.maxEnergy})――`);
    if (P === G.cpu) { G.busy = true; render(); cpuTurn(); }
    else { G.busy = false; render(); }
  }

  // 効果の対象になれるカード
  function targetsFor(P, eff) {
    if (eff.destroy) return opp(P).field.filter((u) => u.power <= eff.destroy);
    if (eff.tap) return opp(P).field.filter((u) => !u.tapped);
    if (eff.buff) return P.field;
    return null;
  }

  function playCard(P, handIdx, targetUid) {
    const id = P.hand[handIdx];
    const k = C[id];
    P.energy -= k.cost;
    P.hand.splice(handIdx, 1);
    const who = P === G.me ? "あなた" : esc(P.name);
    if (k.type === "unit") {
      P.field.push({ uid: ++uidSeq, id, power: k.power, tapped: false, fresh: true });
      log(`${who}:「${k.name}」を場に出した`);
    } else {
      log(`${who}:技「${k.name}」を使った`);
    }
    const e = k.onPlay;
    if (e) {
      if (e.draw) for (let i = 0; i < e.draw; i++) drawCard(P);
      if (e.heal) { P.rep = Math.min(MAX_REP, P.rep + e.heal); log(`  評判+${e.heal}(${P.rep})`); }
      if (e.energy) { P.energy += e.energy; log(`  やる気+${e.energy}`); }
      const O = opp(P);
      if (targetUid != null) {
        if (e.destroy) { const t = O.field.find((u) => u.uid === targetUid); if (t) { O.field = O.field.filter((u) => u !== t); log(`  「${C[t.id].name}」を退場させた`); } }
        if (e.tap) { const t = O.field.find((u) => u.uid === targetUid); if (t) { t.tapped = true; log(`  「${C[t.id].name}」を休憩させた`); } }
        if (e.buff) { const t = P.field.find((u) => u.uid === targetUid); if (t) { t.power += e.buff; log(`  「${C[t.id].name}」の技術力+${e.buff}`); } }
      }
    }
  }

  // アタック。blockFn は「どのカードでブロックするか」を決める関数(nullならブロックしない)
  async function attack(P, uid) {
    const D = opp(P);
    const a = P.field.find((u) => u.uid === uid);
    const ak = C[a.id];
    a.tapped = true;
    const who = P === G.me ? "あなた" : esc(P.name);
    log(`${who}:「${ak.name}」(${a.power})でアタック!`);
    render();
    const blockers = ak.unblockable ? [] : D.field.filter((u) => !u.tapped);
    const b = blockers.length ? (D === G.cpu ? cpuChooseBlock(a, blockers, D) : await playerChooseBlock(a, blockers)) : null;
    if (b) {
      b.tapped = true;
      const ap = a.power, bp = blockPower(b);
      log(`  「${C[b.id].name}」(${bp})がブロック!`);
      if (ap > bp) { D.field = D.field.filter((u) => u !== b); log(`  → ${C[b.id].name}が退場`); }
      else if (bp > ap) { P.field = P.field.filter((u) => u !== a); log(`  → ${ak.name}が退場`); }
      else { D.field = D.field.filter((u) => u !== b); P.field = P.field.filter((u) => u !== a); log("  → 相打ち!両方退場"); }
    } else {
      const dmg = ak.double ? 2 : 1;
      D.rep -= dmg;
      log(`  → 指名を奪った!${D === G.me ? "あなた" : esc(D.name)}の評判-${dmg}(残り${Math.max(0, D.rep)})`);
    }
    render();
    checkWin();
  }

  function checkWin() {
    if (G.over) return true;
    if (G.cpu.rep <= 0) { finish(G.me); return true; }
    if (G.me.rep <= 0) { finish(G.cpu); return true; }
    return false;
  }

  function finish(winner) {
    G.over = true; G.busy = true;
    render();
    const win = winner === G.me;
    const earned = win ? G.rival.reward : LOSE_REWARD;
    const bal = money.add(earned);
    const wins = store.get("battle:wins", {});
    if (win) { wins[G.ri] = (wins[G.ri] || 0) + 1; store.set("battle:wins", wins); }
    modal(win ? "🎉 勝利!" : "敗北…", `<p>${win ? `「${esc(G.rival.name)}」に勝ちました!` : "次はデッキを見直して再挑戦!"}</p>
      <p>💎 サロンマネー <b>+${money.fmt(earned)}</b>(所持 ${money.fmt(bal)})</p>`,
      [{ label: "もう一度", onClick: () => startBattle(G.ri) }, { label: "メニューへ", cls: "ghost", onClick: showMenu }]);
  }

  // いま出せるカードか(やる気・場の空き・効果の対象)
  function playable(P, id) {
    const k = C[id];
    if (k.cost > P.energy) return false;
    if (k.type === "unit" && P.field.length >= MAX_FIELD) return false;
    if (k.type === "skill" && k.onPlay) { const t = targetsFor(P, k.onPlay); if (t && t.length === 0) return false; }
    return true;
  }

  // ===== プレイヤーの操作 =====
  function onHandClick(i) {
    if (G.busy || G.active !== G.me) return;
    const P = G.me;
    const k = C[P.hand[i]];
    if (k.cost > P.energy) { toast(`やる気が足りません(必要${k.cost})`); return; }
    if (k.type === "unit" && P.field.length >= MAX_FIELD) { toast(`場には${MAX_FIELD}体までです`); return; }
    const targets = k.onPlay ? targetsFor(P, k.onPlay) : null;
    if (targets && targets.length === 0 && k.type === "skill") { toast("効果の対象がいません"); return; }
    if (targets && targets.length) {
      const mine = !!k.onPlay.buff;
      const m = modal(`「${k.name}」の対象をえらぶ`, `<div class="cards">${targets.map((u) => tcgHTML(u.id, { inst: u, data: `data-t="${u.uid}"`, can: true })).join("")}</div>
        <p class="muted">${mine ? "自分の" : "相手の"}スタイリストをタップ</p>`, [{ label: "やめる", cls: "ghost" }]);
      m.querySelectorAll("[data-t]").forEach((el) => { el.onclick = () => { SC.closeModal(); playCard(P, i, +el.dataset.t); render(); checkWin(); }; });
      return;
    }
    playCard(P, i, null);
    render();
    checkWin();
  }

  async function onFieldClick(uid) {
    if (G.busy || G.active !== G.me) return;
    const u = G.me.field.find((x) => x.uid === uid);
    if (!u) return;
    if (!canAttack(u)) { toast(u.tapped ? "休憩中です" : "出したばかりなので次のターンからアタックできます"); return; }
    G.busy = true;
    await attack(G.me, uid);
    if (!G.over) { G.busy = false; render(); }
  }

  function playerChooseBlock(a, blockers) {
    return new Promise((resolve) => {
      const ak = C[a.id];
      const dmg = ak.double ? 2 : 1;
      const html = `<p>「${ak.name}」(技術力${a.power})がアタックしてきた!</p>
        ${tcgHTML(a.id, { inst: a, cls: "big" })}
        <p>ブロックするスタイリストをえらぶか、そのまま受けます(評判-${dmg})。</p>
        <div class="cards">${blockers.map((b) => {
          const bp = blockPower(b);
          const res = bp > a.power ? "勝てる" : bp < a.power ? "負ける" : "相打ち";
          return tcgHTML(b.id, { inst: b, data: `data-b="${b.uid}"`, can: true, badge: res });
        }).join("")}</div>`;
      const m = modal("ブロックしますか?", html, [{ label: `受ける(評判-${dmg})`, cls: "ghost", onClick: () => resolve(null) }]);
      m.querySelectorAll("[data-b]").forEach((el) => {
        el.onclick = () => { SC.closeModal(); resolve(blockers.find((b) => b.uid === +el.dataset.b)); };
      });
    });
  }

  // ===== CPUの考え方 =====
  function cpuChooseBlock(a, blockers, D) {
    const dmg = C[a.id].double ? 2 : 1;
    const wins = blockers.filter((b) => blockPower(b) > a.power).sort((x, y) => x.power - y.power);
    if (wins.length) return wins[0];
    const ties = blockers.filter((b) => blockPower(b) === a.power && C[b.id].cost <= C[a.id].cost);
    if (ties.length) return ties[0];
    if (D.rep <= dmg || (D.rep <= 2 && blockers.length)) return blockers.slice().sort((x, y) => x.power - y.power)[0];
    return null;
  }

  function cpuPickPlay(P) {
    let best = null;
    P.hand.forEach((id, i) => {
      const k = C[id];
      if (k.cost > P.energy) return;
      if (k.type === "unit" && P.field.length >= MAX_FIELD) return;
      const e = k.onPlay || {};
      const targets = k.onPlay ? targetsFor(P, e) : null;
      let score = k.cost + value(id) * 0.3;
      let target = null;
      if (targets) {
        if (targets.length === 0) { if (k.type === "skill") return; }
        else if (e.buff) target = targets.slice().sort((a, b) => b.power - a.power)[0];
        else target = targets.slice().sort((a, b) => b.power - a.power)[0];
        if (target && (e.destroy || e.tap)) score += target.power;
      }
      if (k.type === "skill") {
        if (e.heal && !e.destroy && P.rep > 4) score -= 5;
        if (e.draw && !e.buff && P.hand.length > 3) score -= 3;
        if (e.energy) {
          const after = P.energy + e.energy;
          if (!P.hand.some((h, j) => j !== i && C[h].cost > P.energy && C[h].cost <= after)) return;
          score += 4;
        }
      }
      if (!best || score > best.score) best = { i, score, target: target ? target.uid : null };
    });
    return best;
  }

  async function cpuTurn() {
    const P = G.cpu;
    await sleep(600);
    // カードを出す
    for (let n = 0; n < 10 && !G.over; n++) {
      const play = cpuPickPlay(P);
      if (!play) break;
      playCard(P, play.i, play.target);
      render();
      if (checkWin()) return;
      await sleep(800);
    }
    // アタック
    const attackers = P.field.filter(canAttack).sort((a, b) => b.power - a.power);
    for (const a of attackers) {
      if (G.over) return;
      if (!P.field.includes(a) || !canAttack(a)) continue;
      const blockers = G.me.field.filter((u) => !u.tapped);
      const strongest = blockers.length ? Math.max(...blockers.map(blockPower)) : -1;
      const go = C[a.id].unblockable || !blockers.length || a.power > strongest || G.me.rep <= 2 || (a.power === strongest && Math.random() < 0.4);
      if (!go) continue;
      await attack(P, a.uid);
      if (G.over) return;
      await sleep(700);
    }
    if (!G.over) beginTurn(G.me);
  }

  // ===== 画面表示 =====
  function hearts(n) { return "💗".repeat(Math.max(0, n)) || "0"; }

  function render() {
    if (!G) return;
    const me = G.me, cpu = G.cpu;
    const myTurn = G.active === me && !G.busy;
    $("#app").innerHTML = `
      <div class="bt-side cpu-side">
        <div class="stats">
          <span class="stat"><b>${esc(cpu.name)}</b></span>
          <span class="stat">評判 ${hearts(cpu.rep)}</span>
          <span class="stat">やる気 ${cpu.energy}/${cpu.maxEnergy}</span>
          <span class="stat cpu-hand">手札 ${'<img src="img/back.jpg" alt="">'.repeat(cpu.hand.length)}${cpu.hand.length}</span>
          <span class="stat">山札 ${cpu.deck.length}</span>
        </div>
        <div class="field">${cpu.field.map((u) => tcgHTML(u.id, { inst: u })).join("") || '<p class="muted">(場にスタイリストはいません)</p>'}</div>
      </div>
      <div class="log bt-log">${G.log.map((l) => `<p>${l}</p>`).join("")}</div>
      <div class="bt-side me-side">
        <div class="field" id="myField">${me.field.map((u) => tcgHTML(u.id, { inst: u, data: `data-u="${u.uid}"`, can: myTurn && canAttack(u), badge: myTurn && canAttack(u) ? "アタック可" : "" })).join("") || '<p class="muted">(場にスタイリストはいません)</p>'}</div>
        <div class="stats">
          <span class="stat"><b>あなた</b></span>
          <span class="stat">評判 ${hearts(me.rep)}</span>
          <span class="stat">やる気 <b>${me.energy}</b>/${me.maxEnergy}</span>
          <span class="stat">山札 ${me.deck.length}</span>
        </div>
        <div class="hand" id="myHand">${me.hand.map((id, i) => tcgHTML(id, { data: `data-h="${i}"`, can: myTurn && playable(me, id) })).join("")}</div>
        <div class="btn-row">
          <button class="btn" id="endBtn" ${myTurn ? "" : "disabled"}>${G.active === cpu && !G.over ? "相手のターン…" : "ターン終了"}</button>
          <button class="btn ghost" id="quitBtn">降参</button>
        </div>
        <p class="muted" style="margin:6px 0 0">手札をタップ=出す/自分の場のカードをタップ=アタック</p>
      </div>`;
    $("#myHand").querySelectorAll("[data-h]").forEach((el) => { el.onclick = () => onHandClick(+el.dataset.h); });
    $("#myField").querySelectorAll("[data-u]").forEach((el) => { el.onclick = () => onFieldClick(+el.dataset.u); });
    $("#endBtn").onclick = () => { if (!myTurn) return; G.busy = true; beginTurn(G.cpu); };
    $("#quitBtn").onclick = () => modal("降参しますか?", "<p>負けになります(参加賞のサロンマネーはもらえます)。</p>", [
      { label: "降参する", onClick: () => { G.busy = true; finish(G.cpu); } }, { label: "続ける", cls: "ghost" }]);
  }

  function showRules() {
    modal("遊び方", `
      <p><b>勝ち方</b>:相手の<b>評判💗(${START_REP})</b>を0にする。相手の山札がなくなっても勝ち。</p>
      <ol>
        <li>毎ターン<b>やる気</b>が1ずつ増えます(最大${MAX_ENERGY})。カード左上の数字分のやる気を使って出します。</li>
        <li><b>スタイリスト</b>は場に残って戦います。出したターンは準備中(<b>速攻</b>なら すぐアタックできる)。</li>
        <li><b>技</b>は1回使いきりのカードです。</li>
        <li>自分のスタイリストをタップすると<b>アタック</b>。相手は休憩していないスタイリストで<b>ブロック</b>できます。</li>
        <li>ブロックされたら<b>技術力</b>の大きい方が勝ち(同じなら相打ち)。ブロックされなければ相手の評判-1。</li>
        <li>アタック・ブロックしたスタイリストは<b>休憩中</b>になり、次の自分のターンまで動けません。</li>
      </ol>
      <p><b>能力</b>:速攻=出したターンにアタック/ガード=ブロック時+2/評判-2=ブロックされなければ2減らす/ブロックされない</p>
      <p><b>デッキ</b>:${DECK_SIZE}枚・同じカード${MAX_COPIES}枚まで。パックは💎${PACK_PRICE}SMで買えます。</p>`);
  }

  window.addEventListener("DOMContentLoaded", () => {
    $("#rulesLink").onclick = (e) => { e.preventDefault(); showRules(); };
    showMenu();
  });

  // テスト用(ブラウザの開発ツールから状態を見るため)
  window.__battle = { get G() { return G; }, autoBuild, getCollection, value };
})();
