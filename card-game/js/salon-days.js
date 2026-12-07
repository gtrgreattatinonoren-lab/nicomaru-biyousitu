// ゲームA「サロンワーク・デイズ」
// 1日4人のお客様を、手札の技術カードで施術して満足度と売上を稼ぐ。5日間の合計で勝負。
(() => {
  const { shuffle, pick, rand, $, esc, store, toast, modal, stars, yen, money } = SC;

  const DAYS = 5;
  const CUSTOMERS_PER_DAY = 4;
  const HAND_SIZE = 5;
  const SAVE_KEY = "days:save";
  const BEST_KEY = "days:best";

  // ===== カード一覧 =====
  // time=使う時間 / sat=満足度 / price=料金(千円) / cost=ショップ価格(千円)
  // bonus=髪質ごとの追加満足度 / effect=特殊効果
  const CARDS = {
    // --- 最初から持っているカード ---
    cut:      { name: "カット", tags: ["カット"], time: 2, sat: 2, price: 3, desc: "基本のカット。" },
    color:    { name: "カラー", tags: ["カラー"], time: 3, sat: 3, price: 5, desc: "基本のワンメイクカラー。" },
    perm:     { name: "ポイントパーマ", tags: ["パーマ"], time: 3, sat: 2, price: 5, desc: "毛先だけの軽いパーマ。" },
    shampoo:  { name: "シャンプー", tags: ["接客"], time: 1, sat: 1, price: 0, desc: "気持ちいいシャンプーで心をつかむ。" },
    blow:     { name: "ブロー", tags: ["スタイリング"], time: 1, sat: 1, price: 0, desc: "基本の仕上げ。" },
    counsel:  { name: "カウンセリング", tags: ["接客"], time: 1, sat: 1, price: 0, desc: "カードを2枚引く。", effect: { draw: 2 } },
    treat:    { name: "トリートメント", tags: ["ケア"], time: 2, sat: 2, price: 3, desc: "基本のケア。ダメージ毛+1", bonus: { "ダメージ毛": 1 } },
    // --- ショップで買えるカード ---
    designCut:{ name: "デザインカット", tags: ["カット"], time: 2, sat: 4, price: 5, cost: 8, desc: "似合わせ重視のカット。硬毛+2", bonus: { "硬毛": 2 } },
    volCut:   { name: "ボリュームアップカット", tags: ["カット"], time: 2, sat: 3, price: 4, cost: 7, desc: "ふんわり見せるカット。細毛+3", bonus: { "細毛": 3 } },
    quickCut: { name: "時短カット", tags: ["カット"], time: 1, sat: 2, price: 3, cost: 6, desc: "早くて正確。" },
    clearColor:{ name: "透明感カラー", tags: ["カラー"], time: 3, sat: 4, price: 7, cost: 9, desc: "赤みを抑えた人気カラー。" },
    highlight:{ name: "ハイライト", tags: ["カラー"], time: 4, sat: 6, price: 10, cost: 12, desc: "立体感が出る上級カラー。" },
    grayColor:{ name: "白髪ぼかしカラー", tags: ["カラー"], time: 3, sat: 4, price: 6, cost: 8, desc: "白髪を自然になじませる。硬毛+1", bonus: { "硬毛": 1 } },
    straight: { name: "縮毛矯正", tags: ["パーマ"], time: 5, sat: 6, price: 14, cost: 14, desc: "くせを伸ばす。くせ毛+4", bonus: { "くせ毛": 4 } },
    digiPerm: { name: "デジタルパーマ", tags: ["パーマ"], time: 4, sat: 5, price: 11, cost: 12, desc: "再現性の高いパーマ。細毛+1", bonus: { "細毛": 1 } },
    kaizen:   { name: "髪質改善トリートメント", tags: ["ケア"], time: 3, sat: 5, price: 9, cost: 13, desc: "ダメージ毛+3 / くせ毛+2", bonus: { "ダメージ毛": 3, "くせ毛": 2 } },
    deepTreat:{ name: "集中トリートメント", tags: ["ケア"], time: 2, sat: 3, price: 4, cost: 7, desc: "ダメージ毛+3", bonus: { "ダメージ毛": 3 } },
    spa:      { name: "ヘッドスパ", tags: ["ケア", "接客"], time: 2, sat: 3, price: 4, cost: 8, desc: "ケアと接客の両方をこなす。" },
    arrange:  { name: "ヘアアレンジ", tags: ["スタイリング"], time: 2, sat: 4, price: 4, cost: 8, desc: "イベント向けのアレンジ。" },
    finish:   { name: "丁寧な仕上げ", tags: ["スタイリング"], time: 1, sat: 2, price: 0, cost: 5, desc: "細部までこだわる。" },
    listen:   { name: "傾聴カウンセリング", tags: ["接客"], time: 1, sat: 2, price: 0, cost: 8, desc: "カードを2枚引く。", effect: { draw: 2 } },
    homecare: { name: "ホームケア提案", tags: ["接客"], time: 1, sat: 1, price: 3, cost: 6, desc: "店販で売上アップ。" },
    assist:   { name: "アシスタントに依頼", tags: ["接客"], time: 0, sat: 0, price: 0, cost: 10, desc: "残り時間+2。", effect: { time: 2 } },
    talk:     { name: "雑談上手", tags: ["接客"], time: 0, sat: 1, price: 0, cost: 7, desc: "カードを1枚引く。", effect: { draw: 1 } },
    soda:     { name: "炭酸シャンプー", tags: ["接客", "ケア"], time: 1, sat: 2, price: 2, cost: 7, desc: "頭皮すっきり。" },
  };
  const STARTER = ["cut", "cut", "cut", "color", "color", "perm", "shampoo", "shampoo", "blow", "blow", "counsel", "treat"];
  const SHOP_POOL = Object.keys(CARDS).filter((k) => CARDS[k].cost);

  const HAIR_TYPES = ["普通毛", "くせ毛", "ダメージ毛", "細毛", "硬毛"];
  const SURNAMES = ["サトウ", "スズキ", "タカハシ", "タナカ", "ワタナベ", "イトウ", "ヤマモト", "ナカムラ", "コバヤシ", "カトウ", "ヨシダ", "ヤマダ"];
  const REQUESTS = [
    { who: "会社員", tags: ["カット"], note: "清潔感のある短めスタイルにしたい" },
    { who: "大学生", tags: ["カラー"], note: "明るく透明感のある色にしたい" },
    { who: "主婦", tags: ["カット", "カラー"], note: "白髪をぼかしつつ若々しく" },
    { who: "高校生", tags: ["カット", "スタイリング"], note: "卒業式用にアレンジしたい" },
    { who: "花嫁", tags: ["スタイリング", "ケア"], note: "結婚式前にツヤ髪にしたい" },
    { who: "常連さん", tags: ["カット", "ケア"], note: "いつもの感じで、ツヤも欲しい" },
    { who: "子育て中のママ", tags: ["カット", "接客"], note: "手早く、でもゆっくり相談もしたい" },
    { who: "モデル", tags: ["パーマ", "スタイリング"], note: "撮影用にふんわりパーマを" },
    { who: "シニアのお客様", tags: ["パーマ", "接客"], note: "話しながらボリュームを出したい" },
    { who: "美容好き", tags: ["カラー", "ケア"], note: "ダメージを抑えてカラーしたい" },
    { who: "くせ毛に悩む方", tags: ["パーマ", "ケア"], note: "広がりをなんとかしたい" },
  ];
  const HAPPENINGS = [
    { text: "予約が押している…残り時間-1", apply: (c) => { c.time -= 1; } },
    { text: "ご指名のお客様!期待値+2・予算+¥5,000", apply: (c) => { c.expect += 2; c.budget += 5; } },
    { text: "新しい薬剤が入荷!カラーカードの満足度+2", apply: (c) => { c.colorBoost = 2; } },
    { text: "アシスタントが手伝ってくれた!残り時間+2", apply: (c) => { c.time += 2; } },
    { text: "SNS用に撮影OK!★4以上で宣伝効果+¥3,000", apply: (c) => { c.sns = true; } },
    { text: "雨の日…お客様の予算-¥3,000", apply: (c) => { c.budget = Math.max(3, c.budget - 3); } },
  ];

  let S = null; // ゲームの状態

  // ===== ゲームの流れ =====
  function newGame() {
    S = {
      day: 1, custNo: 0, sales: 0, wallet: 0, starSum: 0, starCount: 0,
      owned: STARTER.slice(), drawPile: [], discard: [], hand: [], played: [],
      customer: null, timeLeft: 0, log: [],
    };
    S.drawPile = shuffle(S.owned);
    nextCustomer();
  }

  function drawCards(n) {
    for (let i = 0; i < n; i++) {
      if (S.drawPile.length === 0) {
        if (S.discard.length === 0) return;
        S.drawPile = shuffle(S.discard);
        S.discard = [];
      }
      S.hand.push(S.drawPile.pop());
    }
  }

  function makeCustomer() {
    const r = pick(REQUESTS);
    const c = {
      name: `${r.who}の${pick(SURNAMES)}さん`, note: r.note, tags: r.tags.slice(),
      hair: pick(HAIR_TYPES),
      budget: rand(6, 11) + S.day * 2,
      time: rand(5, 7) + (S.day >= 3 ? 1 : 0),
      expect: Math.round(4 + S.day * 1.5 + r.tags.length),
      colorBoost: 0, sns: false, happening: null,
    };
    if (Math.random() < 0.35) {
      const h = pick(HAPPENINGS);
      h.apply(c);
      c.happening = h.text;
    }
    return c;
  }

  function nextCustomer() {
    // 手札と場のカードを捨て札へ
    S.discard.push(...S.hand, ...S.played);
    S.hand = []; S.played = [];
    S.custNo += 1;
    S.customer = makeCustomer();
    S.timeLeft = S.customer.time;
    drawCards(HAND_SIZE);
    addLog(`🧑 ${S.customer.name}が来店(${S.customer.hair})`);
    save();
    render();
  }

  function playCard(idx) {
    const id = S.hand[idx];
    const card = CARDS[id];
    if (card.time > S.timeLeft) { toast("時間が足りません"); return; }
    S.timeLeft -= card.time;
    S.hand.splice(idx, 1);
    S.played.push(id);
    if (card.effect?.draw) drawCards(card.effect.draw);
    if (card.effect?.time) S.timeLeft += card.effect.time;
    render();
  }

  // 施術の採点
  function score() {
    const c = S.customer;
    const lines = [];
    let sat = 0, price = 0;
    const playedTags = new Set();
    S.played.forEach((id) => {
      const k = CARDS[id];
      let s = k.sat;
      if (k.tags.includes("カラー") && c.colorBoost) s += c.colorBoost;
      const hb = k.bonus?.[c.hair] || 0;
      s += hb;
      sat += s; price += k.price;
      k.tags.forEach((t) => playedTags.add(t));
      lines.push(`${k.name}:満足度+${s}${hb ? `(${c.hair}ボーナス+${hb})` : ""}`);
    });
    const missing = c.tags.filter((t) => !playedTags.has(t));
    if (missing.length === 0) { sat += 2; lines.push("ご要望をすべて満たした:+2"); }
    else { sat -= missing.length * 3; lines.push(`ご要望(${missing.join("・")})が未対応:-${missing.length * 3}`); }
    if (c.hair === "ダメージ毛" && (playedTags.has("カラー") || playedTags.has("パーマ")) && !playedTags.has("ケア")) {
      sat -= 2; lines.push("ダメージ毛なのにケアなしで薬剤施術:-2");
    }
    let pay = price;
    if (price > c.budget) { sat -= 2; pay = c.budget; lines.push(`予算オーバー(${yen(price * 1000)}):-2/お支払いは予算まで`); }
    const ratio = sat / c.expect;
    const st = ratio >= 1.5 ? 5 : ratio >= 1.2 ? 4 : ratio >= 1 ? 3 : ratio >= 0.7 ? 2 : 1;
    let extra = 0;
    if (c.sns && st >= 4) { extra = 3; lines.push("SNSの宣伝効果:+¥3,000"); }
    return { sat, st, pay: (pay + extra) * 1000, lines };
  }

  function finishService() {
    if (S.played.length === 0) {
      modal("まだ施術していません", "カードを1枚も使っていません。このままお帰りいただきますか?(★1・売上¥0)", [
        { label: "お帰りいただく", cls: "ghost", onClick: () => applyResult({ sat: 0, st: 1, pay: 0, lines: ["施術なし"] }) },
        { label: "戻る" },
      ]);
      return;
    }
    applyResult(score());
  }

  function applyResult(r) {
    S.sales += r.pay; S.wallet += r.pay;
    S.starSum += r.st; S.starCount += 1;
    addLog(`→ ${stars(r.st)} 満足度${r.sat}/期待値${S.customer.expect} 売上${yen(r.pay)}`);
    const html = `<p><b>${esc(S.customer.name)}</b></p><p class="stars" style="font-size:1.6rem">${stars(r.st)}</p>
      <p>満足度 <b>${r.sat}</b> / 期待値 ${S.customer.expect}・売上 <b>${yen(r.pay)}</b></p>
      <div class="log">${r.lines.map((l) => `<p>${esc(l)}</p>`).join("")}</div>`;
    modal("施術完了!", html, [{ label: "次へ", onClick: afterCustomer }]);
  }

  function afterCustomer() {
    if (S.custNo >= CUSTOMERS_PER_DAY) endDay();
    else nextCustomer();
  }

  function endDay() {
    if (S.day >= DAYS) return gameOver();
    openShop();
  }

  function openShop() {
    const offers = shuffle(SHOP_POOL).slice(0, 3);
    const bought = new Set();
    const draw = () => {
      const html = `<p>${S.day}日目の営業おつかれさまでした!<br>所持金 <b>${yen(S.wallet)}</b> で新しい技術を覚えられます。</p>
        <div class="cards">${offers.map((id, i) => cardHTML(id, { cost: true, disabled: bought.has(i) || CARDS[id].cost * 1000 > S.wallet, data: `data-buy="${i}"` })).join("")}</div>
        <p class="muted">カードを減らすと、強いカードを引きやすくなります。</p>
        <button class="btn ghost" id="trimBtn" ${S.wallet < 2000 ? "disabled" : ""}>カードを1枚手放す(¥2,000)</button>`;
      const m = modal(`ショップ(${S.day}日目終了)`, html, [{ label: `${S.day + 1}日目へ`, onClick: () => { S.day += 1; S.custNo = 0; S.drawPile = shuffle([...S.drawPile, ...S.discard, ...S.hand, ...S.played]); S.discard = []; S.hand = []; S.played = []; nextCustomer(); } }]);
      m.querySelectorAll("[data-buy]").forEach((el) => {
        el.onclick = () => {
          const i = +el.dataset.buy; const id = offers[i];
          if (bought.has(i) || CARDS[id].cost * 1000 > S.wallet) return;
          S.wallet -= CARDS[id].cost * 1000; S.owned.push(id); S.discard.push(id); bought.add(i);
          toast(`「${CARDS[id].name}」を覚えた!`); save(); render(); draw();
        };
      });
      m.querySelector("#trimBtn").onclick = () => openTrim(draw);
    };
    draw();
  }

  function openTrim(back) {
    const all = [...S.drawPile, ...S.discard, ...S.hand, ...S.played];
    const uniq = [...new Set(all)];
    const html = `<p>手放すカードを選んでください(¥2,000)</p><div class="cards">${uniq.map((id) => cardHTML(id, { data: `data-trim="${id}"` })).join("")}</div>`;
    const m = modal("カードを手放す", html, [{ label: "やめる", cls: "ghost", onClick: back }]);
    m.querySelectorAll("[data-trim]").forEach((el) => {
      el.onclick = () => {
        if (all.length <= 6) { toast("これ以上は減らせません"); return; }
        const id = el.dataset.trim;
        for (const pile of [S.discard, S.drawPile, S.hand, S.played]) {
          const i = pile.indexOf(id);
          if (i >= 0) { pile.splice(i, 1); break; }
        }
        S.owned.splice(S.owned.indexOf(id), 1);
        S.wallet -= 2000;
        toast(`「${CARDS[id].name}」を手放した`);
        save(); render(); back();
      };
    });
  }

  function gameOver() {
    const avg = S.starSum / S.starCount;
    const total = S.sales + S.starSum * 1000;
    const best = store.get(BEST_KEY, 0);
    const isBest = total > best;
    if (isBest) store.set(BEST_KEY, total);
    store.set(SAVE_KEY, null);
    const earned = Math.round(total / 100); // 総合ポイントの1%をサロンマネーに
    const bal = money.add(earned);
    const rank = avg >= 4.5 ? "カリスマ美容師" : avg >= 3.8 ? "人気スタイリスト" : avg >= 3 ? "スタイリスト" : avg >= 2.2 ? "ジュニアスタイリスト" : "アシスタント";
    modal("5日間の営業終了!", `<p>売上合計 <b>${yen(S.sales)}</b><br>平均評価 <span class="stars">${stars(Math.round(avg))}</span>(${avg.toFixed(2)})<br>
      総合ポイント <b>${total.toLocaleString()}</b>${isBest ? " 🎉自己ベスト!" : `(ベスト ${best.toLocaleString()})`}</p>
      <p>あなたの称号:<b>${rank}</b></p><p class="muted">総合ポイント=売上合計+星の合計×1,000</p>
      <p>💎 サロンマネー <b>+${money.fmt(earned)}</b>(所持 ${money.fmt(bal)})<br><small class="muted">「SALON SPIRITS」でカードパックが買えます</small></p>`,
      [{ label: "もう一度", onClick: () => { newGame(); } }, { label: "タイトルへ", cls: "ghost", onClick: showTitle }]);
  }

  // ===== 保存 =====
  function save() { store.set(SAVE_KEY, S); }
  function addLog(t) { S.log.unshift(t); S.log = S.log.slice(0, 30); }

  // ===== 画面表示 =====
  function cardHTML(id, opt = {}) {
    const k = CARDS[id];
    const cls = ["card", opt.disabled ? "disabled" : ""].join(" ");
    return `<div class="${cls}" ${opt.data || ""}>
      <div class="c-cost">${k.time}</div>
      <div class="c-name">${k.name}</div>
      <div class="tags">${k.tags.map((t) => `<span class="tag ${t}">${t}</span>`).join("")}</div>
      <div class="c-desc">${k.desc}</div>
      <div class="c-foot"><span>満足 +${k.sat}</span><span>${k.price ? yen(k.price * 1000) : "—"}</span></div>
      ${opt.cost ? `<div class="c-foot"><b>価格 ${yen(k.cost * 1000)}</b></div>` : ""}
    </div>`;
  }

  function render() {
    const c = S.customer;
    const avg = S.starCount ? (S.starSum / S.starCount).toFixed(1) : "—";
    $("#app").innerHTML = `
      <div class="stats">
        <span class="stat">📅 <b>${S.day}</b>/${DAYS}日目</span>
        <span class="stat">🧑 ${S.custNo}/${CUSTOMERS_PER_DAY}人目</span>
        <span class="stat">💰 売上 <b>${yen(S.sales)}</b></span>
        <span class="stat">👛 所持金 ${yen(S.wallet)}</span>
        <span class="stat">⭐ 平均 ${avg}</span>
        <span class="stat">🃏 山札${S.drawPile.length}/捨て札${S.discard.length}</span>
      </div>
      <div class="panel customer">
        <h2>${esc(c.name)}</h2>
        <p style="margin:0 0 6px">「${esc(c.note)}」</p>
        <div class="stats">
          <span class="stat">ご要望 ${c.tags.map((t) => `<span class="tag ${t}">${t}</span>`).join(" ")}</span>
          <span class="stat">髪質 <b>${c.hair}</b></span>
          <span class="stat">予算 <b>${yen(c.budget * 1000)}</b></span>
          <span class="stat">期待値 <b>${c.expect}</b></span>
        </div>
        ${c.happening ? `<p style="margin:8px 0 0">⚡ <b>${esc(c.happening)}</b></p>` : ""}
      </div>
      <div class="panel">
        <h2>⏱ 残り時間 ${"●".repeat(Math.max(0, S.timeLeft))}${S.timeLeft > 0 ? "" : "(なし)"} <small class="muted">${S.timeLeft}</small></h2>
        <p class="muted" style="margin:0 0 6px">施術したカード(料金合計 ${yen(S.played.reduce((a, id) => a + CARDS[id].price, 0) * 1000)})</p>
        <div class="cards">${S.played.length ? S.played.map((id) => cardHTML(id)).join("") : '<p class="muted">まだありません</p>'}</div>
      </div>
      <div class="panel">
        <h2>手札 <small class="muted">タップで施術(右上の数字=使う時間)</small></h2>
        <div class="cards" id="hand">${S.hand.map((id, i) => cardHTML(id, { disabled: CARDS[id].time > S.timeLeft, data: `data-i="${i}"` })).join("")}</div>
        <div class="btn-row"><button class="btn" id="finishBtn">施術完了</button></div>
      </div>
      <div class="log">${S.log.map((l) => `<p>${esc(l)}</p>`).join("")}</div>`;
    $("#hand").querySelectorAll("[data-i]").forEach((el) => { el.onclick = () => playCard(+el.dataset.i); });
    $("#finishBtn").onclick = finishService;
  }

  function showTitle() {
    const saved = store.get(SAVE_KEY, null);
    const best = store.get(BEST_KEY, 0);
    $("#app").innerHTML = `
      <img class="hero-img" src="img/days.jpg" alt="" onerror="this.style.display='none'">
      <div class="panel center">
        <h2 style="font-size:1.4rem">サロンワーク・デイズ</h2>
        <p>技術カードを組み合わせて、来店するお客様を笑顔に。<br>5日間の営業で売上と評価を伸ばそう!</p>
        <p class="muted">自己ベスト:${best.toLocaleString()} pt/💎 ${money.fmt(money.get())}<br>営業を終えると総合ポイントの1%がサロンマネーになります</p>
        <div class="btn-row" style="justify-content:center">
          <button class="btn" id="startBtn">はじめから</button>
          ${saved ? '<button class="btn sub" id="contBtn">つづきから</button>' : ""}
          <button class="btn ghost" id="ruleBtn">遊び方</button>
        </div>
      </div>`;
    $("#startBtn").onclick = newGame;
    if (saved) $("#contBtn").onclick = () => { S = saved; render(); };
    $("#ruleBtn").onclick = showRules;
  }

  function showRules() {
    modal("遊び方", `
      <p>1日に<b>4人</b>のお客様が来店します。<b>5日間</b>営業したら終了です。</p>
      <ol>
        <li>お客様ごとに手札が<b>5枚</b>配られます。</li>
        <li>カード右上の数字は<b>使う時間</b>。残り時間の範囲でカードをタップして施術します。</li>
        <li>「施術完了」で採点。<b>満足度が期待値以上</b>なら★3以上です。</li>
      </ol>
      <p><b>採点のポイント</b></p>
      <ul>
        <li>ご要望のタグ(カット・カラーなど)を<b>全部満たす</b>と+2、足りないと1つにつき-3</li>
        <li>髪質に合ったカードはボーナス(例:くせ毛×縮毛矯正)</li>
        <li>ダメージ毛にカラー・パーマをするなら<b>ケア</b>も入れないと-2</li>
        <li>料金合計が<b>予算オーバー</b>だと-2</li>
      </ul>
      <p>1日の終わりにショップで新しい技術カードを覚えられます。ゲームは自動で保存されます。</p>`);
  }

  window.addEventListener("DOMContentLoaded", () => {
    $("#rulesLink").onclick = (e) => { e.preventDefault(); showRules(); };
    showTitle();
  });
})();
