// ゲームC「SALON SPIRITS」のカード一覧
//
// ■ 6つの属性(色)と、それぞれの固有スキル
//   赤・カット       【スピードカット+n】アタックしたとき、そのバトルの間 技術力+n
//   黄・カラー       【ツヤ出しn】     場に出したとき、自分のライフ+n
//   紫・パーマ       【ウェーブn】     場に出したとき、相手のユニット1体のコアn個を相手の休憩室へ
//   緑・ケア         【ヘッドスパn】   場に出したとき、自分のリザーブにコア+n
//   白・接客         【おもてなし+n】  ブロックしたとき、そのバトルの間 技術力+n
//   青・スタイリング 【仕上げn】       アタックしたとき、相手の山札を上からn枚捨てる
//
// ■ 色ごとの特性(trait)…初期のバトルスピリッツの色の傾向を参考にしたオリジナル設定
//   (赤=BPで破壊・攻め、紫=コア除去とドロー、緑=コアブースト・疲労、白=守り・回復、黄=マジック・ライフ回復、青=デッキ破棄)
//
// ■ カードの種類
//   unit  ユニット(スタイリスト)…場に出して戦う。上にのせたコアの数でレベルが上がる
//   tech  技 ……自分のメインで使う使いきりカード
//   trap  トラップ…相手のアタック中に使う使いきりカード(髪へのダメージを防ぐなど)
//   item  アイテム…場に置いておくと効果がずっと続く
//
// ■ 項目
//   cost: 必要なサロンコア / reduce: 軽減の上限(同じ色のカードが自分の場に1枚あるごとにコスト-1)
//   levels: [[必要コア数, 技術力], ...] / kw: 固有スキルの強さ / dmg: 与える髪へのダメージ(省略時1)
//   extra: 固有スキル以外の効果
//     onPlay / onAttack: { destroy:n 相手の技術力n以下を退場, draw:n, tap:true 相手1体を休憩, wave:n }
//     unblockable: ブロックされない
//   tech/trap/item の効果は effect に書く
const COLORS = {
  "カット":       { name: "赤", color: "#e0665b", kw: "スピードカット", trait: "攻め。アタック時に技術力アップ、技術力の低い相手を退場させる。カードを引く効果も" },
  "カラー":       { name: "黄", color: "#e1ad2d", kw: "ツヤ出し", trait: "技(マジック)が安くて強い。ライフ回復・カードを引く。ユニットの技術力は低め" },
  "パーマ":       { name: "紫", color: "#9a7bd3", kw: "ウェーブ", trait: "相手のユニットのコアを減らす(コアが0になると退場)。カードを引くのが得意" },
  "ケア":         { name: "緑", color: "#4dab8b", kw: "ヘッドスパ", trait: "コアを増やして大きいカードを早く出す。相手のユニットを休憩させる" },
  "接客":         { name: "白", color: "#b8bec6", kw: "おもてなし", trait: "守り。ブロックで強くなる・自分のユニットを回復・アタックしてきた相手を追い返す" },
  "スタイリング": { name: "青", color: "#4f8fdc", kw: "仕上げ", trait: "相手の山札を捨てる(相手が引けなくなったら勝ち)。大型ユニットの技術力が高い" },
};

