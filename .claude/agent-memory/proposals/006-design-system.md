# 提案 006：設計系統規格（design）
狀態：待審　原則：沿用現有 ink／paper／line／brand／up／down 語彙，只「補齊」不「推翻」；舊 class 全部保留、內部改指向新 token，所以可逐步替換。

## 1. 色彩（tailwind.config.ts 的 colors）
背景層次（由後到前）：
- `canvas` #eef1f5（= 現 paper，頁面底）→ `surface` #ffffff（卡片）→ `sunken` #f5f7fa（卡內嵌入區，取代 bg-paper 內嵌用法）→ `overlay` #ffffff＋shadow-pop（選單、彈窗）。
文字：`ink` #0f1b2d（主）、`ink-soft` #4a5568（次）、`ink-mute` #5f6b7d（輔助，原 faint #8794a6 對白底僅 3:1，改此值達 5.2:1）；`ink-faint` 保留給「停用／占位」。
邊線：`line` #d3dae4（一般）、`line-strong` #b9c3d1（輸入框、表格外框）、`line-soft` #e6ebf2（表格列分隔）。
品牌：`brand` #1d4e89、`brand-dark` #143a68、`brand-soft` #e8eff8（選中底、資訊底）、`brand-deep` #0a1628（開場與登入深色底，與動畫一致）。
市場語意（固定，不得拿來裝飾）：`up` #d63a3a、`up-soft` #fdecec、`up-ink` #a92727（小字用，對比 ≥4.5）；`down` #168a5c、`down-soft` #e6f5ee、`down-ink` #0f6a45；平盤 `flat` #5f6b7d。
狀態色（與漲跌分離，避免「紅＝錯誤＝上漲」混淆）：
- 警示 `warn` #b45309／`warn-soft` #fff7e6／`warn-line` #f1d9a3（取代全站 amber-50／100／700／800 混用）。
- 錯誤 `danger` 沿用 stamp #b8412f／`danger-soft` #fdf0ed；成功 `ok` 用 down-ink；資訊 `info` 用 brand／brand-soft。
色盲輔助規則：紅綠之外一定要有第二線索——數字前 ▲／▼、徽章帶符號、熱力圖格內顯示 ＋／－；K 線維持紅綠但可在設定提供「藍橘」選項（第二階段後再議，需使用者決定）。

## 2. 字體與字級（tailwind fontSize，單位 rem，因 html 已是 113% 縮放）
分工：襯線 Noto Serif TC 只用於「頁面標題 h1、卡片標題 h2、品牌名」；內文、標籤、按鈕、表格一律 Noto Sans TC；數字：表格與小字用 IBM Plex Mono（`.num`）；大尺寸報價改用 Noto Sans TC 的 `tabular-nums`＋字重 600（Plex Mono 在 36px 以上太像程式碼）。
中英數混排：內文 letter-spacing .02em 保留；`.num` 與英文縮寫（EPS、MACD）用 letter-spacing 0；全形標點由 FullwidthPunct 補強，文案原稿也改全形（避免閃爍）。
| token（class） | 尺寸／行高 | 字重 | 用途 |
|---|---|---|---|
| `text-display` | 2.25rem／1.1 | 600 | 報價大數字（手機 2rem） |
| `text-h1` | 1.75rem／1.25 | 700 襯線 | 頁標題（手機 1.5rem） |
| `text-h2` | 1.25rem／1.35 | 700 襯線 | 卡片標題 |
| `text-h3` | 1rem／1.4 | 600 無襯線 | 區塊小標、表頭 |
| `text-body` | 0.9375rem／1.7 | 400 | 內文（取代 text-[15px]、text-sm 內文） |
| `text-body-sm` | 0.8125rem／1.6 | 400 | 說明、表格內容（取代 text-[13px]） |
| `text-caption` | 0.75rem／1.5 | 400／500 | 資料日、註記（下限，不得再小；取代 text-[11px]、[10px]） |
| `text-num-lg` | 1.5rem／1.2 | 500 mono | 卡內重點數字 |
- 實作方式：tailwind.config.ts 的 `theme.extend.fontSize` 以 `[size, { lineHeight, fontWeight }]` 定義；舊 text-xs／sm 不動，新程式碼才用新名。
- 小於 12px 的文字全部禁止；標籤（資／推）改 0.75rem。

## 3. 間距、圓角、陰影
- 間距尺度（4px 基準）：4／8／12／16／24／32／48。規則：卡片內距手機 16、≥md 20；卡片間距 16（手機）／24；區塊間距 24／32；頁面左右 16（手機）／24（平板）。Tailwind 已有，只需規定「只用 1、2、3、4、6、8、12」。
- 圓角：`rounded-sm` 6px（chip、標籤）、`rounded-md` 8px（按鈕、輸入框）、`rounded-lg` 12px（卡片）、`rounded-xl` 16px（彈窗、登入卡）、`rounded-full`（膠囊、頭像）。現況 rounded-md 88 處、rounded 33 處：把裸 `rounded` 統一成 sm。
- 陰影（tailwind boxShadow）：`shadow-card` 0 1px 2px rgba(15,27,45,.05)，0 1px 1px rgba(15,27,45,.03)；`shadow-raised` 0 4px 12px rgba(15,27,45,.08)（懸停、主卡）；`shadow-pop` 0 12px 32px rgba(15,27,45,.16)（選單、彈窗）。卡片 = 邊線＋shadow-card，嵌入區 = sunken 無邊線無陰影。

