# K 線氣象台：版面與視覺改版提案

日期：2026 12/11　撰寫：設計審查（只做研究與提案，沒有改任何網站程式）
截圖位置：`scratch/design-review/`（檔名格式：`尺寸-頁面.png`，例如 `tablet-us.png`）
截圖尺寸：手機 `phone`（390×844）、平板橫放 `tablet`（1180×820，iPad 橫放）、電腦 `desktop`（1440×900）、深夜模式 `phone-dark`／`tablet-dark`

> 先說明一件事：我截圖的同時，其他小幫手正在修改 `DataCard`、`OilMarket`、`UsMarket`、`AiTab`、首頁等檔案（git 顯示 22 個檔案有未提交的修改）。
> 所以有些問題在截圖時已經「修到一半」：例如 AI 分頁已經改成滿版、首頁左右欄已改成等高。本文件以「截圖當下看到的畫面＋程式碼」為準，並標明哪些已在處理中。

---

## 一、現況總評

**一句話：單張卡片做得細心、紅綠與日期規範一致、深夜模式完整；問題集中在「卡片排在一起時」與「圖表比例」——也就是版面規則還沒有被寫成共用元件，每一頁各自排，所以一到平板與電腦就對不齊。**

做得好的地方（改版時要保留）：
- 深藍＋金線報頭、襯線字標題、紅漲綠跌、▲▼ 符號雙重提示（色弱也看得懂），辨識度高，深夜模式對比足夠（`tablet-dark-home.png`）。
- 每張資料卡都有「資料日」「說明與來源」，免責句一致，符合教學平台的誠實要求。
- 手機底部分頁列、44px 觸控按鈕、字級調整（113%）都已到位。

### 三種尺寸的主要問題

| 尺寸 | 主要問題 | 截圖 |
|---|---|---|
| 手機 390 | ① 個股「技術面」要先滑過約 2,000px 的指標說明才看到 K 線；說明欄只有約 9 個字寬，一行一行斷得很碎。② K 線圖：只顯示 25 根、價格軸帶兩位小數（「46000.00」）佔掉約 1/4 寬度，成交量柱壓到 K 棒下緣。③ 總經頁每張折疊卡的標題被右邊數字擠成 2～3 行，日期與「更新於」又各佔一行，一張「收合」的卡就有 5 行字。④ 月營收表的「2026-10」被折成兩行、年增率和月增率黏在一起。⑤ 排行榜裡「股票名稱」比「代號」還小。 | `phone-chart.png`、`phone-home.png`、`phone-macro.png`、`phone-fund.png` |
| 平板橫 1180 | ① 兩欄卡片對不齊：CPI 與核心 CPI（標題長度、圖例行數不同，圖表上下錯開）、原油「期貨（展開）」旁邊放「現貨（收合）」，改成等高後右邊變成一大塊空白卡。② 卡片數是奇數時最後一張孤零零（FOMC、籌碼面訊號只有一張卡、右半空白）。③ K 線預設只顯示 25 根，一根 K 棒寬約 35px，看起來「被放大、拉扯」，也只看得到約一個月。④ 4 欄的月營收表、3 欄 EPS 表攤滿 1,100px，眼睛要橫跨整個螢幕。⑤ 本機版總經台股熱力圖截圖時只畫出一個產業、字小到看不見（正式站正常，待上線前再確認）。⑥ 深夜模式行事曆的事件標籤是亮白底，很刺眼。 | `tablet-us.png`、`tablet-oil.png`、`tablet-chart.png`、`tablet-fund.png`、`tablet-macro.png` |
| 電腦 1440（正式站） | 內容寬度約 1,296px（`max-w-6xl` × 113% 字級），整體不算太寬；問題和平板相同（K 線只有 25 根、表格攤太開、說明段落一行 60～70 個中文字）。另外正式站確認四件事：① 首頁右欄（排行＋市場觀測）比左邊圖卡長，底部差約 30px；② 原油頁收合的現貨卡旁邊是大片空白；③ **全螢幕圖表被困在頁面中間**：報頭與頁尾都還看得到、左右留灰邊（這就是「全螢幕偏一邊」的原因）；④ **美國頁 9 張圖全部空白**，只剩價格刻度擠在左邊。 | `prod/desktop-home.png`、`prod/desktop-oil.png`、`prod/desktop-fs.png`、`prod/desktop-us.png` |

註：截圖分兩批。
- 本機開發版（含其他小幫手尚未上線的修改）：`scratch/design-review/` 根目錄，手機與平板為主。本機伺服器後來因同時有人改檔而變得很慢、登入頁回傳錯誤，所以電腦版沒有拍到本機版。
- 正式站（https://zhengyanshe-sim.vercel.app，目前社員實際看到的版本）：`scratch/design-review/prod/`，電腦 1440 全部頁面＋全螢幕。手機版在正式站連續登入被擋（可能是短時間登入次數太多），所以手機以本機版為準。
- 我另做了一個截圖程式 `scratch/browser-test/design-shot.mjs`（原 `pages-shot.mjs` 的複本，修正網址含「=」時解析錯誤、會等骨架消失、登入會重試），之後每次改版驗收可以直接用。

