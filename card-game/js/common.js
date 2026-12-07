// SALON CARDS 共通の便利関数(全ゲームで使う)
const SC = (() => {
  // 配列をシャッフルした新しい配列を返す
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
  const $ = (sel, root = document) => root.querySelector(sel);

  // HTMLに入れる文字を安全にする(名前入力などに使う)
  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  // ブラウザへの保存(ゲームごとにキーを分ける)
  const store = {
    get(key, def) {
      try { const v = localStorage.getItem("salon-cards:" + key); return v === null ? def : JSON.parse(v); }
      catch { return def; }
    },
    set(key, val) {
      try { localStorage.setItem("salon-cards:" + key, JSON.stringify(val)); } catch { /* 保存できない環境では無視 */ }
    },
  };

  let toastTimer;
  function toast(msg) {
    let t = $(".toast");
    if (!t) { t = document.createElement("div"); t.className = "toast"; document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 2200);
  }

  // モーダル(ポップアップ)。buttons: [{label, cls, onClick}]
  function modal(title, html, buttons = [{ label: "OK" }]) {
    let bg = $(".modal-bg");
    if (!bg) {
      bg = document.createElement("div");
      bg.className = "modal-bg";
      bg.innerHTML = '<div class="modal"></div>';
      document.body.appendChild(bg);
    }
    const m = bg.querySelector(".modal");
    m.innerHTML = `<h2>${title}</h2><div class="m-body">${html}</div><div class="btn-row"></div>`;
    const row = m.querySelector(":scope > .btn-row"); // 本文の中のボタン列ではなく、いちばん下のボタン列
    buttons.forEach((b) => {
      const btn = document.createElement("button");
      btn.className = "btn " + (b.cls || "");
      btn.textContent = b.label;
      btn.onclick = () => { if (b.keepOpen !== true) bg.classList.remove("show"); if (b.onClick) b.onClick(); };
      row.appendChild(btn);
    });
    bg.classList.add("show");
    return m;
  }
  function closeModal() { const bg = $(".modal-bg"); if (bg) bg.classList.remove("show"); }

  const stars = (n) => "★".repeat(n) + "☆".repeat(5 - n);
  const yen = (n) => "¥" + n.toLocaleString("ja-JP");

  // サロンマネー(SM):A・Bで貯めて、Cでカードパックを買う共通のお金
  const WELCOME_SM = 1000; // はじめて遊ぶ人へのプレゼント(パック1つ分)
  const money = {
    get() {
      if (!store.get("money:init", false)) { store.set("money:init", true); store.set("money", WELCOME_SM); }
      return store.get("money", 0);
    },
    add(n) { const v = Math.max(0, money.get() + n); store.set("money", v); return v; },
    spend(n) { if (money.get() < n) return false; money.add(-n); return true; },
    fmt: (n) => `${n.toLocaleString("ja-JP")} SM`,
  };

  return { shuffle, pick, rand, $, esc, store, toast, modal, closeModal, stars, yen, money };
})();
