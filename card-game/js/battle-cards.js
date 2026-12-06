// ゲームC「指名争奪バトル」のカード一覧
// type: unit=スタイリスト(場に出して戦う) / skill=技(使いきり)
// attr: 属性(カット・カラー・パーマ・ケア・接客)  cost: 必要なやる気  power: 技術力
// rarity: N(ノーマル) / R(レア) / SR(スーパーレア)
// 能力
//   rush: 速攻(出したターンにアタックできる)
//   guard: ブロックするとき技術力+2
//   double: ブロックされなかったら評判を2減らす
//   unblockable: ブロックされない
//   onPlay: 出したとき/使ったときの効果
//     draw:n カードを引く / heal:n 自分の評判+n / destroy:n 相手の技術力n以下のスタイリストを1体退場
//     buff:n 自分のスタイリスト1体の技術力+n / tap:true 相手のスタイリスト1体を休憩させる / energy:n やる気+n
const BATTLE_CARDS = {
  // ===== N =====
  apprentice: { name: "見習いアシスタント", type: "unit", attr: "カット", cost: 1, power: 2, rarity: "N", text: "" },
  shampooer:  { name: "シャンプー担当", type: "unit", attr: "接客", cost: 1, power: 1, rarity: "N", onPlay: { draw: 1 }, text: "出したとき:カードを1枚引く" },
  colorAsst:  { name: "カラーアシスタント", type: "unit", attr: "カラー", cost: 2, power: 3, rarity: "N", text: "" },
  blower:     { name: "ブロー担当", type: "unit", attr: "カット", cost: 2, power: 2, rarity: "N", rush: true, text: "速攻" },
  carelist:   { name: "ケアリスト", type: "unit", attr: "ケア", cost: 2, power: 2, rarity: "N", onPlay: { heal: 1 }, text: "出したとき:評判+1" },
  reception:  { name: "受付スタッフ", type: "unit", attr: "接客", cost: 2, power: 1, rarity: "N", guard: true, text: "ガード(ブロック時 技術力+2)" },
  permJr:     { name: "パーマ見習い", type: "unit", attr: "パーマ", cost: 3, power: 4, rarity: "N", text: "" },
  junior:     { name: "ジュニアスタイリスト", type: "unit", attr: "カット", cost: 3, power: 3, rarity: "N", rush: true, text: "速攻" },
  spaJr:      { name: "ヘッドスパ担当", type: "unit", attr: "ケア", cost: 3, power: 3, rarity: "N", onPlay: { heal: 2 }, text: "出したとき:評判+2" },
  kitsuke:    { name: "着付けスタッフ", type: "unit", attr: "接客", cost: 3, power: 3, rarity: "N", guard: true, text: "ガード(ブロック時 技術力+2)" },
  hilight:    { name: "ハイライト職人", type: "unit", attr: "カラー", cost: 4, power: 5, rarity: "N", text: "" },
  jitan:      { name: "時短テクニック", type: "skill", attr: "接客", cost: 2, rarity: "N", onPlay: { draw: 2 }, text: "カードを2枚引く" },
  claim:      { name: "クレーム対応", type: "skill", attr: "接客", cost: 2, rarity: "N", onPlay: { destroy: 3 }, text: "相手の技術力3以下のスタイリスト1体を退場" },
  kuchikomi:  { name: "口コミ高評価", type: "skill", attr: "ケア", cost: 1, rarity: "N", onPlay: { heal: 2 }, text: "評判+2" },
  koushu:     { name: "特別講習", type: "skill", attr: "カット", cost: 1, rarity: "N", onPlay: { buff: 2 }, text: "自分のスタイリスト1体の技術力+2(ずっと)" },
  // ===== R =====
  stylist:    { name: "人気スタイリスト", type: "unit", attr: "カット", cost: 4, power: 5, rarity: "R", rush: true, text: "速攻" },
  colorist:   { name: "カラーリスト", type: "unit", attr: "カラー", cost: 4, power: 4, rarity: "R", onPlay: { destroy: 2 }, text: "出したとき:相手の技術力2以下を1体退場" },
  permist:    { name: "パーマリスト", type: "unit", attr: "パーマ", cost: 4, power: 4, rarity: "R", double: true, text: "ブロックされなければ評判-2" },
  kaizen:     { name: "髪質改善マイスター", type: "unit", attr: "ケア", cost: 5, power: 5, rarity: "R", onPlay: { heal: 2 }, guard: true, text: "出したとき:評判+2/ガード" },
  manager:    { name: "店長", type: "unit", attr: "接客", cost: 5, power: 5, rarity: "R", onPlay: { draw: 2 }, text: "出したとき:カードを2枚引く" },
  straightner:{ name: "縮毛矯正のプロ", type: "unit", attr: "パーマ", cost: 5, power: 7, rarity: "R", text: "" },
  campaign:   { name: "店販キャンペーン", type: "skill", attr: "接客", cost: 0, rarity: "R", onPlay: { energy: 2 }, text: "このターン やる気+2" },
  break:      { name: "スタッフ休憩", type: "skill", attr: "ケア", cost: 1, rarity: "R", onPlay: { tap: true }, text: "相手のスタイリスト1体を休憩させる" },
  renewal:    { name: "大型リニューアル", type: "skill", attr: "カラー", cost: 4, rarity: "R", onPlay: { destroy: 6 }, text: "相手の技術力6以下のスタイリスト1体を退場" },
  // ===== SR =====
  charisma:   { name: "カリスマスタイリスト", type: "unit", attr: "カット", cost: 6, power: 8, rarity: "SR", rush: true, double: true, text: "速攻/ブロックされなければ評判-2" },
  legendColor:{ name: "伝説のカラリスト", type: "unit", attr: "カラー", cost: 6, power: 7, rarity: "SR", onPlay: { destroy: 5 }, text: "出したとき:相手の技術力5以下を1体退場" },
  director:   { name: "トップディレクター", type: "unit", attr: "接客", cost: 7, power: 6, rarity: "SR", unblockable: true, onPlay: { draw: 1 }, text: "ブロックされない/出したとき:1枚引く" },
  hairMake:   { name: "ヘアメイクアーティスト", type: "unit", attr: "パーマ", cost: 5, power: 6, rarity: "SR", rush: true, text: "速攻" },
  spaMaster:  { name: "癒しのスパマスター", type: "unit", attr: "ケア", cost: 6, power: 6, rarity: "SR", guard: true, onPlay: { heal: 3 }, text: "出したとき:評判+3/ガード" },
  award:      { name: "コンテスト優勝", type: "skill", attr: "カット", cost: 3, rarity: "SR", onPlay: { buff: 4, draw: 1 }, text: "1体の技術力+4(ずっと)/1枚引く" },
};

// 最初にもらえるカード(合計28枚)
const STARTER_COLLECTION = {
  apprentice: 3, shampooer: 3, colorAsst: 3, blower: 2, carelist: 2, reception: 2,
  permJr: 2, junior: 2, spaJr: 1, kitsuke: 1, hilight: 1, jitan: 2, claim: 2, kuchikomi: 1, koushu: 1,
};

// 対戦相手(デッキは自動で組む)
const RIVALS = [
  { name: "となりの店の新人", rarity: ["N"], reward: 200, desc: "ノーマルカードだけのデッキ" },
  { name: "人気店のエース", rarity: ["N", "R"], reward: 350, desc: "レアカードも使ってくる" },
  { name: "カリスマ集団", rarity: ["N", "R", "SR"], reward: 600, desc: "スーパーレアも入った本気デッキ" },
];

if (typeof module !== "undefined") module.exports = { BATTLE_CARDS, STARTER_COLLECTION, RIVALS };
