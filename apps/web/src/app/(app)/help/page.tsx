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

      <Section title="資料來源">
        <p>即時報價來自臺灣證券交易所公開的行情介面,約 5 秒更新一次,可能因來源限流或改版而延遲。畫面出現「報價更新延遲」時,數字可能不是最新。</p>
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
