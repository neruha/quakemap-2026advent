# quakemap-2026advent

[【第2枠】防災アプリ開発 Advent Calendar 2026](https://adventar.org/calendars/12918) 17日目の記事「Node.jsで震度分布図を約0.2秒で描画する」のサンプルコードと素材です。

@napi-rs/canvas と d3-geo を使って、P2P地震情報のデータから震度分布図（PNG）を描画します。

## 中身

| ファイル | 内容 |
| :-- | :-- |
| `index.js` | 震度分布図を描画するコード |
| `assets/` | 震度アイコン（SVG） |
| `saibun.json` | 細分区域のGeoJSON |

## 使い方

1. パッケージをインストールします。

   ```bash
   npm install @napi-rs/canvas d3-geo
   ```

2. 次の2つのファイルを、`index.js` と同じフォルダに保存します。

   - `stations.json`：[iku55/jma_int_stations](https://github.com/iku55/jma_int_stations/blob/main/stations.json) の震度観測点リスト
   - `quake.json`：[P2P地震情報のAPI](https://api.p2pquake.net/v2/jma/quake?quake_type=DetailScale&min_scale=70&limit=1) から返ってきたデータ（最初と最後の `[` と `]` を外してください）

3. 実行すると、`shindo.png` が書き出されます。

   ```bash
   node index.js
   ```

   Bunの場合は `bun index.js` です。

## 出典

`saibun.json` は、気象庁「予報区等GISデータ（地震情報／細分区域）」（https://www.data.jma.go.jp/developer/gis.html ）を加工して作成しました。

利用するときは、[気象庁ホームページの利用規約](https://www.jma.go.jp/jma/kishou/info/coment.html)を確認してください。
