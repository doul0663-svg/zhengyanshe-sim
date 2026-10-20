export default function HelpPage() {
  return (
    <article className="mx-auto max-w-3xl space-y-8 text-sm leading-relaxed">
      <header>
        <h1 className="text-3xl font-bold">說明</h1>
        <p className="mt-2 text-ink-soft">這是看盤與學習用的工具,不是報明牌工具。重點是練習由大到小解讀市場:大盤、產業、個股。</p>
      </header>

      <Section title="這個網站能做什麼">
        <ul className="list-disc space-y-1 pl-5">
          <li><b>總覽</b>:加權指數、自選股(在個股頁標題旁點「☆」加入)、今日漲跌幅與成交金額排行。</li>
          <li><b>總體經濟</b>:台指期、選擇權 PCR、三大法人期貨部位、全市場資金流向熱力圖,以及美股指數與美國重大經濟數據。</li>
          <li><b>新聞</b>:經濟日報、工商時報的最新標題與連結。</li>
          <li><b>個股</b>:報價與五檔、技術面、K 線型態、價格形態、轉折與通道、籌碼面、基本面(含本益比河流圖目標價)、公司概況,以及 AI 分析。</li>
          <li>本站只提供看盤與分析,不提供下單。交易請使用券商的軟體。</li>
        </ul>
      </Section>

      <Section title="資料更新時間">
        <p>以下都是台北時間。收盤後的資料由雲端排程自動更新;官方還沒公布時,系統會在下一個時段再試,所以實際時間可能比表上的稍晚。</p>
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-line text-xs text-ink-faint">
              <th className="py-1.5 font-normal">資料</th>
              <th className="font-normal">更新時間(平日)</th>
              <th className="font-normal">說明</th>
            </tr>
          </thead>
          <tbody className="align-top">
            {[
              ['即時報價', '09:00 – 13:30,約每分鐘(13:31 起再補抓一次最終收盤價)', '由手機上的報價引擎執行,App 開關要是 ON;畫面出現「報價更新延遲」代表引擎暫停,數字可能不是最新。前一天的即時報價在下一個交易日早上 6 點後清除'],
              ['日 K、技術指標、K 線型態、價格形態、訊號', '14:10 起,最晚 17:10(GitHub 排程可能晚數小時)', '公布後立刻計算,包含核心股與全部上市股;形態學與標記由網頁用日 K 即時判斷,日 K 一更新就跟著更新'],
              ['加權指數、熱力圖(漲跌幅)', '14:10 起,最晚 17:10', '總覽的指數與排行、總體經濟頁的熱力圖使用'],
              ['三大法人買賣超、籌碼訊號、熱力圖(法人)', '17:05 起,最晚 19:35', '官方約 16:00 後公布,本平台固定 17:00 後才抓'],
              ['估值(本益比、殖利率、股價淨值比)與目標價', '17:35 起,最晚 19:35', '官方約 17:30 後公布'],
              ['月營收與 EPS', '每月 1 – 15 日 18:35', '公司在每月 10 日前後陸續公布'],
              ['融資融券', '21:35,最晚 22:35', '官方約 21:30 後公布'],
              ['台指期日盤、Put/Call Ratio、法人期貨部位', '15:20、17:20', '期交所收盤後公布'],
              ['台指期夜盤', '週二至週六 06:10', '夜盤到凌晨 5:00 才收盤,所以隔天早上更新'],
              ['美國經濟數據(非農、失業率、CPI、核心 CPI)', '20:40、21:40', '美國勞工統計局 08:30(美東)公布,夏令時間是台北 20:30,冬令時間是 21:30'],
              ['FOMC 利率決策', '02:10、03:10', '聯準會 14:00(美東)公布聲明稿,隔天凌晨更新'],
              ['美股指數(S&P 500、費城半導體、那斯達克、羅素 2000)', '週二至週六 07:10、08:10', '美股收盤後;日期是美國的交易日'],
            ].map(([a, b, c]) => (
              <tr key={a} className="border-b border-line/60">
                <td className="py-2 pr-3 font-medium">{a}</td>
                <td className="pr-3 whitespace-nowrap num">{b}</td>
                <td className="text-ink-soft">{c}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <ul className="list-disc space-y-1 pl-5 text-ink-soft">
          <li>排程由 GitHub Actions 執行,可能延遲數分鐘到數十分鐘,假日與休市日不會更新。</li>
          <li>超過「最晚」的時間官方資料仍沒有,當天就不再更新,管理員會在「系統狀態」頁看到失敗紀錄;畫面會顯示最近一個交易日的資料,並標示資料日期。</li>
          <li>所有技術指標、型態、籌碼與基本面訊號、目標價、熱力圖,都是程式依固定規則計算,沒有使用 AI。</li>
        </ul>
      </Section>

      <Section title="資料來源">
        <p>即時報價來自臺灣證券交易所公開的行情介面,盤中約每分鐘更新一次,可能因來源限流或改版而延遲。畫面出現「報價更新延遲」時,數字可能不是最新。</p>
        <p>其他資料來源:證交所與櫃買中心(日成交、法人、融資融券、本益比)、公開資訊觀測站(月營收)、臺灣期貨交易所(期貨與選擇權)、美國勞工統計局與聯準會(經濟數據)、Yahoo Finance(美股指數,非官方介面,僅供教學參考)。</p>
      </Section>

      <Section title="免責聲明">
        <p>本平台為社團教學用看盤工具,技術指標、型態、目標價均為程式依公開資料計算,AI 分析為依這些資料與公開新聞標題的解讀,可能出錯,皆不構成任何投資建議。</p>
      </Section>
    </article>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card space-y-3 p-5">
      <h2 className="text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Callout({ children }: { children: React.ReactNode }) {
  return <p className="rounded-md bg-amber-50 px-3 py-2 text-amber-900">{children}</p>;
}
