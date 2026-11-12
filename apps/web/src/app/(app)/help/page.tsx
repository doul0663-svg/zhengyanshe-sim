interface Row {
  name: string;
  when: string;
  note: string;
}

const STOCK_ROWS: Row[] = [
  { name: '即時報價', when: '平日 09:00–13:30,約每分鐘;13:31 起再補抓一次最終收盤價', note: '由手機上的報價引擎執行,App 開關要是 ON。畫面出現「報價更新延遲」代表引擎暫停,數字可能不是最新。冷門股沒有人開啟時不會抓即時報價,這時改顯示最近一個交易日的收盤資料。' },
  { name: '日 K、技術指標、型態、訊號', when: '14:10 起,最晚 17:10', note: '公布後立刻計算,包含核心股與全部上市櫃股。排程可能晚數分鐘到數小時。' },
  { name: '加權指數、熱力圖(漲跌幅)', when: '14:10 起,最晚 17:10', note: '首頁的指數與排行、總體經濟頁的熱力圖使用。' },
  { name: '三大法人、籌碼訊號、熱力圖(法人)', when: '17:05 起,最晚 19:35', note: '官方約 16:00 後公布,本站固定 17:00 後才抓。' },
  { name: '估值與目標價', when: '17:35 起,最晚 19:35', note: '本益比、殖利率、股價淨值比,官方約 17:30 後公布。' },
  { name: '融資融券', when: '21:35,最晚 22:35', note: '官方約 21:30 後公布。' },
  { name: '月營收與 EPS', when: '每月 1–15 日 18:35', note: '公司在每月 10 日前後陸續公布。' },
];
const MARKET_ROWS: Row[] = [
  { name: '台指期日盤、Put/Call Ratio、法人期貨部位', when: '15:20、17:20', note: '期交所收盤後公布。' },
  { name: '台指期夜盤', when: '週二至週六 06:10', note: '夜盤到凌晨 5:00 才收盤,所以隔天早上更新。' },
  { name: '美國經濟數據(非農、失業率、CPI)', when: '20:40、21:40', note: '美國 08:30(美東)公布,夏令時間是台北 20:30,冬令時間是 21:30。' },
  { name: 'FOMC 利率決策', when: '02:10、03:10', note: '聯準會 14:00(美東)公布聲明稿,隔天凌晨更新。' },
  { name: '美股指數', when: '週二至週六 07:10、08:10', note: '美股收盤後更新;日期是美國的交易日。' },
  { name: '原油、美國公債殖利率、新台幣匯率', when: '每天早上與晚上各更新數次', note: '期貨與現貨價格、公債殖利率曲線與美元兌新台幣;匯率與油價屬第三方來源,僅供參考。' },
];