const BATTLE_CARDS = {
  // ===== 赤・カット(攻め) =====
  apprentice: { name: "見習いアシスタント", type: "unit", attr: "カット", cost: 1, reduce: 1, levels: [[1, 2], [3, 4]], kw: 1, rarity: "N" },
  blower:     { name: "ブロー担当", type: "unit", attr: "カット", cost: 2, reduce: 1, levels: [[1, 3], [3, 5]], kw: 2, rarity: "N" },
  junior:     { name: "ジュニアスタイリスト", type: "unit", attr: "カット", cost: 3, reduce: 2, levels: [[1, 4], [3, 6]], kw: 2, rarity: "N" },
  stylist:    { name: "人気スタイリスト", type: "unit", attr: "カット", cost: 4, reduce: 2, levels: [[1, 5], [3, 7], [5, 9]], kw: 2, rarity: "R", extra: { onAttack: { destroy: 3 } }, text: "アタック時:相手の技術力3以下を1体退場" },
  charisma:   { name: "カリスマスタイリスト", type: "unit", attr: "カット", cost: 6, reduce: 3, levels: [[1, 7], [3, 9], [5, 12]], kw: 3, dmg: 2, rarity: "SR", text: "髪へのダメージ2" },
  koushu:     { name: "特別講習", type: "tech", attr: "カット", cost: 1, reduce: 1, rarity: "N", effect: { buff: 3 }, text: "自分のユニット1体 このターン技術力+3" },
  renewal:    { name: "大型リニューアル", type: "tech", attr: "カット", cost: 4, reduce: 2, rarity: "R", effect: { destroy: 6 }, text: "相手の技術力6以下のユニット1体を退場" },
  counterCut: { name: "カウンターカット", type: "trap", attr: "カット", cost: 3, reduce: 1, rarity: "R", effect: { destroyAttacker: 5 }, text: "アタック中の技術力5以下のユニットを退場" },

  // ===== 黄・カラー(ライフ回復・守り) =====
  colorAsst:  { name: "カラーアシスタント", type: "unit", attr: "カラー", cost: 2, reduce: 1, levels: [[1, 3], [3, 4]], kw: 1, rarity: "N" },
  hilight:    { name: "ハイライト職人", type: "unit", attr: "カラー", cost: 3, reduce: 1, levels: [[1, 4], [3, 6]], kw: 1, rarity: "N" },
  colorist:   { name: "カラーリスト", type: "unit", attr: "カラー", cost: 4, reduce: 2, levels: [[1, 5], [3, 7]], kw: 1, rarity: "R", extra: { onPlay: { destroy: 3 } }, text: "出したとき:相手の技術力3以下を1体退場" },
  legendColor:{ name: "伝説のカラリスト", type: "unit", attr: "カラー", cost: 6, reduce: 3, levels: [[1, 7], [3, 9], [5, 11]], kw: 2, rarity: "SR", extra: { onAttack: { destroy: 5 } }, text: "アタック時:相手の技術力5以下を1体退場" },
  kuchikomi:  { name: "口コミ高評価", type: "tech", attr: "カラー", cost: 2, reduce: 1, rarity: "N", effect: { life: 1, draw: 1 }, text: "ライフ+1/カードを1枚引く" },
  barrier:    { name: "撥水バリア", type: "trap", attr: "カラー", cost: 2, reduce: 1, rarity: "N", effect: { negate: true }, text: "このアタックによる髪へのダメージを0にする" },
  mist:       { name: "ヒートプロテクトミスト", type: "item", attr: "カラー", cost: 3, reduce: 2, rarity: "R", effect: { shield: 1 }, text: "髪へのダメージを受けるとき、1ターンに1回 ダメージ-1" },

  // ===== 紫・パーマ(コアを減らす) =====
  rodder:     { name: "ロッド巻き担当", type: "unit", attr: "パーマ", cost: 1, reduce: 1, levels: [[1, 2], [3, 3]], kw: 1, rarity: "N" },
  permJr:     { name: "パーマ見習い", type: "unit", attr: "パーマ", cost: 3, reduce: 1, levels: [[1, 4], [3, 6]], kw: 1, rarity: "N" },
  permist:    { name: "パーマリスト", type: "unit", attr: "パーマ", cost: 4, reduce: 2, levels: [[1, 5], [3, 7]], kw: 2, rarity: "R" },
  straightner:{ name: "縮毛矯正のプロ", type: "unit", attr: "パーマ", cost: 5, reduce: 2, levels: [[1, 6], [4, 9]], kw: 2, rarity: "R" },
  hairMake:   { name: "ヘアメイクアーティスト", type: "unit", attr: "パーマ", cost: 5, reduce: 3, levels: [[1, 6], [3, 8], [5, 10]], kw: 2, rarity: "SR", extra: { onAttack: { wave: 2 } }, text: "アタック時にもウェーブ2" },
  static:     { name: "静電気ショック", type: "trap", attr: "パーマ", cost: 2, reduce: 1, rarity: "N", effect: { drainAttacker: 2 }, text: "アタック中のユニットのコア2個を休憩室へ" },

  // ===== 緑・ケア(コアを増やす) =====
  carelist:   { name: "ケアリスト", type: "unit", attr: "ケア", cost: 1, reduce: 1, levels: [[1, 2], [3, 4]], kw: 1, rarity: "N" },
  spaJr:      { name: "ヘッドスパ担当", type: "unit", attr: "ケア", cost: 3, reduce: 1, levels: [[1, 3], [4, 6]], kw: 1, rarity: "N" },
  kaizen:     { name: "髪質改善マイスター", type: "unit", attr: "ケア", cost: 5, reduce: 2, levels: [[1, 5], [3, 7]], kw: 2, rarity: "R" },
  spaMaster:  { name: "癒しのスパマスター", type: "unit", attr: "ケア", cost: 6, reduce: 3, levels: [[1, 6], [3, 8], [5, 10]], kw: 2, rarity: "SR", extra: { onAttack: { tap: true } }, text: "アタック時:相手のユニット1体を休憩させる" },
  break:      { name: "スタッフ休憩", type: "tech", attr: "ケア", cost: 1, reduce: 1, rarity: "N", effect: { tap: true }, text: "相手のユニット1体を休憩させる" },
  aroma:      { name: "アロマディフューザー", type: "item", attr: "ケア", cost: 3, reduce: 1, rarity: "R", effect: { coreUp: 1 }, text: "自分のターンのはじめに、さらにコア+1" },

  // ===== 白・接客(ブロック・追い返す) =====
  shampooer:  { name: "シャンプー担当", type: "unit", attr: "接客", cost: 1, reduce: 1, levels: [[1, 1], [3, 3]], kw: 2, rarity: "N" },
  reception:  { name: "受付スタッフ", type: "unit", attr: "接客", cost: 2, reduce: 1, levels: [[1, 2], [3, 4]], kw: 3, rarity: "N" },
  kitsuke:    { name: "着付けスタッフ", type: "unit", attr: "接客", cost: 3, reduce: 1, levels: [[1, 3], [3, 5]], kw: 2, rarity: "N" },
  manager:    { name: "店長", type: "unit", attr: "接客", cost: 5, reduce: 2, levels: [[1, 5], [3, 7]], kw: 2, rarity: "R", extra: { onPlay: { draw: 2 } }, text: "出したとき:カードを2枚引く" },
  director:   { name: "トップディレクター", type: "unit", attr: "接客", cost: 7, reduce: 3, levels: [[1, 6], [3, 8], [5, 10]], kw: 2, rarity: "SR", extra: { unblockable: true }, text: "ブロックされない" },
  claim:      { name: "クレーム対応", type: "trap", attr: "接客", cost: 3, reduce: 1, rarity: "R", effect: { bounceAttacker: true }, text: "アタック中のユニットを手札に戻す" },
  cape:       { name: "シルクのケープ", type: "item", attr: "接客", cost: 2, reduce: 1, rarity: "N", effect: { guardUp: 1 }, text: "自分のユニットがブロックするとき 技術力+1" },

  // ===== 青・スタイリング(カードを引く) =====
  setter:     { name: "スタイリング担当", type: "unit", attr: "スタイリング", cost: 2, reduce: 1, levels: [[1, 2], [3, 4]], kw: 1, rarity: "N" },
  waxer:      { name: "ワックス名人", type: "unit", attr: "スタイリング", cost: 3, reduce: 1, levels: [[1, 4], [3, 5]], kw: 1, rarity: "N" },
  updo:       { name: "アップスタイルのプロ", type: "unit", attr: "スタイリング", cost: 4, reduce: 2, levels: [[1, 5], [3, 7]], kw: 1, rarity: "R", extra: { onPlay: { draw: 1 } }, text: "出したとき:カードを1枚引く" },
  bridal:     { name: "ブライダルスタイリスト", type: "unit", attr: "スタイリング", cost: 6, reduce: 3, levels: [[1, 7], [3, 9], [5, 11]], kw: 2, rarity: "SR" },
  jitan:      { name: "時短テクニック", type: "tech", attr: "スタイリング", cost: 2, reduce: 1, rarity: "N", effect: { draw: 2 }, text: "カードを2枚引く" },
  campaign:   { name: "店販キャンペーン", type: "tech", attr: "スタイリング", cost: 0, reduce: 0, rarity: "R", effect: { cores: 2 }, text: "リザーブにコア+2" },
  award:      { name: "コンテスト優勝", type: "tech", attr: "スタイリング", cost: 3, reduce: 2, rarity: "SR", effect: { buff: 4, draw: 1 }, text: "自分のユニット1体 このターン技術力+4/1枚引く" },
};

// 最初にもらえるカード:このファイルにあるノーマル全種を2枚ずつ(battle-cards-more.js の追加カードは入らない)
const STARTER_COLLECTION = {};
Object.entries(BATTLE_CARDS).forEach(([id, k]) => { if (k.rarity === "N") STARTER_COLLECTION[id] = 2; });

// 対戦相手(2色のデッキを自動で組む)
const RIVALS = [
  { name: "となりの店の新人", rarity: ["N"], reward: 200, desc: "ノーマルカードだけのデッキ" },
  { name: "人気店のエース", rarity: ["N", "R"], reward: 350, desc: "レアカードも使ってくる" },
  { name: "カリスマ集団", rarity: ["N", "R", "SR"], reward: 600, desc: "スーパーレアも入った本気デッキ" },
];

if (typeof module !== "undefined") module.exports = { COLORS, BATTLE_CARDS, STARTER_COLLECTION, RIVALS };
