# SALON CARDS(美容師のためのカードゲーム)

HTML/CSS/JavaScriptだけで動く、ブラウザ用のカードゲーム集です。ビルド作業はいりません。
アプリ内には店名を入れず、「SALON CARDS」という独立した名前にしています。

| ゲーム | ファイル | 内容 |
|---|---|---|
| A. サロンワーク・デイズ | `salon-days.html` / `js/salon-days.js` | 1人用。技術カードでお客様の要望に応え、5日間の売上と評価を伸ばすデッキ構築ゲーム |
| B. カラーレシピ・パズル | `color-recipe.html` / `js/color-model.js` / `js/color-stages.js` / `js/color-recipe.js` | 1人用。薬剤カードの組み合わせで理想の髪色をつくるパズル(全8ステージ) |
| C. 指名争奪バトル | `battle.html` / `js/battle.js` | 2〜4人(CPU可)。1台の端末を回して遊ぶ対戦ゲーム |

- `index.html`:ゲーム一覧(入口)
- `css/game.css`、`js/common.js`:3つのゲームで共通のデザインと便利機能
- `img/*.jpg`:タイトル画像(Canvaで生成し、JPGで書き出したもの)

## 調整したいとき

- ゲームAのカードの強さ・値段:`js/salon-days.js` の `CARDS`
- ゲームBのステージ:`js/color-stages.js`(色の計算ルールは `js/color-model.js`)
- ゲームCのラウンド数・カード構成:`js/battle.js` の `ROUNDS` と `buildDeck()`

ゲームBの色の変化は、ゲーム用に単純化したものです。実際の施術の目安には使わないでください。

進み具合は端末のブラウザ(localStorage)に保存されます。別の端末やブラウザとは共有されません。