export default function HelpPage() {
  return (
    <article className="mx-auto max-w-3xl space-y-6 text-[15px] leading-7">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold">說明</h1>
        <p className="text-ink-soft">這是看盤與學習用的工具,不是報明牌工具。重點是練習由大到小解讀市場:大盤、產業、個股。</p>
        {/* 目錄:點一下跳到該段 */}
        <nav aria-label="說明目錄" className="flex flex-wrap gap-2 pt-1">
          {SECTIONS.map((s) => (
            <a key={s} href={`#${s}`} className="chip-info hover:bg-[#dbe7f5]">
              {s}
            </a>
          ))}
        </nav>
      </header>

      <Section title="這個網站能做什麼">
        <Item name="首頁" text="加權指數、自選股(在個股頁標題旁點「☆」加入,可分類)、今日漲跌幅與成交金額排行。" />
        <Item name="行事曆" text="月曆版的數據行事曆。勾選想看的項目(美國經濟數據、美國大廠財報、台股月營收截止日),月曆上只會出現你勾選的。" />
        <Item name="總體經濟" text="台股(台指期、選擇權、三大法人、外資動向、新台幣匯率、熱力圖)、美股(指數、美國經濟數據、公債殖利率)、原油。" />
        <Item name="個股" text="報價、技術面、型態、價格形態、轉折與通道、籌碼面、基本面(含本益比河流圖)、公司概況與 AI 分析。" />
        <p className="rounded-md bg-paper px-3 py-2 text-ink-soft">本站只提供看盤與分析,不提供下單;交易請使用券商的軟體。</p>
      </Section>

      <Section title="資料更新時間(台北時間)">
        <p className="text-ink-soft">收盤後的資料由雲端排程自動更新;官方還沒公布時,系統會在下一個時段再試,所以實際時間可能比下面寫的稍晚。假日與休市日不更新。</p>
        <Group title="台股" rows={STOCK_ROWS} />
        <Group title="期貨、總體經濟與國際市場" rows={MARKET_ROWS} />
        <ul className="list-disc space-y-1.5 pl-5 text-ink-soft">
          <li>排程由 GitHub Actions 執行,可能延遲數分鐘到數十分鐘。</li>
          <li>超過「最晚」時間官方資料仍沒有,當天就不再更新;畫面會顯示最近一個交易日的資料,並標示資料日期。</li>
          <li>所有技術指標、型態、籌碼與基本面訊號、目標價、熱力圖,都是程式依固定規則計算,沒有使用 AI。</li>
        </ul>
      </Section>

      <Section title="AI 分析">
        <p>AI 分析是把程式算好的數據與公開新聞標題交給 AI 整理成文字解讀:說明這檔相對大盤是強還是弱,依序從技術面、籌碼面看到估值。AI 只負責整理與解讀,不給買賣建議,也可能出錯或遺漏,請對照各分頁的數據。</p>
        <p>一般社員請用「用你自己的 AI」：在 AI 分析分頁按下「複製提示詞」，網站會把這檔最新的資料、分析規則和你的問題整理好，貼到你自己的 Claude、ChatGPT 或 Gemini 就能得到解答，也可以接著追問。站內直接產生分析目前只開放管理員使用。</p>
      </Section>

      <Section title="安裝成手機 APP">
        <p>用手機的 Chrome 開啟本站,點右上角「⋮」選單,選「安裝應用程式」(或「加到主畫面」)。裝好後桌面會有圖示,之後直接點圖示開啟,可以跟著手機橫放或直放。</p>
      </Section>

      <Section title="資料來源">
        <p>即時報價來自臺灣證券交易所公開的行情介面,盤中約每分鐘更新一次,可能因來源限流或改版而延遲。</p>
        <p>其他來源:證交所與櫃買中心(日成交、法人、融資融券、本益比、公司基本資料)、公開資訊觀測站(月營收、年報、財報)、臺灣期貨交易所(期貨與選擇權)、美國勞工統計局、經濟分析局與聯準會(經濟數據日程與數值)、美國財政部(公債殖利率)、美國能源資訊署(原油現貨)。</p>
        <p className="text-ink-soft">非官方來源:Yahoo Finance(美股指數、原油期貨、新台幣匯率)與 Nasdaq 財報日曆(美國大廠財報日期)。這些僅供教學參考,財報日期請以公司公告為準。</p>
      </Section>

      <Section title="免責聲明">
        <p>本平台為社團教學用看盤工具,技術指標、型態、目標價均為程式依公開資料計算,AI 分析為依這些資料與公開新聞標題的解讀,可能出錯,皆不構成任何投資建議。公司概況中的市占率等數字多為公司在年報中的自述,不是第三方統計。</p>
      </Section>
    </article>
  );
}

const SECTIONS = ['這個網站能做什麼', '資料更新時間(台北時間)', 'AI 分析', '安裝成手機 APP', '資料來源', '免責聲明'];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section id={title} className="card scroll-mt-20 space-y-3 p-5 sm:p-6">
      <h2 className="text-xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Item({ name, text }: { name: string; text: string }) {
  return (
    <div>
      <p className="font-bold">{name}</p>
      <p className="text-ink-soft">{text}</p>
    </div>
  );
}

function Group({ title, rows }: { title: string; rows: Row[] }) {
  return (
    <div className="space-y-2">
      <h3 className="text-base font-bold text-brand">{title}</h3>
      <ul className="divide-y divide-line/60 rounded-md border border-line/70">
        {rows.map((r) => (
          <li key={r.name} className="space-y-1 px-4 py-3.5">
            <p className="text-base font-bold">{r.name}</p>
            <p className="num text-[15px] font-medium text-brand">{r.when}</p>
            <p className="text-[15px] leading-7 text-ink-soft">{r.note}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