## 4. 元件規範（globals.css 的 @layer components）
- 按鈕：高度手機 44、桌機 40（`min-h-11 md:min-h-10`）；`.btn-primary`（brand 實心）、`.btn-secondary`（brand-soft 底＋brand 字，新增）、`.btn-ghost`（白底細邊，保留）、`.btn-danger`（新增）、`.btn-icon`（44×44 方形，字級／登出／分享用）。狀態：hover 加深 4%、`active:scale-[.98]`、disabled opacity .5＋not-allowed、`busy` 顯示 16px 轉圈。聚焦環：2px brand＋2px 白色內距（`ring-2 ring-brand ring-offset-2`）。
- 輸入框 `.input`：高 44、邊 line-strong、聚焦 brand 邊＋`ring-brand/20`、錯誤 `.input-error`（danger 邊＋下方 caption 說明）、占位字 ink-mute。
- 卡片：`.card`（surface＋line＋shadow-card＋rounded-lg）、`.card-pad`（p-4 md:p-5）、`.card-head`（標題列：h2 左、動作右、下方 caption 資料日）、`.card-inset`（sunken，嵌入）。保留 `.card` 名稱，只加陰影，全站一次生效。
- 表格 `.table`：表頭 caption 大寫感、ink-mute、sunken 底、sticky；列高 44、列分隔 line-soft、斑馬不用；數字欄右對齊且 `.num`；手機橫向捲動容器 `.table-scroll` 右緣加漸層與「可左右滑」提示。
- 標籤 chip：`.chip`（rounded-sm、px-2、py-0.5、caption 字、500）；變體 `.chip-up／down／flat／warn／info／neutral`（soft 底＋ink 色字＋符號 ▲▼）；`.chip-warn` 取代「尚未更新」膠囊。
- 分頁列 `.tabs`：高 44；項目 px-3；作用中 brand 字＋2px 底線；右緣漸層；`role=tablist`；切換後自動捲到作用中項。切換鈕群（5日／10日…）用 `.segmented`（等寬、brand 實心選中）。
- 提示框 `.alert`（左 3px 色條＋圖示＋標題＋內文）：`.alert-info／warn／danger／ok`，取代 bg-amber-50／bg-red-50／bg-blue-50 散寫。長提醒用 `<details>` 預設收合。

## 5. 載入／空／錯誤（統一）
- 載入：`.skeleton`（sunken 底、`animate-shimmer` 1.4s 線性掃光，reduced-motion 時停止），子類 `.sk-line`（高 12px）、`.sk-title`、`.sk-chart`（固定 aspect 與高度）、`.sk-card`。元件 `<CardSkeleton variant="chart|list|stats" />` 一個到處用。取代 23 處 animate-pulse 與 13 處「載入中…」；超過 8 秒才加一行「資料較多，請稍候」。
- 空狀態 `.empty`：置中、灰圖示 32px、標題 h3、一行說明、可選主按鈕（例：自選股「搜尋股票」）。
- 錯誤：`.alert-danger`＋「重試」按鈕；資料「尚未更新」＝`.chip-warn` 放在卡片標題列右側，且卡片內容保留最近一筆（淡化 70%），不是整卡空白。
- 全頁錯誤（網路中斷）：置中 `.empty` 加「重新整理」。

## 6. 動態規範
- 時長：微互動 120ms、元件進出 200ms、頁面／開場 320～480ms；開場總長 ≤1.6s。
- 緩動：`ease-out` cubic-bezier(.2,.8,.2,1) 進場；`ease-in-out` .4,0,.2,1 位移；退場 `ease-in` 較短。tailwind `transitionTimingFunction: { out: ..., inout: ... }`、`transitionDuration: { 120, 200, 320 }`。
- 效果：卡片進場 `fade-up`（透明度＋8px，錯開 40ms，最多 6 張）；分頁內容切換 `fade` 150ms；按鈕按下縮放 .98；數字更新不做跳動動畫（避免干擾判讀）。
- 一律尊重 prefers-reduced-motion（現已有全域關閉，保留）。

## 7. 如何相容與逐步替換
1. 第一步只「新增」token 與 class，不刪舊的；`.card`／`.btn`／`.input`／`.label` 內部改用新 token，全站自動生效（陰影、44px 高度、對比）。
2. 舊 `text-[13px]`、`text-[15px]` 以全域搜尋替換為 `text-body-sm`／`text-body`（機械式、可分批、每批截圖比對）。
3. `text-ink-faint` 作為輔助字改為 `text-ink-mute`（先改 `.label`，再 grep 其他處）。
4. amber／red-50／blue-50 散寫改成 `.alert-*`／`.chip-*`，按檔案分批。
5. 不引入新套件、不新增字體檔；僅新增 CSS 與少量共用元件（CardSkeleton、EmptyState、Alert、Tabs）。
## 待決定
- 大報價改無襯線非等寬（建議是）；是否提供「藍橘」色盲配色選項；導覽是否改底部分頁列。
