# 回饋資料

- `notice.md`：給測試者的告知文字。
- Google Forms 匯出的 CSV 放在此目錄。表單是所有遊戲共用，檔名不限。
- `collect.gs`、`telemetry.md`：遊玩紀錄自動蒐集的接收端與統計規則（`node scripts/stats.js`）。
- `summary/`：整理後可公開的摘要，由 `scripts/feedback.js` 產生，不含暱稱。

## 處理流程

1. **自動寫入**：表單回應寫入連結的試算表（維持私人）。其中「公開」分頁把暱稱換成編號，只有這一頁「發佈到網路」為 CSV（2026-12-03，你決定）。
2. **網址**：存在本機 `feedback/source.url`，不上傳到 repo。換電腦時需重新建立。
3. **開始處理（你）**：在對話中說「處理回饋」。
4. **彙整（Claude）**：執行 `node scripts/feedback.js`，依遊戲代號分組產生 `summary/<game-id>-v<版號>.md`。
5. **檢查（Claude）**：提交前讀過自由文字，移除暱稱、真名等可辨識個人的內容；無法對應的代號回報給你。
6. **分析（Claude）**：依 `evaluation.md` 的決策與診斷流程判讀；歸納的準則寫入 `principles/`（信心最高到「初步支持」），採取的調整記入點子檔決策紀錄（決定者 `評分回饋`）。
7. **提案（Claude）**：回報結果與建議的修改。`free` 面向可直接做新版本；`locked` 規則、發佈新版、修改 `rubric.md` 或門檻需你批准。

要刪除某位測試者的回答時：用暱稱在回應試算表找到該列並刪除（Google Forms 內的該筆回覆也一併刪除），之後重跑第 4 步。

備用做法：手動下載 CSV 放進本目錄，執行 `node scripts/feedback.js feedback`。
- CSV 含測試者暱稱，已在 `.gitignore` 排除，不會推上公開 repo。公開的只有整理後的摘要。
- 問卷題目依 `rubric.md`：5 個面向各 1–5 分，加上「最喜歡」與「最不喜歡」兩題自由文字，另有隱藏或必填欄位記錄遊戲 id 與版號。
