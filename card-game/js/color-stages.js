// ゲームB のステージ一覧
// start=最初の髪 / target=ゴール(範囲) / hand=使える薬剤 / max=使える枚数 / par=★用の目標枚数 / dmgGood=★用のダメージ目標
const COLOR_STAGES = [
  {
    title: "赤みを消したい", customer: "「地毛の赤っぽさが苦手。落ち着いたブラウンにしたい」",
    start: { L: 7 }, target: { label: "ナチュラルブラウン 7〜8Lv(赤みなし)", L: [7, 8], r: [-1, 0], o: [0, 2], y: [0, 1], dmgMax: 3 },
    hand: ["matte", "ash", "pink", "orange"], max: 1, par: 1, dmgGood: 1,
    lesson: "赤みの反対色は「緑」。マット系の薬剤で赤みを打ち消せます。",
  },
  {
    title: "黄ばみを消したい", customer: "「ブリーチした髪が黄色っぽくなってきた」",
    start: { L: 13, dmg: 3 }, target: { label: "クリアなハイトーン 13〜14Lv(黄みなし)", L: [13, 14], r: [0, 0], o: [0, 0], y: [-1, 0], dmgMax: 5 },
    hand: ["pShampoo", "pShampoo", "violet", "ash"], max: 2, par: 2, dmgGood: 3,
    lesson: "黄みの反対色は「紫」。紫シャンプーならダメージなしで黄ばみを抑えられます。",
  },
  {
    title: "ミルクティーベージュ", customer: "「黒髪から一気に透け感のあるベージュにしたい」",
    start: { L: 7 }, target: { label: "ミルクティーベージュ 10〜13Lv", L: [10, 13], r: [0, 0], o: [-1, 0], y: [0, 1], dmgMax: 5 },
    hand: ["bleach", "hilift", "beige", "orange", "matte"], max: 3, par: 2, dmgGood: 4,
    lesson: "暗い髪から明るいベージュにするには、まず明るくして(ブリーチ)、出てきたオレンジ・黄色を青み・紫みで抑えます。",
  },
  {
    title: "ピンクブラウン", customer: "「ほんのりピンクっぽいブラウンにしたい」",
    start: { L: 8 }, target: { label: "ピンクブラウン 8〜10Lv", L: [8, 10], r: [2, 3], o: [0, 2], y: [0, 1], dmgMax: 3 },
    hand: ["pink", "orange", "matte", "violet"], max: 2, par: 1, dmgGood: 1,
    lesson: "ピンクは「赤+紫」。紫が黄みを抑えるので、くすみのないピンクになります。",
  },
  {
    title: "就活のために暗くしたい", customer: "「明るい髪を、自然な暗めブラウンに戻したい」",
    start: { L: 12, dmg: 3 }, target: { label: "自然なダークブラウン 7〜9Lv", L: [7, 9], r: [0, 1], o: [1, 3], y: [0, 1], dmgMax: 5 },
    hand: ["darken", "pShampoo", "ash", "bleach"], max: 2, par: 2, dmgGood: 4,
    lesson: "暗くすると下地の色が変わります。トーンダウン後に残った黄みは紫で整えましょう。",
  },
  {
    title: "グレージュ", customer: "「赤みも黄みもない、グレーっぽいベージュにしたい」",
    start: { L: 6 }, target: { label: "グレージュ 11〜13Lv", L: [11, 13], r: [0, 0], o: [-1, 0], y: [-1, 0], dmgMax: 6 },
    hand: ["bleach", "ash", "violet", "beige", "orange"], max: 3, par: 3, dmgGood: 5,
    lesson: "オレンジには青、黄には紫。2種類の反対色を組み合わせると、くすんだグレージュになります。",
  },
  {
    title: "ハイトーンホワイトアッシュ", customer: "「とにかく明るく、白っぽい髪にしたい」",
    start: { L: 5 }, target: { label: "ホワイトアッシュ 14〜15Lv", L: [14, 15], r: [0, 0], o: [-1, 0], y: [-1, 0], dmgMax: 10 },
    hand: ["bleach", "bleach", "bleach", "violet", "ash", "treat"], max: 5, par: 5, dmgGood: 8,
    lesson: "ブリーチを重ねると前の色素も削れます。色味は最後に入れるのがコツ。トリートメントでダメージを抑えましょう。",
  },
  {
    title: "傷んだ髪をオレンジに", customer: "「傷んでいるけど、明るいオレンジにしたい」",
    start: { L: 10, dmg: 4 }, target: { label: "ブライトオレンジ 9〜11Lv(ダメージ4以下)", L: [9, 11], r: [0, 1], o: [3, 4], y: [1, 2], dmgMax: 4 },
    hand: ["orange", "treat", "bleach", "pink"], max: 2, par: 2, dmgGood: 3,
    lesson: "髪が傷んでいる時は、薬剤の前後にケアを入れることも大切な技術です。",
  },
];
if (typeof module !== "undefined") module.exports = COLOR_STAGES;
