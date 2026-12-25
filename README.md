# Beauty Hub 美業共享基地官網

Astro 7、TypeScript、Tailwind CSS 4，輸出純靜態網站。

## 開發

需要 Node.js 22.23.4 以上。

```bash
npm install
npm run dev      # http://localhost:4321
npm run check    # 型別檢查
npm run build    # 輸出到 dist/
```

## 內容在哪裡改

| 內容 | 檔案 |
|---|---|
| 聯絡方式、選單、團隊、頁尾聲明 | `src/data/site.ts` |
| 方案、價格、每日時段 | `src/data/plans.ts` |
| 據點、座位、開幕狀態 | `src/data/locations.ts` |
| 課程 | `src/data/courses.ts` |
| 常見問題 | `src/data/faq.ts` |
| 試算器預設值 | `src/lib/calculator.ts` |
| 品牌顏色、字體 | `src/styles/global.css` |
| 空間照片 | `src/assets/photos/` |
| 主視覺與情境圖（3D 渲染） | `src/assets/renders/`，每張只用在一個地方，換圖時別讓同一張出現在兩頁 |
| 首頁會動的甲片 | `src/scripts/hero-nails.ts`（WebGL）；配色在 `SHADES`，和 `src/assets/renders/hero*.jpg` 是同一個場景，靜態圖是備援 |
| 時段表的甲片 | `src/assets/nails/`，檔名就是色名，要和 `src/scripts/slot-board.ts` 的 `SHADES` 一致 |

`site.ts` 裡的電話、Email、LINE、Instagram 目前是示範資料，會出現在頁尾與聯絡頁，但只是文字、不能點。換成真的之後，把 `contactIsSample` 改成 `false` 就會變成連結，頁尾聲明 `projectNotice` 也要一起改。沒有的項目填 `null` 就會隱藏。

## 開幕之後

`src/data/locations.ts` 裡中壢首站的 `status` 從 `preparing` 改成 `open`，時段表、預約頁和常見問題就會換成營業中的說法。首頁的中壢首站段落、據點頁和關於頁有寫到「籌備」的句子要另外改。

還沒開幕、也還沒接後端時，時段表只列「開幕後的一週」，用星期幾來挑，不會出現真實日期。

## 串接後端

目前是示範模式：時段是範例資料，表單不會傳送任何內容。複製 `.env.example` 為 `.env`，填入 `PUBLIC_API_BASE_URL` 就會改用後端。規格見 [docs/api.md](docs/api.md)。

## 部署到 GitHub Pages

1. 把專案推到 GitHub repo 的 `main` 分支。
2. repo 的 Settings → Pages，Source 選 **GitHub Actions**。
3. 之後每次推送 `main` 都會自動建置上線。

網址與子路徑會自動帶入，換 repo 名稱或自訂網域都不用改程式。後端網址設在 Settings → Secrets and variables → Actions → Variables 的 `PUBLIC_API_BASE_URL`。

## 字體

建置時會把中文字體裁到只剩網站用到的字（`integrations/subset-fonts.mjs`）。新增文字後重新建置即可，不需要另外處理。

字體定義在 `src/styles/fonts.css`，`src/layouts/Base.astro` 會預先下載同一批檔案，換字體時兩邊要一起改。頁面會等字體備齊才顯示，避免文字先用系統字體再跳換；網速很慢時最多等 1.8 秒。

## 排版規則

- 版面是 12 欄格線，左欄用 `.col-a`，右欄用 `.col-b`（一律從第 7 欄開始）。區塊開頭用 `SectionHead`。
- 字級只有七階，定義在 `src/styles/global.css`：hero、title、heading、sub、lead、base、sm。
- 標題不加標點，要停頓就換行，分段寫成陣列交給 `Lines`。
- 內文只會在詞與詞之間換行，詞界由 `src/middleware.ts` 自動標記，寫文案時不用處理。
