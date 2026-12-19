import { readFile, writeFile } from "node:fs/promises";
import { createCanvas, loadImage, PngFilter } from "@napi-rs/canvas";
import { geoIdentity, geoMercator, geoPath } from "d3-geo";

const t0 = performance.now();

// サイズなどの定数
const WIDTH = 1920;
const HEIGHT = 1080;
const MARGIN = 100; // 余白
const ICON_SIZE = 48; // 震度アイコンの大きさ
const EPICENTER_SIZE = 60; // 震源アイコンの大きさ

// P2P地震情報の震度（scale）と、アイコンのファイル名の対応
const ICON_NAMES = {
  10: "1",
  20: "2",
  30: "3",
  40: "4",
  45: "5m",
  46: "u",
  50: "5p",
  55: "6m",
  60: "6p",
  70: "7",
};

async function readJSON(file) {
  return JSON.parse(await readFile(file, "utf8"));
}

// 観測点リストから観測点名→細分区域の対応表を作る
const stations = await readJSON("stations.json");
const areaOfStation = new Map(
  stations.map((station) => [station.name, station.area.code]),
);

// P2P地震情報のDetailScaleのJSONを読み込む
const quake = await readJSON("quake.json");
const maxScales = new Map(); // 細分区域 → 最大震度
for (const { addr, scale } of quake.points) {
  const area = areaOfStation.get(addr); // addr は観測点の名前
  if (!area) continue; // 廃止された観測点など、一覧にない名前は読み飛ばす
  maxScales.set(area, Math.max(scale, maxScales.get(area) ?? 0));
}

const regions = [...maxScales].map(([code, scale]) => ({ code, scale }));
regions.sort((a, b) => a.scale - b.scale); // 弱い順に並べる
const mercator = geoMercator(); // [経度, 緯度] をメルカトル図法の平面の座標に直す
const { latitude, longitude } = quake.earthquake.hypocenter;
const epicenter = mercator([longitude, latitude]);

// 地図のGeoJSONを読み込む
const flat = geoPath();
const saibun = await readJSON("./saibun.json");
const outlines = [];
const mainPolygons = new Map();

// ポリゴンを分ける(コードを残しながら)
for (const { properties, geometry } of saibun.features) {
  if (!geometry) continue;

  const { code } = properties;
  const { type, coordinates } = geometry;
  const rings = type === "Polygon" ? coordinates : coordinates.flat();

  for (const ring of rings) {
    const polygon = {
      type: "Polygon",
      coordinates: [ring.map((point) => mercator(point))],
    };

    const area = flat.area(polygon);
    const outline = { code, polygon, area };
    outlines.push(outline);

    const main = mainPolygons.get(code);
    if (!main || area > main.area) {
      mainPolygons.set(code, outline);
    }
  }
}

// 震度3以上の区域を変数に入れる なければ全ての地域
const strongRegions = regions.filter((region) => region.scale >= 30);
const targets = strongRegions.length > 0 ? strongRegions : regions;
// 震度3以上の区域と震源が収まるように、縮尺・位置を決める
const view = geoIdentity().fitExtent(
  [
    [MARGIN, MARGIN],
    [WIDTH - MARGIN, HEIGHT - MARGIN],
  ],
  {
    type: "GeometryCollection",
    geometries: [
      ...targets.map((region) => mainPolygons.get(region.code).polygon),
      { type: "Point", coordinates: epicenter },
    ],
  },
);
const t1 = performance.now();

// キャンバスを作成する
const canvas = createCanvas(WIDTH, HEIGHT);
const ctx = canvas.getContext("2d");
const path = geoPath(view, ctx);

// 背景を描画する
ctx.fillStyle = "#151515";
ctx.fillRect(0, 0, WIDTH, HEIGHT);

// ポリゴン/線を描画する
ctx.beginPath();
for (const { polygon } of outlines) {
  const [[left, top], [right, bottom]] = path.bounds(polygon);
  if (left < WIDTH && right > 0 && top < HEIGHT && bottom > 0) path(polygon);
}
ctx.fillStyle = "#242424";
ctx.fill();
ctx.strokeStyle = "#b3b3b3";
ctx.stroke();

// 画像の中心が [x, y] に来るように描く
const drawImage = (image, [x, y], size) =>
  ctx.drawImage(image, x - size / 2, y - size / 2, size, size);

// 震度アイコンを区域に置く
const icons = new Map(); // 震度 → 読み込んだ画像
for (const { code, scale } of regions) {
  // アイコンの画像は、震度ごとに1回だけ読み込む
  if (!icons.has(scale))
    icons.set(scale, await loadImage(`./assets/${scale}.svg`));
  drawImage(
    icons.get(scale),
    path.centroid(mainPolygons.get(code).polygon),
    ICON_SIZE,
  );
}

// 震源に × 印を置く
const [x, y] = view(epicenter);
const half = EPICENTER_SIZE / 2;
ctx.beginPath();
ctx.moveTo(x - half, y - half); // 左上から
ctx.lineTo(x + half, y + half); // 右下へ
ctx.moveTo(x + half, y - half); // 右上から
ctx.lineTo(x - half, y + half); // 左下へ
ctx.lineCap = "round"; // 線の端を丸くする
ctx.strokeStyle = "#fff"; // 先に、太い白線でフチを描く
ctx.lineWidth = 16;
ctx.stroke();
ctx.strokeStyle = "#f00"; // その上に、細い赤線を重ねる
ctx.lineWidth = 10;
ctx.stroke();

const t2 = performance.now();

// PNGに書き出す
const png = await canvas.encode("png", {
  compressionLevel: 1,
  filters: PngFilter.None,
});
await writeFile("shindo.png", png);

const t3 = performance.now();
console.log({ 準備: t1 - t0, 描画: t2 - t1, 書き出し: t3 - t2, 合計: t3 - t0 });
