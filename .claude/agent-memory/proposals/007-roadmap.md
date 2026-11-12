# 提案 007：美編升級實作順序（design）
狀態：待審　原則：每階段一次部署、可單獨回退；每階段前後用同一支截圖腳本（scratch/browser-test/dl-audit.mjs）比對；不動資料與功能邏輯，不碰圖表互動。
建議順序：0 → 1 → 2 → 3 → 4 → 5。每階段約 0.5～1 個工作段。

## 階段 0：先修「錯誤」（最小、立即見效）
- 目標：修掉會讓人看不懂的瑕疵。
- 範圍：基本面目標價三格被切（005 #1）；日期 2026-11-12 殘留（#6）；台指頁大數字對齊（#7）；行事曆按鈕斷行（#15）。
- 檔案：FundamentalsTab.tsx、籌碼／技術面的日期顯示處、taiex/page.tsx、calendar/page.tsx（或 MonthCalendar.tsx）。
- 驗收：截 stock-fund-m、stock-chips-m、taiex-m、calendar-m；390 與 820 都不得有文字重疊或橫向溢出（scrollWidth−innerWidth=0）。
- 風險：低；注意日期函式別影響內部資料鍵。

## 階段 1：全站 token 與基礎元件（一次生效）
- 目標：建立 006 的色彩、字級、陰影、圓角 token；`.card` 加陰影、`.btn` 44px、`.input` 聚焦環、`.label` 對比改善；新增 `.chip-*`、`.alert-*`、`.skeleton`、`.empty`、`.tabs`、`.segmented`（只新增，不替換用法）。
- 檔案：tailwind.config.ts、globals.css（約 100 行新增）。
- 驗收：截 home-m／d、stock-quote-m、stock-tech-t、macro-us-d；比對卡片陰影、按鈕高度、輔助字對比；用 Lighthouse 或 axe 抽查對比。
- 風險：低～中。`.btn` 變高可能擠壞窄處（行事曆、分享鈕）；對策：只對 `.btn` 預設加 min-h，已有 `!py-` 的不受影響，並逐頁掃。回退＝還原兩個檔案。

## 階段 2：第一印象（開場、登入、頁首、載入）
- 目標：開場與登入視覺連貫；頁首手機單列化、觸控 ≥44px；統一載入骨架。
- 範圍：IntroSplash＋globals.css 開場段（深色底與登入一致、可點跳過、總長 ≤1.6s）；login/page.tsx（品牌區＋卡片陰影＋密碼顯示鈕＋送出轉圈＋錯誤 `.alert-danger`）；Header.tsx（001 的瘦身＋導覽可捲動漸層＋按鈕 44px）；新增 CardSkeleton 並替換 layout.tsx 與首頁、總經的骨架。
- 檔案：IntroSplash.tsx、globals.css、login/page.tsx、Header.tsx、TextSizeControl.tsx、(app)/layout.tsx、新檔 components/CardSkeleton.tsx。
- 驗收：截 intro-m（0.4／1.0／1.7 秒）、login-m／d、register-m、login-error-m、loading（慢網路）；舊的與新的並排看；觸控目標用腳本量測 getBoundingClientRect ≥44。
- 風險：中。Header 是全站共用，需檢查每頁；開場動畫要在減少動態時完全不出現。是否採底部導覽列（待使用者決定）若採用，單獨成階段 2b。

## 階段 3：首頁與個股頁
- 目標：資訊層次與字體——大報價改 `text-display`、漲跌加 ▲▼、分頁列漸層與自動捲動、OHLC 去重（001）、卡片標題統一 `.card-head`、輔助字級改 token。
- 範圍：stock/[code]/page.tsx 報價頭部與分頁列、首頁指數卡與自選股空狀態（`.empty`）、技術面徽章加符號、公司概況長提醒收合、基本面卡。
- 檔案：(app)/page.tsx、stock/[code]/page.tsx、OhlcBar.tsx、SignalCards.tsx、TrendTab.tsx、CompanyProfileTab.tsx、FundamentalsTab.tsx、DataCard.tsx（尚未更新改 `.chip-warn`）。
- 驗收：個股頁 7 個分頁 × 手機／平板各截一張＋首頁；K 線手感手動驗（十字線、縮放、全螢幕、最高最低箭頭）不得改變；紅綠＋▲▼ 在灰階截圖下仍可辨。
- 風險：中。報價頭部改字體需確認 113%～150% 文字大小下不換行；每檔分頁各自驗收。

## 階段 4：其他頁（台指、行事曆、總經、說明、反應區、系統狀態）
- 目標：套用 token 與元件：總經控制列（002）、卡片標題列、空／錯誤狀態、說明頁目錄與小標層級、反應區分段選單、表格 `.table-scroll` 捲動提示。
- 檔案：taiex/page.tsx、calendar／MonthCalendar.tsx、macro/page.tsx、TaiwanMarket／UsMarket／OilMarket、help/page.tsx、feedback/page.tsx、admin/status。
- 驗收：每頁手機＋電腦各一張；熱力圖放大與全螢幕手動驗；總經三區切換不跳動。
- 風險：低～中；總經卡片多，分兩批（台股、美國／原油）。

## 階段 5：細節與可近用性收尾
- 目標：動態規範（卡片 fade-up、按鈕按下）、聚焦環、skip link、圖表 aria-label、頁尾對比、標點伺服端全形（#18）、電腦版首頁雙欄（可選）。
- 驗收：鍵盤 Tab 走一遍首頁與個股頁；reduced-motion 開啟時無動畫；axe 掃描無嚴重項；最後三尺寸全頁截圖總檢（與 005 初始截圖比對）。
- 風險：低；雙欄版面屬可選，視前面成果再定。

## 通用規則
- 每階段：先改 → 本機建置通過 → 部署 → 截圖比對 → 通過才進下一階段；測試帳號用完刪除。
- 字級替換採機械式 grep，每批 ≤10 個檔案；不一次改全站。
## 待決定
- 手機導覽改底部分頁列？（影響階段 2）　- 是否提供色盲配色選項？（階段 5 後）　- 品牌深藍是否微調。