另外發現兩個「看起來像設計問題、其實是狀態問題」的地方：
- **個股「報價」分頁在資料載入中時，直接顯示「尚無這檔股票的報價」**（`phone-stock.png`、`tablet-stock.png`）。原因：`stock/[code]/page.tsx` 用 `!quote && !official` 判斷，而 `official` 要等日 K 載完才有值，載入期間就落到「沒有資料」的文字。新手會以為這檔股票壞了。
- **自選股空狀態寫「在上方輸入股票代號」，但輸入框在下方**（`phone-watch.png`、`tablet-watch.png`）。

---

## 二、參考研究重點（原則＋來源）

只取「原則」，不模仿任何產品的外觀或品牌。

### A. 使用者怎麼「看」頁面
1. **人多半是掃描，不是逐字讀；最常見是 F 型（先橫掃頂端、再往下沿左邊掃）與「千層蛋糕型」（只看標題）。** 所以最重要的東西要放在左上與每段的第一行，標題要用最有資訊量的字開頭。
   來源：NN/g〈F-Shaped Pattern of Reading on the Web〉https://www.nngroup.com/articles/f-shaped-pattern-reading-web-content/
   → 套用：個股技術面應該「先圖後文」；卡片標題要短，數字放左側第一眼看得到的位置。
2. **漸進揭露（progressive disclosure）**：常用的放第一層，細節放第二層、點了才出現；層數最好不超過兩層。
   來源：NN/g〈Progressive Disclosure〉https://www.nngroup.com/articles/progressive-disclosure/
   → 套用：指標的「限制」說明、「更新於」時間，放第二層（點開才看）。
3. **留白過多、大圖把相關資訊拆開，會讓使用者要記住上一屏的內容，也容易以為頁面結束了（false floor）。** 相關資訊應該留在同一個畫面內。
   來源：NN/g〈Content Dispersion〉https://www.nngroup.com/articles/content-dispersion/
   → 套用：原油頁「展開卡旁邊一張空白卡」正是這種情況。

### B. 卡片式儀表板（dashboard）
4. **卡片式總覽頁只有在卡片內容「高度一致」時才好用；大小不一的卡片讓使用者難以掃描。** 同類內容要長得一樣，只有刻意要強調的才做大卡。
   來源：Baymard Institute〈Cards Dashboard Layout〉https://baymard.com/blog/cards-dashboard-layout
   → 套用：同一排的兩張卡要「同一種卡型」（都展開或都收合），並且標題、重點數字、圖表三段對齊。
5. **儀表板應以位置與長度表現數量、用顏色當第二線索，並在一個畫面內完成「一眼看懂」。**
   來源：NN/g〈Dashboards: Making Charts and Graphs Easier to Understand〉https://www.nngroup.com/articles/dashboards-preattentive/
   → 套用：保持紅綠＋▲▼雙重提示（已做到）；兩條差距很大的線（千張大戶 84% 與散戶 6%）不要塞進同一個 0～100 的座標，會變成兩條平線。
6. **對齊到共用的版面格線、卡片之間固定間距、每張卡內部的元件放在固定位置，是「看起來整齊」的主要來源。**
   來源：Salt Design System〈Analytical dashboard〉https://www.saltdesignsystem.com/salt/patterns/analytical-dashboard
   → 套用：用 CSS 子格線（subgrid）讓同排卡片的「標題列／數字列／圖表列」自動等高。子格線自 2023 年 9 月起所有主流瀏覽器都支援（MDN〈Subgrid〉https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_grid_layout/Subgrid）。

### C. 表格
7. **大表格要固定表頭與第一欄、用淡分隔線幫助橫向追蹤同一列；第一欄要是好讀的識別（例如日期）。**
   來源：NN/g〈Data Tables〉https://www.nngroup.com/articles/data-tables/
8. **手機上的表格：欄寬要讓人不用放大就讀得到；數字型表格可以多放幾欄；有橫向捲動時要明確提示；可以讓使用者自己選要看的欄位。**
   來源：NN/g〈Mobile Tables〉https://www.nngroup.com/articles/mobile-tables/
   → 套用：月營收表在手機改成 3 欄（月份、營收、年增率），月增率放第二層或改小字附在營收下方。

### D. 行長、字距與觸控
9. **一行太長，眼睛換行時找不到下一行開頭；WCAG 1.4.8 建議英文不超過 80 字元，中日韓文字不超過 40 字。** Baymard 的一般建議是 50～75 字元。
   來源：W3C WCAG 2.2 Understanding 1.4.8 https://www.w3.org/WAI/WCAG22/Understanding/visual-presentation.html；Baymard〈Line Length Readability〉https://baymard.com/blog/line-length-readability
   → 套用：說明段落（含頁尾註解）寬度上限約 40～45 個中文字（約 `max-w-[42em]`）。目前平板上的註解一行約 70 字。
10. **中文排版：行距要一致；中文字是正方形、緊密排列。W3C《中文排版需求》不訂死行長數字，要求依版面先決定行長與行距並保持一致。**
    來源：W3C〈Requirements for Chinese Text Layout（clreq）〉https://www.w3.org/TR/clreq/
    → 套用：現有內文行高 1.7、字距 0.02em 已合理，保留；問題在「欄太窄（手機指標說明欄 9 字）」和「欄太寬（平板註解 70 字）」兩頭。
