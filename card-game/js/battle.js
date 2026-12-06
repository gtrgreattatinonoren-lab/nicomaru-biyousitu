// ゲームC「指名争奪バトル」
// 2〜4人(CPU可)で、1台の端末を回して遊ぶ対戦ゲーム。
// 毎ラウンド来店するお客様に向けて、全員が1枚ずつカードを伏せて出し、一番高い得点の人が指名をもらう。
(() => {
  const { shuffle, pick, rand, $, esc, store, modal, toast } = SC;

  const TAGS = ["カット", "カラー", "パーマ", "ケア", "接客"];
  const HAND = 5;
  const ROUNDS = 8;
  const SETUP_KEY = "battle:setup";

  function buildDeck() {
    const d = [];
    TAGS.forEach((t) => { for (let v = 1; v <= 8; v++) d.push({ name: `${t} Lv${v}`, tag: t, value: v }); });
    for (let i = 0; i < 3; i++) d.push({ name: "SNSでバズった", tag: "万能", value: 2, sns: true, desc: "勝ったら指名ポイント2倍" });
    for (let i = 0; i < 3; i++) d.push({ name: "アシストの力", tag: "万能", value: 4, desc: "どのご要望にも合う" });
    for (let i = 0; i < 2; i++) d.push({ name: "ドタキャン", tag: "—", value: 0, cancel: true, desc: "このラウンドを無効にする" });
    return shuffle(d);
  }

  const WHO = ["会社員", "学生", "主婦", "モデル", "花嫁", "常連さん", "インフルエンサー", "経営者"];
  function makeCustomer() {
    const tags = shuffle(TAGS).slice(0, Math.random() < 0.4 ? 2 : 1);
    return { name: `${pick(WHO)}のお客様`, tags, pts: rand(1, 3), picky: Math.random() < 0.25 };
  }

  let G = null;

  function cardScore(card, cust) {
    if (card.cancel) return 0;
    const match = card.tag === "万能" || cust.tags.includes(card.tag);
    if (cust.picky && !match) return 0;
    return card.value + (match ? 3 : 0);
  }

  // ===== 準備画面 =====
  function showSetup() {
    const saved = store.get(SETUP_KEY, { players: [{ name: "あなた", cpu: false }, { name: "CPU 1", cpu: true }] });
    let players = saved.players;
    const draw = () => {
      $("#app").innerHTML = `
        <img class="hero-img" src="img/battle.jpg" alt="" onerror="this.style.display='none'">
        <div class="panel center">
          <h2 style="font-size:1.4rem">指名争奪バトル</h2>
          <p>お客様のご要望に合う技術カードを出して、<br>いちばん多く指名をもらったスタイリストの勝ち!</p>
        </div>
        <div class="panel">
          <h2>参加者(2〜4人)</h2>
          ${players.map((p, i) => `<div style="display:flex;gap:6px;align-items:center;margin:6px 0">
            <input data-name="${i}" value="${esc(p.name)}" maxlength="10" style="flex:1;padding:8px;border:1px solid var(--line);border-radius:8px;font-size:1rem">
            <button class="btn ${p.cpu ? "sub" : ""}" data-type="${i}" style="padding:8px 14px">${p.cpu ? "CPU" : "人"}</button>
            ${players.length > 2 ? `<button class="btn ghost" data-del="${i}" style="padding:8px 12px">✕</button>` : ""}
          </div>`).join("")}
          <div class="btn-row">
            ${players.length < 4 ? '<button class="btn ghost" id="addBtn">+ 参加者を追加</button>' : ""}
            <button class="btn" id="goBtn">スタート</button>
          </div>
          <p class="muted">「人」が2人以上いるときは、1台の端末を順番に回して遊びます。</p>
        </div>`;
      const sync = () => { $("#app").querySelectorAll("[data-name]").forEach((el) => { players[+el.dataset.name].name = el.value.trim() || `プレイヤー${+el.dataset.name + 1}`; }); };
      $("#app").querySelectorAll("[data-type]").forEach((el) => { el.onclick = () => { sync(); const p = players[+el.dataset.type]; p.cpu = !p.cpu; draw(); }; });
      $("#app").querySelectorAll("[data-del]").forEach((el) => { el.onclick = () => { sync(); players.splice(+el.dataset.del, 1); draw(); }; });
      if ($("#addBtn")) $("#addBtn").onclick = () => { sync(); players.push({ name: `CPU ${players.length}`, cpu: true }); draw(); };
      $("#goBtn").onclick = () => {
        sync();
        if (!players.some((p) => !p.cpu)) { toast("「人」を1人以上入れてください"); return; }
        store.set(SETUP_KEY, { players });
        startGame(players);
      };
    };
    draw();
  }

  // ===== ゲーム進行 =====
  function startGame(players) {
    G = {
      deck: buildDeck(), discard: [], round: 0, pot: 0, cust: null,
      players: players.map((p) => ({ name: p.name, cpu: p.cpu, hand: [], score: 0, wins: 0, choice: null })),
    };
    G.players.forEach((p) => { for (let i = 0; i < HAND; i++) p.hand.push(drawOne()); });
    nextRound();
  }

  function drawOne() {
    if (G.deck.length === 0) { G.deck = shuffle(G.discard); G.discard = []; }
    return G.deck.pop();
  }

  function nextRound() {
    G.round += 1;
    if (G.round > ROUNDS) return showFinal();
    G.cust = makeCustomer();
    G.players.forEach((p) => { p.choice = null; });
    G.turn = 0;
    nextTurn();
  }

  const humans = () => G.players.filter((p) => !p.cpu);

  function nextTurn() {
    // 次に選ぶ人を探す(CPUはその場で選ぶ)
    while (G.turn < G.players.length && G.players[G.turn].cpu) {
      cpuChoose(G.players[G.turn]);
      G.turn++;
    }
    if (G.turn >= G.players.length) return reveal();
    const p = G.players[G.turn];
    if (humans().length > 1) {
      $("#app").innerHTML = `<div class="panel center" style="margin-top:40px">
        <h2 style="font-size:1.3rem">${esc(p.name)} さんの番です</h2>
        <p>ほかの人は画面を見ないでね 🙈</p>
        <button class="btn" id="seeBtn">カードを見る</button></div>`;
      $("#seeBtn").onclick = () => showHand(p);
    } else showHand(p);
  }

  function header() {
    const c = G.cust;
    return `<div class="stats">
        <span class="stat">ラウンド <b>${G.round}</b>/${ROUNDS}</span>
        ${G.players.map((p) => `<span class="stat">${esc(p.name)} <b>${p.score}</b>pt</span>`).join("")}
      </div>
      <div class="panel customer">
        <h2>${esc(c.name)} が来店!</h2>
        <div class="stats">
          <span class="stat">ご要望 ${c.tags.map((t) => `<span class="tag ${t}">${t}</span>`).join(" ")}</span>
          <span class="stat">指名ポイント <b>${c.pts}</b>${G.pot ? ` +持ち越し<b>${G.pot}</b>` : ""}</span>
          ${c.picky ? '<span class="stat">⚠ <b>こだわり客</b>:ご要望に合わないカードは0点</span>' : ""}
        </div>
      </div>`;
  }

  function cardHTML(card, data, cust, extra = "") {
    const sc = cust ? cardScore(card, cust) : null;
    return `<div class="card" ${data}>
      ${card.value ? `<div class="c-cost">${card.value}</div>` : ""}
      <div class="c-name">${esc(card.name)}</div>
      <div class="tags"><span class="tag ${card.tag}">${card.tag}</span></div>
      <div class="c-desc">${card.desc || "ご要望に合えば+3点"}</div>
      ${sc !== null ? `<div class="c-foot"><span>このお客様に</span><b>${card.cancel ? "無効化" : sc + "点"}</b></div>` : ""}
      ${extra}
    </div>`;
  }

  function showHand(p) {
    let sel = null;
    const draw = () => {
      $("#app").innerHTML = `${header()}
        <div class="panel"><h2>${esc(p.name)} さんの手札 <small class="muted">1枚選んで決定</small></h2>
          <div class="cards" id="hand">${p.hand.map((c, i) => cardHTML(c, `data-i="${i}"`, G.cust).replace('class="card"', `class="card ${sel === i ? "selected" : ""}"`)).join("")}</div>
          <div class="btn-row"><button class="btn" id="okBtn" ${sel === null ? "disabled" : ""}>このカードで勝負!</button></div>
        </div>`;
      $("#hand").querySelectorAll("[data-i]").forEach((el) => { el.onclick = () => { sel = +el.dataset.i; draw(); }; });
      $("#okBtn").onclick = () => {
        p.choice = p.hand.splice(sel, 1)[0];
        G.turn++;
        nextTurn();
      };
    };
    draw();
  }

  function cpuChoose(p) {
    const c = G.cust;
    const value = c.pts + G.pot;
    const leader = Math.max(...G.players.filter((q) => q !== p).map((q) => q.score));
    const scored = p.hand.map((card, i) => ({ i, s: cardScore(card, c), card }));
    const cancelIdx = scored.find((x) => x.card.cancel);
    let pickIdx;
    if (cancelIdx && leader >= p.score + 3 && value >= 3 && Math.random() < 0.6) {
      pickIdx = cancelIdx.i; // 負けているときは邪魔をする
    } else {
      const normal = scored.filter((x) => !x.card.cancel).sort((a, b) => a.s - b.s);
      const pool = normal.length ? normal : scored;
      pickIdx = value >= 3 ? pool[pool.length - 1].i : pool[0].i; // 高いお客様は全力、安いお客様は弱いカードで
    }
    p.choice = p.hand.splice(pickIdx, 1)[0];
  }

  function reveal() {
    const c = G.cust;
    const total = c.pts + G.pot;
    const cancelled = G.players.some((p) => p.choice.cancel);
    let resultText;
    let winner = null;
    if (cancelled) {
      G.pot = total;
      resultText = "ドタキャン発生!指名ポイントは次のお客様に持ち越し。";
    } else {
      const scores = G.players.map((p) => cardScore(p.choice, c));
      const max = Math.max(...scores);
      const tops = G.players.filter((_, i) => scores[i] === max);
      if (max === 0 || tops.length > 1) {
        G.pot = total;
        resultText = max === 0 ? "だれもご要望に応えられず…ポイントは持ち越し。" : "同点!お客様は迷って帰ってしまった…ポイントは持ち越し。";
      } else {
        winner = tops[0];
        const gain = winner.choice.sns ? total * 2 : total;
        winner.score += gain; winner.wins += 1;
        G.pot = 0;
        resultText = `🎉 ${esc(winner.name)} さんが指名ゲット!+${gain}pt${winner.choice.sns ? "(SNSで2倍!)" : ""}`;
      }
    }
    $("#app").innerHTML = `${header()}
      <div class="panel"><h2>オープン!</h2>
        <div class="cards">${G.players.map((p) => `<div style="width:140px">
          <div class="center" style="font-weight:700;margin-bottom:4px">${p === winner ? "👑 " : ""}${esc(p.name)}</div>
          ${cardHTML(p.choice, "", c)}</div>`).join("")}</div>
        <p style="font-size:1.05rem;margin-top:12px"><b>${resultText}</b></p>
        <div class="btn-row"><button class="btn" id="nextBtn">${G.round >= ROUNDS ? "結果発表へ" : "次のお客様"}</button></div>
      </div>`;
    $("#nextBtn").onclick = () => {
      G.players.forEach((p) => { G.discard.push(p.choice); p.hand.push(drawOne()); });
      nextRound();
    };
  }

  function showFinal() {
    const rank = G.players.slice().sort((a, b) => b.score - a.score || b.wins - a.wins);
    const medals = ["🥇", "🥈", "🥉", "4位"];
    $("#app").innerHTML = `<div class="panel center"><h2 style="font-size:1.4rem">結果発表</h2>
      ${rank.map((p, i) => `<p style="font-size:${i === 0 ? "1.3rem" : "1rem"}">${medals[i]} ${esc(p.name)}:<b>${p.score}</b>pt(指名${p.wins}回)</p>`).join("")}
      ${G.pot ? `<p class="muted">持ち越しのまま終わった指名ポイント:${G.pot}</p>` : ""}
      <div class="btn-row" style="justify-content:center">
        <button class="btn" id="againBtn">同じメンバーでもう一度</button>
        <button class="btn ghost" id="setupBtn">メンバー変更</button></div></div>`;
    $("#againBtn").onclick = () => startGame(store.get(SETUP_KEY).players);
    $("#setupBtn").onclick = showSetup;
  }

  window.addEventListener("DOMContentLoaded", () => {
    $("#rulesLink").onclick = (e) => {
      e.preventDefault();
      modal("遊び方", `<ol>
        <li>全員に手札が<b>5枚</b>配られます。</li>
        <li>毎ラウンド、お客様が1人来店します。全員が<b>1枚ずつ</b>カードを選びます。</li>
        <li>カードの得点=数字+(ご要望に合えば<b>+3</b>)。<b>一番高い人</b>が指名ポイントをもらえます。</li>
        <li>同点・全員0点のときは、ポイントは次のお客様に<b>持ち越し</b>。</li>
        <li>出したあとは1枚補充。<b>${ROUNDS}ラウンド</b>で合計ポイントが多い人の勝ち!</li></ol>
        <p><b>特殊カード</b></p><ul>
        <li>SNSでバズった:勝ったらポイント2倍</li>
        <li>アシストの力:どのご要望にも合う</li>
        <li>ドタキャン:そのラウンドを無効に(ポイントは持ち越し)</li></ul>
        <p>⚠こだわり客は、ご要望に合わないカードが0点になります。</p>`);
    };
    showSetup();
  });
})();
