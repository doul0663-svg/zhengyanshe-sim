# tokens-v2（交給工程；概念稿 mock-home-v2/index.html；2026 11/15）
原則：沿用既有變數名稱，只換數值；新增名稱標「新」。顏色一律 `r g b`（現有格式）。

## 字型（皆已載入於 app/layout.tsx）
sans＝Noto Sans TC 400／500／700；serif＝Noto Serif TC 600／700（標題、今日盤勢句、標誌）；mono＝IBM Plex Mono 400／500／600（所有價格、代號、日期、百分比，tabular-nums）。

## 字級（rem，html 113%）
display 數字 3.75（手機 2.875）、h1 句 1.625（手機 1.0625，serif）、h2 1.1875 serif、body 0.9375、body-sm 0.8125、caption 0.75（下限 12px）、num 0.9375 mono。

## 圓角／陰影／邊線／間距
圓角：卡片與按鈕 2px（新 --r-sm）、徽章 2px、輸入框 4px；不再使用 rounded-xl／2xl。
陰影：全部取消（card／raised 設為 none）；只留彈出層 pop。
邊線：墨線 1px rgb(--ink)（新 --rule-ink，區塊頂線）；細線 1px --hair（列分隔）；--rule 用於頁籤底線、輸入框；報頭下緣 3px double 琥珀。
間距：4／8／12／16／24／40；區塊之間 24、欄間 40、列內 9 上下；卡片內距只在「可點物件」用 16。

## 色票（淺色／深夜）
ink 22 28 40／232 232 226；soft 70 78 92／184 188 194；mute 98 106 118／150 158 168（對 paper ≥4.5:1）
paper 245 242 235／12 19 30；surface 251 249 244／17 26 40；sunken 238 234 225／14 22 35
rule（新）200 194 180／58 70 90；hair（新，取代 line-soft）224 219 207／34 45 62
up 200 42 42／240 96 96；up-ink 160 32 32／255 142 142；down 18 128 84／52 190 135；down-ink 12 98 64／112 222 172
brand 24 62 112／120 170 235；deep（新，報頭）11 24 44／6 12 22；amber（新，細線與 20 日線）158 104 20／224 170 80
up-soft／down-soft 保留給「持倉損益底色」等少數處，排行與徽章不再使用。

## 元件規格
- 卡片 .card：無底色差、無陰影、無框；改為頂線 1px ink＋上內距 12。可點物件才用 border hair＋2px 圓角。
- 表格／排行列：高 36～40、底線 hair、代號 mono 12px mute、價 mono、漲跌「▲ 7.01%」文字色（up-ink／down-ink），不用底色。
- 分段鈕 .segmented／.tabs：文字頁籤，間距 20，選中 700＋底線 2px ink；高度觸控 ≥44（用 padding 補）。
- 徽章 .chip：邊線 1px＋文字色，2px 圓角，無填色；狀態色（warn／danger）不變。
- 按鈕：primary＝填 brand 白字 2px 圓角高 44；secondary＝1px ink 邊線；連結＝brand 文字無箭頭符號。
- 報頭：高 56（手機 48）、底色 deep、導覽作用中＝白字＋2px 琥珀底線；手機底列同色，作用中頂線 3px 琥珀，文字無圖示。

## 影響的現有檔案（apps/web）
- tailwind.config.ts（字級、陰影、新色 rule／hair／deep／amber）
- src/app/globals.css（:root 與深夜變數；.card／.btn*／.chip*／.segmented／.tabs／.table 全改）
- src/app/layout.tsx（字型不用動）；src/app/(app)/layout.tsx
- src/components/Header.tsx、BrandMark.tsx、PriceDisplay.tsx、ThemeToggle.tsx、MarketHeatmap.tsx、DataCard.tsx、StockCharts／SeriesChart／lib/chartTheme.ts（均線色）
- src/app/(app)/page.tsx、taiex／macro／watchlist（用 segmented 與 rounded）
- 另有約 44 個檔案使用 .card，只要改 CSS 即連動，需逐頁截圖驗收（尤其表格、DataCard、深夜模式）。