11. **觸控目標：Apple 建議至少 44×44 pt；WCAG 2.2 AA 最低 24×24 CSS px（或間距夠大）。**
    來源：Apple HIG（Layout／Buttons）https://developer.apple.com/design/human-interface-guidelines/layout ；W3C WCAG 2.2 Understanding 2.5.8 https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html
    → 套用：現有 `.btn`、`.tab` 已是 44px。圖表右上角「⛶ 全螢幕」約 26px 高、熱力圖的「+／-」偏小，可放大到 36～44px。

### E. 依「可用寬度」而不是「裝置種類」排版
12. **Android／Material 的視窗尺寸分級：小於 600dp（compact，單欄）、600～840（medium）、840～1200（expanded，可放兩個窗格）、1200 以上（large）。官方提醒：要看視窗實際寬度，不要寫「是不是平板」的判斷。**
    來源：Android Developers〈Use window size classes〉https://developer.android.com/develop/adaptive-apps/guides/use-window-size-classes
    → 套用：iPad 橫放 1180 屬於 expanded（兩欄合理）；iPad 直放 820 是 medium（目前單欄＋底部分頁列，合理）。本站的 `lg`（1024px）正好在 expanded 範圍內，斷點不需要大改。

### F. 圖表比例（為什麼 K 線看起來「被拉長」）
13. **折線圖的長寬比會改變人對「漲跌陡不陡」的判讀；經典做法是讓線段平均斜率接近 45°（banking to 45°），後續研究顯示略平一點更好。** 也就是：同一份資料，圖太高會讓波動看起來誇張，圖太寬太扁會讓波動看起來很小。
    來源：Heer & Agrawala〈Multi-Scale Banking to 45 Degrees〉https://idl.uw.edu/papers/banking ；歐盟資料視覺化指南〈Line chart aspect ratios〉https://data.europa.eu/apps/data-visualisation-guide/line-chart-aspect-ratios
    → 套用：K 線圖的高度應該跟著寬度走（寬高比約 4:3～16:9），可視 K 棒數量也應該跟著寬度走，而不是固定 25 根。

### G. 金融產品的常見資訊架構（只取結構，不取外觀）
14. **個股頁以「分頁群組」切分（走勢／技術／籌碼／財務／新聞），技術頁先圖表、再指標數值**：台灣主流股市入口網的個股頁就是一排分頁（走勢圖、技術分析、籌碼、財務、新聞…），技術分析頁以圖為主體。
    來源：Yahoo 股市個股頁導覽（例：https://tw.stock.yahoo.com/quote/WTX&/streamgraph）
    → 套用：本站已做「兩層分頁」，方向正確；技術面分頁應改成圖在上、說明在下。
15. **專業看盤工具的儀表板以「同樣外框、可調大小的小工具（widget）」排成格狀，表格有「精簡模式」**。重點是：每個小工具的外框、標題列、內距一致，內容才可以自由組合。
    來源：Koyfin Help〈My Dashboards〉https://koyfin.com/help/mydashboards-myd ；〈v3.90 Compact Table〉https://www.koyfin.com/help/release-notes/v3-90-compact-table/amp/
    → 套用：本站不做拖拉，但應該把「卡片外框＋標題列＋數字列＋圖表區＋說明列」做成固定結構的元件。
16. **行動版看盤普遍提供「全螢幕」與「橫放」模式**：圖表在手機直放時空間有限，進階看圖交給全螢幕／橫向。
    來源：TradingView 部落格（新增橫向模式）https://tradingview.com/blog/en/you-ve-improved-our-mobile-apps-25189 ；〈Mobile app development〉（圖表依裝置與尺寸調整、隱藏元素）https://www.tradingview.com/charting-library-docs/latest/mobile_specifics/

---

## 三、問題清單（依嚴重度排序）

嚴重度：🔴 高（影響理解或看起來像壞掉）／🟠 中（明顯不整齊、多花力氣）／🟢 低（細節）
工作量：S＝半天內、M＝1～2 天、L＝3 天以上

> 名詞小辭典（只解釋一次）
> - **斷點（breakpoint）**：畫面寬度到某個數值時換一種排法。本站用 Tailwind 的 `sm` 640、`md` 768、`lg` 1024、`xl` 1280（單位 px）。
> - **格線／兩欄格（grid）**：把畫面分成幾欄，卡片照欄排。
> - **子格線（subgrid）**：讓「卡片裡面的列」也對齊到外面的格線，於是同一排兩張卡的標題、數字、圖表會自動切齊。
> - **孤兒卡（orphan）**：兩欄排列時，最後一排只剩一張卡、旁邊空著。
> - **可視 K 棒數**：圖表一打開時畫面上看到幾根 K 線。
> - **層級（hierarchy）**：用字的大小、粗細、顏色，讓人一眼知道「先看哪個、再看哪個」。

