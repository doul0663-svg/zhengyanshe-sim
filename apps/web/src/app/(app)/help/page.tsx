export default function HelpPage() {
  return (
    <article className="mx-auto max-w-3xl space-y-8 text-sm leading-relaxed">
      <header>
        <h1 className="text-3xl font-bold">說明</h1>
        <p className="mt-2 text-ink-soft">這是教學工具,不是報明牌工具。重點是練習有紀律地下決定、記錄理由、事後檢討。</p>
      </header>

      <Section title="怎麼下單">
        <ul className="list-disc space-y-1 pl-5">
          <li>在個股頁右側的委託單選擇買進或賣出,輸入股數(最少 1 股,畫面會同時換算成張數)。</li>
          <li>市價單以最新成交價成交;限價單需符合升降單位,且落在漲跌停範圍內(±10%)。</li>
          <li>買進需現金足夠(含手續費),賣出需持股足夠,不可放空。</li>
          <li><strong>交易理由選填。</strong>可以下單時寫,也可以之後到「委託紀錄」補寫或修改。建議寫下依據、預期,以及什麼情況下會認錯。</li>
          <li>委託當日有效,13:30 收盤仍未成交就失效。非交易時間送出的委託,會保留到下一個交易日 09:00 開始撮合。</li>
        </ul>
      </Section>

      <Section title="撮合規則">
        <ul className="list-disc space-y-1 pl-5">
          <li>撮合在伺服器端進行,盤中約每 5 秒依最新報價判斷一次;前端無法自行讓委託成交。</li>
          <li>限價買單:最新成交價 ≤ 限價時成交,成交價取兩者較低者。限價賣單:最新成交價 ≥ 限價時成交,成交價取較高者。</li>
          <li>嚴格模式(幹部可在賽季開啟):價格需「穿過」限價才成交,只碰到不算。</li>
          <li>漲停鎖死(成交價為漲停價且沒有委賣)時買單不成交;跌停鎖死且沒有委買時賣單不成交。</li>
          <li>交割簡化:成交即時扣款或入帳,不模擬 T+2。不區分整股與零股撮合。</li>
        </ul>
        <Callout>
          已知誤差:報價是約 5 秒一次的快照,可能錯過瞬間價格;也沒有模擬排隊與成交量,所以結果會比真實市場偏樂觀。
        </Callout>
      </Section>

      <Section title="費用">
        <table className="w-full max-w-md text-left">
          <tbody className="divide-y divide-line">
            <tr><th className="py-2 font-normal text-ink-soft">手續費</th><td>成交金額 × 0.1425%,最低 NT$20,四捨五入至整數</td></tr>
            <tr><th className="py-2 font-normal text-ink-soft">證交稅(僅賣出)</th><td>股票 0.3%、ETF 0.1%</td></tr>
          </tbody>
        </table>
      </Section>

      <Section title="升降單位">
        <table className="w-full max-w-md text-left">
          <thead className="text-xs text-ink-faint"><tr><th className="py-1 font-normal">股價</th><th className="font-normal">每檔</th></tr></thead>
          <tbody className="num divide-y divide-line">
            {[['未滿 10 元', '0.01'], ['10 – 未滿 50', '0.05'], ['50 – 未滿 100', '0.1'], ['100 – 未滿 500', '0.5'], ['500 – 未滿 1000', '1'], ['1000 以上', '5']].map(([a, b]) => (
              <tr key={a}><td className="py-1.5">{a}</td><td>{b}</td></tr>
            ))}
          </tbody>
        </table>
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
              ['即時報價與委託撮合', '09:00 – 13:30,約每分鐘(13:31 起再補抓一次最終收盤價)', '由手機上的報價引擎執行,App 開關要是 ON;畫面出現「報價更新延遲」代表引擎暫停,此時委託不會成交。前一天的即時報價在下一個交易日早上 6 點後清除'],
              ['日 K、技術指標、K 線型態、價格形態、訊號', '14:10 起,最晚 17:10(GitHub 排程可能晚數小時)', '公布後立刻計算,包含核心股與全部上市股;形態學與標記由網頁用日 K 即時判斷,日 K 一更新就跟著更新'],
              ['加權指數、熱力圖(漲跌幅)', '14:10 起,最晚 17:10', '個股頁的「疊加大盤」與總體經濟頁的熱力圖使用'],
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
        <p>即時報價來自臺灣證券交易所公開的行情介面,約 5 秒更新一次,可能因來源限流或改版而延遲。畫面出現「報價更新延遲」時,數字可能不是最新。</p>
        <p>其他資料來源:證交所與櫃買中心(日成交、法人、融資融券、本益比)、公開資訊觀測站(月營收)、臺灣期貨交易所(期貨與選擇權)、美國勞工統計局與聯準會(經濟數據)、Yahoo Finance(美股指數,非官方介面,僅供教學參考)。</p>
      </Section>

      <Section title="免責聲明">
        <p>本平台為社團教學用模擬交易,所有分析與目標價均為程式依公開資料計算,不構成任何投資建議。</p>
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
