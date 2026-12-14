# 方案對比頁：讓開發者看著實物做選擇

用在「呈現方式、視覺效果、互動手感」這類抉擇：文字描述不出來，實作的人自己測也判斷不了好壞。做一頁可以切換的對比頁，讓開發者看著真的會動的東西挑。

本檔可以整份放進其他專案。給 AI 助手用的話，在專案指示檔（例如 `CLAUDE.md`）加一行：「呈現類抉擇依 `options-compare.md` 進行。」

## 什麼時候用

| 適合 | 不適合 |
|---|---|
| 樣式、排版、配色 | 數值、平衡、規則（用數據和文字說明） |
| 動畫、特效、時序 | 有明確對錯的問題（直接修，例如字太淡看不清） |
| 引導、提示、操作手感 | 有慣例可循的小事（自己決定並記下來） |

## 流程

1. **定問題。** 一次只比一件事，用一句話寫出要解決什麼（例如「移動目的地的藍字很醜」）。同時發現的明確缺陷直接修掉，不放進選項。
2. **做 2～4 個方案。** 現行做法固定放第一個當對照。方案之間要差在做法，不是同一做法換顏色。沒有現行做法時，從兩個方向最不同的方案開始。
3. **做成一頁，能切換、能操作。**
   - 按鈕切換方案，每個方案一句話說明。
   - 有手機使用者的話，加手機／電腦尺寸切換。
   - 用同一份內容、同一個狀態呈現各方案，而且要擺出最能看出差異的情況（元素擁擠、好幾個同時出現、最長的文字）。
   - 對比頁上的操作不存檔、不上傳紀錄。
4. **交出去之前自己先看過每一個方案。** 逐一截圖，確認沒有被裁掉、蓋住或跑版。壞掉的方案會讓比較失真。
5. **交給開發者，附建議。** 每個方案寫出看起來如何、代價是什麼，明講推薦哪一個和理由。請對方「選一個，或指定要混哪幾個」。
6. **照回覆實作。** 回覆常帶修改（「選 B，但中間不要變暗」），以回覆為準。混搭時把時序講清楚：先播什麼、播完留下什麼。
7. **收尾。**
   - 套進正式版本，再截圖或試玩確認一次。
   - 刪掉對比頁和它的專用程式（版本控制裡還找得回來）。
   - 記下選了哪個；好用的做法收進可沿用元件清單。

## 放在哪裡

- **開發者在同一台電腦上看：** 放暫存資料夾，直接用瀏覽器打開，不進版本控制。
- **開發者要用手機或遠端看：** 需要部署到線上，網址不要掛在正式入口上，選定後移除。部署等於公開，先確認內容可以公開。

## 兩種做法

**做法一：示意頁。** 效果可以脫離產品單獨呈現時用。複製下面的範本，改 `WAYS` 即可。

```html
<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>方案對比</title>
<style>
  body { margin:0; background:#111; color:#eee; font:15px/1.7 system-ui,sans-serif; }
  .bar { display:flex; flex-wrap:wrap; gap:8px; padding:10px 12px; border-bottom:1px solid #333; }
  button { font:inherit; color:inherit; background:#1c1c1c; border:1px solid #444; border-radius:4px; padding:4px 12px; cursor:pointer; }
  button.on { border-color:#e0a84a; }
  p { margin:8px 12px; }
  #stage { position:relative; margin:12px auto; border:1px solid #333; overflow:hidden; }
</style>
</head>
<body>
<div class="bar"><span id="ways"></span><span id="sizes"></span></div>
<p id="note"></p>
<div id="stage"></div>
<script>
// 每個方案：按鈕名稱、一句說明、把畫面畫進 box 的函式
const WAYS = [
  { name: 'A 現行', note: '現在的做法，對照用。', draw: box => { box.innerHTML = '<p>（放現行樣子）</p>'; } },
  { name: 'B 方案一', note: '差在哪、代價是什麼。', draw: box => { box.innerHTML = '<p>（放方案一）</p>'; } },
];
const SIZES = [['手機', 360, 640], ['電腦', 960, 540]];
let way = 0, size = innerWidth < 900 ? 0 : 1;
const $ = id => document.getElementById(id);
function bar(box, names, now, set) {
  box.innerHTML = '';
  names.forEach((name, i) => { const b = document.createElement('button'); b.textContent = name; b.className = i === now ? 'on' : ''; b.onclick = () => { set(i); show(); }; box.append(b, ' '); });
}
function show() {
  bar($('ways'), WAYS.map(w => w.name), way, i => { way = i; });
  bar($('sizes'), SIZES.map(s => s[0]), size, i => { size = i; });
  $('note').textContent = WAYS[way].note;
  const stage = $('stage');
  stage.style.width = Math.min(SIZES[size][1], innerWidth - 20) + 'px';
  stage.style.height = SIZES[size][2] + 'px';
  stage.innerHTML = '';   // 每次重畫，動畫才會從頭播
  WAYS[way].draw(stage);
}
show();
</script>
</body>
</html>
```

**做法二：直接用真的產品。** 效果跟版面、內容、操作分不開時用，判斷最準。

1. 對比頁裡放一個 `<iframe>`，切換方案時改 `src` 為 `index.html?variant=a`、`?variant=b`……
2. 正式頁面只加一行：網址帶 `?variant=` 時才載入 `variant.js`。
3. `variant.js` 做三件事：關掉存檔和紀錄上傳；直接擺出要比較的狀態（不用從頭玩到那裡）；依參數套上該方案的樣式或行為。
4. 選定後把那個方案寫進正式程式，刪掉 `variant.js`、對比頁和載入那一行。

## 範例

| 問題 | 方案 | 結果 |
|---|---|---|
| 新手引導怎麼帶人 | 現行／聚光燈／用到才出現／長出來並一點就執行 | 選聚光燈，另要求主畫面不變暗 |
| 移動目的地怎麼標示 | 現行藍字／小牌／蠕動虛線／邊緣尖角 | 選虛線 |