### 1 🔴 K 線圖比例：預設只看 25 根、高度與寬度無關
- **問題**：`lib/chartConfig.ts` 的 `DEFAULT_VISIBLE_BARS = 25` 對所有寬度都一樣。平板／電腦主圖寬約 950px，每根 K 棒約 35px 粗，只看到約 5 週；手機 300px 高、約 300px 寬的繪圖區也只有 25 根。主圖高度固定 500px（`StockCharts.tsx` 的 `HEIGHT.price`），手機另用 300px。價格軸固定顯示兩位小數（加權指數「46000.00」），手機上光價格軸就吃掉約 70px。成交量柱（`scaleMargins top 0.82`）和 K 棒下方有重疊（`phone-chart.png`）。
- **影響**：看起來「被放大、被拉長」，波動被誇大（原則 13）；新手只看到一個月，看不出趨勢；手機繪圖區被價格軸吃掉。
- **頁面／尺寸**：首頁、加權指數、個股報價／技術面、總經的期貨與美股 K 線；三種尺寸都有，平板與電腦最明顯（`tablet-chart.png`、`tablet-taiex.png`、`tablet-us.png`）。
- **建議做法**：
  1. 可視 K 棒改由寬度算：`bars = clamp(round(繪圖區寬 ÷ 目標間距), 40, 150)`，目標間距手機 5px、平板以上 7px。結果大約是：手機 50～60 根（約 3 個月）、平板 130 根、電腦 150 根。`MIN_SPACING／MAX_SPACING` 維持。
  2. 主圖高度跟寬度走：`高度 = clamp(寬 × 0.62, 260, 520)`（手機約 240～260、平板約 520），副圖（MACD/KD/RSI）`clamp(寬 × 0.2, 120, 190)`。這樣在不同尺寸上「波動看起來的陡度」一致。
  3. 價格軸格式依商品：指數與 100 元以上股票軸上用整數（`priceFormat: { precision: 0, minMove: 1 }`），右側最新價標籤仍顯示完整小數。
  4. 成交量：手機時 `scaleMargins` 改 `top: 0.85`、主圖 `bottom: 0.2`，或在手機版把成交量移到獨立副圖。
- **涉及檔案**：`apps/web/src/lib/chartConfig.ts`、`components/StockCharts.tsx`、`components/SeriesChart.tsx`、`lib/chartConfig.ts` 的 `phonePriceHeight`（其他小幫手剛加的，可併入新的「依寬度算高度」）。
- **工作量**：M。風險：使用者已習慣的縮放手感要保留（只改「預設」，不改縮放上下限）。

### 2 🔴 兩欄卡片對不齊、混放展開與收合卡
- **問題**：
  - 美國經濟數據（`tablet-us.png`）：CPI 與核心 CPI 同排，核心 CPI 標題較長、圖例「核心 CPI 年增率（不含食品與能源）」折成兩行，圖表整個往下錯開；兩張卡的底線也不同。
  - 原油（`tablet-oil.png`）：「WTI 期貨（展開、有圖）」旁邊是「WTI 現貨（收合、只有一行）」。截圖當下已改成等高（`items-start` 被拿掉），結果右邊變成約 400px 高的空白卡——比原來更怪。
  - 黃金（`tablet-gold.png`）：左卡有「說明與來源」、右卡沒有，卡片內容底部不齊。
  - 首頁：正式站右欄比左卡長約 30px（`prod/desktop-home.png`）；本機版已改成等高（`tablet-home.png`，其他小幫手的修改），做法是「右欄最後一張卡撐滿」，若排行載入失敗或資料列變少，空白會集中在「市場觀測」卡裡。更穩的做法是讓左邊圖表高度吃掉差額（左卡用 `flex flex-col`，圖表區 `flex-1`），右欄維持自然高度。
- **影響**：使用者以為兩張卡的資料不同步、或頁面壞掉（原則 4、6）；空白卡造成「頁面結束了」的錯覺（原則 3）。
- **頁面／尺寸**：總經四個分頁、首頁、籌碼面（當沖與借券、融資融券），`lg`（≥1024）以上。
- **建議做法**（三條規則，寫進共用元件）：
  1. **同排同型**：同一個兩欄格裡只放同一種卡型。「收合式摘要卡」（只有標題＋數字）不要和「展開式圖卡」並排——收合卡改成整排的「清單列」（像債券殖利率那樣兩欄小卡，或一欄清單）。原油頁：期貨兩張圖卡一排，現貨與基差放下面一排摘要列。
  2. **卡片固定結構＋子格線對齊**：把 `DataCard` 改成固定 4 段：標題列（標題最多 1 行，太長用 `line-clamp-1`＋完整標題放 `title`）→ 重點數字列 → 圖表（固定高度）→ 說明列（一律存在，沒有說明也保留空的一列）。外層格線用 Tailwind 3.4 的子格線：
     `grid lg:grid-cols-2 gap-3` 的每張卡加 `lg:grid lg:grid-rows-subgrid lg:row-span-4`，同排兩張卡的 4 段會自動等高（Safari 16+、Chrome 117+ 支援，iPad 沒問題）。不支援時退回一般排列，不會壞。
  3. **圖例不折行**：圖例（legend）與卡片標題重複時就不顯示（`SeriesChart` 加 `hideLegendIfSingle`），只有多條線時才顯示；圖例一律單行、可橫捲。
- **涉及檔案**：`components/DataCard.tsx`、`components/SeriesChart.tsx`、`components/UsMarket.tsx`、`OilMarket.tsx`、`GoldMarket.tsx`、`TreasurySection.tsx`、`ShortPressureCard.tsx`、`MarketMarginCard.tsx`、`app/(app)/page.tsx`。
- **工作量**：M（`DataCard`＋`SeriesChart` 改一次，其他檔案多半只是換 class）。

### 3 🔴 手機技術面：圖表被 6 張長說明擠到第 2,000px 之後
- **問題**：`phone-chart.png`：「各指標目前狀態」6 張卡在上，每張左欄放指標名、右欄只有約 9 個中文字寬，「限制」說明又再一段，K 線圖在約 2,000px 之後才出現。平板（`tablet-chart.png`）也是先說明、後圖表，圖表在第一屏之外。
- **影響**：使用者點「圖表」卻先看到一大段文字（違反原則 1、2）；9 字寬的欄讀起來很碎（原則 9）。
- **建議做法**：
  1. 順序改成「K 線圖 → 一列狀態標籤 → 指標說明」。加權指數頁已經有很好的「指標狀態：偏空 1 偏多・4 偏空・1 中性＋各指標小標籤」一列（`tablet-taiex.png`），直接沿用到個股技術面。
  2. 指標說明在手機改成上下排（指標名＋偏多／偏空標籤在上、說明在下，佔滿寬度），「限制」收進「看限制」的展開鈕。
- **涉及檔案**：`components/StatusPanel.tsx`、`app/(app)/stock/[code]/page.tsx`（TechTab）、`components/SignalCards.tsx`。
- **工作量**：S～M。

### 4 🔴 載入中被顯示成「沒有資料」
- **問題**：個股「報價」分頁在日 K 尚未載入時就顯示「尚無這檔股票的報價」，報價大數字顯示成兩條灰線（`phone-stock.png`、`tablet-stock.png`）。同一頁等資料載完後是正常的（`tablet-dark-stock.png`），所以這是「載入中」被當成「沒資料」。網路慢（學校 Wi-Fi、行動網路）時社員就會看到。
- **影響**：新手會以為這檔股票壞了、或網站沒資料。
- **建議做法**：`chart.loading` 期間顯示骨架（`.sk-chart`＋`.sk-card`），只有「載入完成且真的沒有」才顯示空狀態文字。順帶：全站檢查「載入中／沒資料／載入失敗」三種狀態是否分開。
- **涉及檔案**：`app/(app)/stock/[code]/page.tsx`（約第 284 行的判斷）。
- **工作量**：S。

### 4-2 🔴 圖表偶爾整張空白（只剩刻度擠在左邊）
- **問題**：正式站電腦版美國頁 9 張圖全部空白（`prod/desktop-us.png`）；本機深夜模式原油頁兩張期貨圖也一樣（`tablet-dark-oil.png`）。同一頁在其他次截圖是正常的（`tablet-us.png`），所以是「偶發」。症狀是繪圖區寬度變成接近 0：刻度跑到左邊、K 棒不見。
- **推測原因**（需要工程確認）：`SeriesChart` 用 `autoSize` 加上 `lockVisibleTimeRangeOnResize`、`fixLeftEdge/fixRightEdge`；如果圖表建立的那一刻容器寬度是 0（例如卡片正在淡入、兩欄格線還沒算好），之後放大時可視範圍被鎖在錯的狀態。
- **影響**：使用者看到空白圖，會以為資料壞了。這是本次發現最「像壞掉」的問題。
- **建議做法**：建立圖表前先確認容器寬度 > 0（否則等下一次 ResizeObserver）；寬度從 0 變成正常時重新套用預設可視範圍（`defaultRange`）。用 `design-shot.mjs` 連拍 5 次美國頁確認不再出現。
- **涉及檔案**：`components/SeriesChart.tsx`、`components/StockCharts.tsx`、`lib/chartConfig.ts`。工作量：S～M。

### 5 🟠 孤兒卡與寬度浪費
- **問題**：兩欄格的卡片是奇數時，最後一張只佔左半（美國 FOMC：`tablet-us.png`；籌碼面訊號只有一張卡：`tablet-chips.png`；基本面訊號 3 張：`tablet-fund.png`）。
- **建議做法**：在共用格線加一條規則：「奇數張時最後一張跨兩欄」：`lg:[&>*:last-child:nth-child(odd)]:col-span-2`；訊號卡只有 1 張時直接用單欄全寬。跨兩欄的圖卡圖表高度不要跟著變高（用規則 1 的寬度算高度時設上限）。
- **涉及檔案**：`UsMarket.tsx`、`SignalCards.tsx`，或一次做成共用 `CardGrid` 元件。
- **工作量**：S。

### 5-2 🟠 AI 分析分頁：左 2/3 有內容、右 1/3 空白
- **問題**：正式站（`prod/desktop-ai.png`）AI 卡只有 `max-w-3xl` 寬，右邊約 400px 空白。本機版已改成滿版（`tablet-ai.png`），但滿版後輸入框寬達 1,090px、三個按鈕縮在左下角，一樣不平衡。
- **建議做法**：`lg` 以上改成兩欄：左欄（約 3/5）放「1 想問什麼 → 2 複製 → 3 打開 AI」三步驟；右欄（約 2/5）放「這次會給 AI 看的資料」摘要（相對大盤、籌碼、基本面的重點數字）與「這是怎麼運作的？」說明，以及你自己最近問過的問題清單（`AiTab` 已有這份資料）。手機維持單欄、步驟在上。
- **涉及檔案**：`components/AiTab.tsx`。工作量：S～M。

### 6 🟠 表格與說明段落在平板／電腦攤太開
- **問題**：月營收 4 欄、最新 EPS 3 欄、黃金漲跌幅 4 欄都撐滿約 1,100px（`tablet-fund.png`、`tablet-gold.png`），數字之間空 250px，眼睛要大幅橫移才知道哪個數字屬於哪個月；頁尾註解與說明段落一行約 70 個中文字（`tablet-cal.png`、`tablet-chips.png`）。
- **影響**：跨列對照容易看錯行（原則 7）；超過 40 字的行不好讀（原則 9）。
- **建議做法**：
  1. 少欄位表格（≤4 欄）限制寬度：`max-w-2xl`，或在 `lg` 以上把「表格」與「圖表」左右並排（月營收：左圖右表）。
  2. 說明段落、註解加一個共用 class `.prose-cap { max-width: 42em }`（約 40 個中文字）。
  3. 表格加淡斑馬紋或 hover 底色（原則 7）。
- **涉及檔案**：`globals.css`（新增 `.prose-cap`、`.table-compact`）、`FundamentalsTab.tsx`、`FundamentalCharts.tsx`、`GoldMarket.tsx`、`ChipsTab.tsx`、`MonthCalendar.tsx`。
- **工作量**：S～M。

### 7 🟠 手機摘要卡太「吵」：標題被擠成多行、日期資訊重複
- **問題**：總經台股頁每張收合卡：標題被右邊的數字擠成 2～3 行；下面「資料日 2026 12/10」「更新於 2026 12/10 23:24」各一行（`phone-macro.png`）。
- **影響**：一張收合卡 5 行字，最重要的數字反而不顯眼；新手分不清「資料日」和「更新於」差在哪。
- **建議做法**：手機上收合卡改成「上：標題（一行）／下：左邊資料日、右邊最新數字與漲跌」兩列；「更新於」只在資料過期時顯示（平常收進「說明與來源」），因為對使用者有意義的是「資料日」。
- **涉及檔案**：`components/DataCard.tsx`（`meta` 與摺疊標題列）。
- **工作量**：S。

### 8 🟠 標題層級不一致（同樣是「卡片標題」有 4～5 種樣子）
- **問題**：`DataCard` 標題是 `text-base`（約 18px），首頁卡片標題 `text-lg`，`.card-head h2` 是 `text-h2`（約 22px），個股報價頁頁名 `text-3xl`、其他分頁 `text-xl`；籌碼面又有「灰底橫條標題（三大法人買賣超・資料日…）」與「卡片內標題」兩種同時出現（`tablet-chips.png`）。個股頁從「報價」切到其他分頁時，頂部名稱區塊從大版換成小版，畫面會跳一下。
- **影響**：使用者用標題大小判斷「這是大段落還是小段落」（原則 1 的千層蛋糕掃描），層級亂就掃不出結構。
- **建議做法**：固定 3 層，做成元件，禁止在頁面裡直接寫字級：
  - 頁標題 `PageHeader`：`text-h1`（襯線）＋小字副標
  - 區段標題 `Section`：`text-h2`（襯線），放在卡片外，右側放資料日
  - 卡片標題 `Card` 內：`text-h3`（襯線，粗體），右側放資料日或切換鈕
  個股頁頂部：所有分頁用同一個精簡版（名稱＋代號＋價格一列），報價分頁的大數字放在報價內容第一張卡裡，就不會跳動。
- **涉及檔案**：新增 `components/ui/PageHeader.tsx`、`Section.tsx`、`Card.tsx`（或擴充 `DataCard`），逐頁替換。
- **工作量**：M（可以分頁逐步換）。

### 9 🟠 手機表格與列表的細節
- **問題**：
  - 月營收表（`phone-fund.png`）：「2026-10」折成兩行；年增率與月增率之間沒有間距；日期格式和全站「2026 12/9」不一致。
  - 首頁排行（`phone-home.png`）：股票名稱（13px）比代號（約 15px 等寬字）還小，層級顛倒。
- **建議做法**：月份寫成「26 10月」或「2026 10月」並 `whitespace-nowrap`；手機只顯示月份／營收／年增率 3 欄，月增率改成營收下方小字或收進展開；數字欄 `pl-3` 以上。排行：名稱 `text-body`、代號 `text-caption text-ink-mute`。
- **涉及檔案**：`FundamentalsTab.tsx`（或 `FundamentalCharts.tsx`）、`app/(app)/page.tsx`（RankPanel）。
- **工作量**：S。

### 10 🟠 籌碼面「大戶與散戶持股比例」兩條線被壓平
- **問題**：千張大戶約 84%、散戶約 6%，畫在同一個 0～100 的座標上，兩條都像水平線（`tablet-chips.png`）。
- **建議做法**：改成上下兩張小圖（各自座標，標明「單位：%」），或改畫「每週變化（百分點）」柱狀圖。
- **涉及檔案**：`components/HoldersCard.tsx`（或 ChipCharts）。
- **工作量**：S。

### 11 🟢 全螢幕圖表
- **問題**：老闆反映「全螢幕看起來偏一邊」。正式站截圖確認（`prod/desktop-fs.png`）：按下全螢幕後，報頭和頁尾都還在，圖表只佔中間約 1,296px，左右是灰邊，所以看起來不置中、也不像全螢幕。原因已被其他小幫手找到並修正中（尚未上線）：頁面淡入動畫留下 `transform`，讓 `position: fixed` 的全螢幕層被困在 `main` 裡（`tailwind.config.ts` 已改 `backwards`，`ChartFrame.tsx` 已加四周內距與 `max-w-7xl` 置中）。
- **還建議**：全螢幕時圖表寬度用滿（不要 `max-w-7xl`，大螢幕置中但兩側留白會又像「偏」）、高度 `calc(100dvh - 標題列)`；手機直放時在標題列加一行「橫放手機看更多 K 棒」的提示（原則 16）；全螢幕時可視 K 棒數依新寬度重算（問題 1）。
- **涉及檔案**：`ChartFrame.tsx`、`StockCharts.tsx`。工作量：S。

### 12 🟢 其他小細節
- 行事曆（`tablet-cal.png`）：沒有事件的日期數字垂直置中、有事件的靠上，同一排數字高低不一 → 數字一律靠左上。
- 自選股空狀態文字「在上方輸入」→ 改「在下方輸入」，或把「加入自選股」移到清單上方（`phone-watch.png`）。
- 圖表右上「⛶ 全螢幕」鈕約 26px 高、熱力圖「＋／－」偏小 → 至少 36px（原則 11）。
- 總經台股熱力圖在本機平板截圖時只畫出一個產業、字小到看不到、左右大片空白（`tablet-macro.png`）；正式站電腦版正常（`prod/desktop-macro.png`）。可能是本機開發中狀態，上線前請在 iPad 橫放再看一次。
- 順帶發現（資料、不是設計）：正式站熱力圖上台積電顯示「▲0.00%」，但個股頁同一天是 2,110 ▼0.47%；華邦電也是「▲0.00%」。請負責資料的小幫手確認熱力圖的昨收來源。
- 數字字型：正式站所有數字（含句子裡的數字、日期）都用等寬字 IBM Plex Mono（`.num`）。表格欄位用等寬很好（對齊），但句子中的數字（例如「收盤 2110.00：站上 0 / 4 條均線」）會變得像程式碼、字距變寬。建議：表格與大數字維持等寬；句子內的數字改用一般字型＋`tabular-nums`。
- 圖例與標題重複（「CPI 年增率 ■ CPI 年增率」）→ 單線圖不顯示圖例（同問題 2-3）。
- 深夜模式行事曆（`tablet-dark-cal.png`）：事件小標籤（★非農、★CPI、「數據」）是亮白底，在深色背景上很刺眼。原因是 `MonthCalendar.tsx` 直接寫了 `bg-slate-100 text-slate-700` 等固定顏色，沒有用設計系統的顏色變數（`bg-sunken`、`text-ink-soft`）。全站還有約 10 處類似的固定色（`AiTab.tsx`、`WatchlistSection.tsx`、個股頁的 `text-amber-500` 星號），建議一次換成變數。
- 深夜模式原油頁（`tablet-dark-oil.png`）：兩張期貨圖只畫出價格軸、而且軸跑到左邊、沒有 K 棒。淺色模式同一頁正常（`tablet-oil.png`）。可能是切換主題時圖表重建、或截圖當下其他小幫手的修改觸發重新編譯；需要在正式站深夜模式實際確認。

---

## 四、建議方案

### 結論先講
**不建議「整個換新外觀」。建議「保留現有識別，把版面規則做成共用元件」的系統性整理，分 3 階段做，每一階段都可以單獨上線、網站全程可用。**

保留的識別（沒有足夠證據需要改）：深藍＋金雙線報頭、襯線字標題、紅漲綠跌＋▲▼、淺色／深夜兩套色、113% 預設字級、全形標點與「2026 12/9」日期格式。
理由：問題幾乎都出在「排列與比例」，不是「顏色與風格」；換外觀會讓社員重新適應、又不能解決對齊問題。研究也指向同一件事——一致的卡片結構與格線才是整齊感的來源（原則 4、6、15）。

### 為什麼需要「系統性」而不是一頁一頁修
目前 17 處自己寫 `grid-cols-2`、5 種卡片標題字級、每張圖自己決定高度。一頁一頁修的結果就是截圖當下看到的狀況：首頁用「最後一張撐滿」、原油用「等高」，各修各的，又產生空白卡。把規則寫進 `CardGrid`／`DataCard`／`StockCharts` 這 3 個元件，之後新頁面自動整齊。

### 第 1 階段：快速修正（約 1～2 天，可分多次上線）
| 項目 | 對應問題 | 工作量 |
|---|---|---|
| 載入中不要顯示「沒有資料」 | 4 | S |
| 修正偶發空白圖表 | 4-2 | S～M |
| 把已修好的全螢幕（其他小幫手的修改）上線並在 iPhone／iPad 實測 | 11 | S |
| K 線可視根數依寬度算（40～150）、價格軸整數 | 1 的 1、3 | S |
| 原油頁：期貨圖卡一排、現貨＋基差摘要改清單列（拿掉空白卡） | 2 | S |
| 奇數卡最後一張跨兩欄 | 5 | S |
| AI 分析分頁改左右兩欄（步驟／資料摘要） | 5-2 | S～M |
| 手機技術面：圖表移到最上面、狀態改成一列標籤 | 3 | S～M |
| 月營收表手機版、排行名稱字級、自選股文案、行事曆數字對齊 | 9、12 | S |
| 說明段落 `.prose-cap` 寬度上限、少欄表格 `max-w-2xl` | 6 | S |

風險：低。每項都是局部修改，可個別回復。

### 第 2 階段：版面元件化（約 3～4 天）
1. `DataCard` 改成固定 4 段結構＋子格線對齊（問題 2）。
2. 新增 `CardGrid`（兩欄、奇數跨欄、同型檢查）取代各檔案自寫的 `grid-cols-2`。
3. `SeriesChart`／`StockCharts` 高度改成依寬度算（`clamp(寬 × 0.62, 260, 520)`），單線圖不顯示圖例。
4. `PageHeader`／`Section`／`Card` 三層標題元件，先換總經、個股兩個最大的頁面（問題 8）。
5. `DataCard` 手機收合列改兩列式，「更新於」移到說明裡（問題 7）。

風險：中。`DataCard` 被很多頁使用，改壞會影響全站 → 做法：新結構用新的屬性（例如 `layout="v2"`）啟用，逐頁切換，每切一頁就用 `design-shot.mjs` 拍三種尺寸比對；舊屬性保留到全部換完再刪。

### 第 3 階段：資訊架構微調（約 3～5 天，依老闆決定）
1. 個股頁頂部統一為精簡列，報價大數字移到報價內容中（不再跳動）。
2. 平板／電腦的「左圖右表」：月營收、三大法人、融資融券在 `lg` 以上改左右並排，減少捲動。
3. 全螢幕模式補「橫放提示」與依新寬度重算 K 棒數（問題 11）。
4. 籌碼持股比例圖改兩張小圖（問題 10）、熱力圖平板尺寸問題（問題 12）。

風險：中。動到使用者熟悉的位置，建議先在社課前讓幹部試用一週。

### 驗收方式（每階段都做）
- 用 `scratch/browser-test/design-shot.mjs` 拍手機／平板／電腦＋深夜模式，檢查：同排卡片頂端與底端相差 ≤ 4px、沒有孤兒卡、K 線一根寬度在 4～10px 之間、段落一行 ≤ 45 個中文字、沒有橫向溢出。
- 實機看一次 iPad 橫放與 iPhone（Safari 的 `100dvh` 與子格線）。

---

## 五、需要老闆決定的事

1. **K 線預設看多久？** 建議手機約 3 個月、平板與電腦約半年（依寬度自動算）。還是希望固定「最近 1 個月」讓新手看得比較清楚？
2. **原油／總經的「收合摘要卡」要不要和「圖卡」分開排？** 建議分開（圖卡兩欄並排、摘要卡整排清單）。這會讓原油頁的順序變成「期貨圖 → 現貨與基差摘要」。
3. **手機「技術面」改成先圖表、後說明？** 建議是。代價：第一眼看不到「綜合來看偏空」那句話，改成圖表下方一列標籤。
4. **「更新於」時間要不要從卡片上拿掉（只在資料過期時顯示）？** 建議拿掉，保留「資料日」。
5. **個股頁頂部要不要統一成精簡列？**（報價分頁不再有大標題，大數字移到第一張卡）
6. **要不要做第 3 階段的「平板左圖右表」？** 會減少捲動，但位置變動較大，需要先讓幹部試用。
7. **第 2 階段的元件化要不要排在其他新功能之前？** 我的建議是要：之後每加一個新頁面都會自動整齊，否則對齊問題會一直回來。

---

附：本次截圖清單
- 本機開發版 `scratch/design-review/`
  - 手機：`phone-home`、`phone-watch`、`phone-cal`、`phone-macro`、`phone-stock`（載入中狀態）、`phone-chart`、`phone-fund`、`phone-ai`
  - 平板：`tablet-home`、`tablet-watch`、`tablet-cal`、`tablet-macro`、`tablet-us`、`tablet-oil`、`tablet-gold`、`tablet-taiex`、`tablet-stock`、`tablet-chart`、`tablet-chips`、`tablet-fund`、`tablet-ai`
  - 平板深夜：`tablet-dark-home`、`tablet-dark-us`、`tablet-dark-oil`、`tablet-dark-stock`、`tablet-dark-chart`、`tablet-dark-fund`、`tablet-dark-ai`、`tablet-dark-cal`
- 正式站 `scratch/design-review/prod/`：`desktop-*`（首頁、自選股、行事曆、總經四分頁、加權指數、個股各分頁、學習、說明、`desktop-fs` 全螢幕）；若之後登入限制解除，同一批次會補上 `phone-*`、`tablet-*`、`phone-dark-*`。
- 已刪除拍壞的截圖（只拍到骨架、登入頁，或因網址解析錯誤而標錯分頁的手機美國／原油／黃金）。
