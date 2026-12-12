import Link from 'next/link';

/**
 * 延伸學習：推薦頻道（轉運站）。只放連結和簡介，同學點進去自己看。
 * 收錄原則：觀念清楚、有邏輯、講財經基礎知識；不收報明牌、叫賣、帶單的投顧節目。
 * 網址查不到確切頻道頁的，用 YouTube 搜尋連結，確保點得到。2026 12/12 整理。
 */

type Channel = {
  name: string;
  url: string;
  desc: string;
  /** 語言：中文或英文(英文頻道多有自動字幕) */
  lang: '中文' | '英文';
  /** 需要付費才能看完整內容 */
  paid?: string;
};

const yt = (q: string) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;

const GROUPS: { title: string; intro: string; items: Channel[] }[] = [
  {
    title: '財經入門：先把觀念弄懂',
    intro: '還不熟悉經濟和金融名詞時，從這裡開始。',
    items: [
      { name: '小Lin說', url: 'https://www.youtube.com/@xiao_lin_shuo', lang: '中文', desc: '用圖解和故事講通膨、央行、泡沫、金融危機等事件的來龍去脈，把複雜的事講得簡單（簡體字幕）。' },
      { name: 'The Plain Bagel', url: 'https://www.youtube.com/@ThePlainBagel', lang: '英文', desc: '前投資分析師講投資基本觀念、常見誤解，以及金融新聞背後的原理。' },
      { name: 'Khan Academy 可汗學院', url: 'https://www.youtube.com/@KhanAcademy', lang: '英文', desc: '免費的經濟學與金融基礎課：利率、債券、股票、通膨，一堂一個觀念。' },
    ],
  },
  {
    title: '技術分析：看懂 K 線與指標',
    intro: '技術分析是判斷機率的工具，不是預言；先學懂原理，再搭配本站的「圖表分析」練習。',
    items: [
      { name: '學吧（LearningPa）', url: 'https://www.youtube.com/@LearningPa', lang: '中文', desc: '用圖解從零講 K 棒、均線、趨勢與常見指標，一支影片一個觀念，適合入門。' },
      { name: '袋鼠金融', url: yt('袋鼠金融 技術分析'), lang: '中文', desc: '知識型財經節目，有技術分析系列（KD、均線、型態、量價關係），用對談方式把觀念講清楚；部分集數與券商合作。' },
      { name: '林穎（走圖小天后）', url: yt('林穎 走圖 技術分析'), lang: '中文', desc: '以實際走圖講 K 線、均線、支撐與壓力，示範怎麼一步步判斷趨勢。', paid: '教學影片免費；另有開設付費課程' },
      { name: 'StockCharts TV', url: 'https://www.youtube.com/@StockChartsTV', lang: '英文', desc: '專做圖表與技術分析教學的頻道；新手可以從「Sarah at StockCharts」系列開始。' },
    ],
  },
  {
    title: '總體經濟與市場：看懂大環境',
    intro: '利率、景氣循環、資金流向，影響整個股市的大方向。',
    items: [
      { name: '游庭皓的財經皓角', url: 'https://www.youtube.com/@yutinghaofinance', lang: '中文', desc: '以總體經濟和景氣循環為主，解讀美國經濟數據與利率走向，較少談個股。' },
      { name: '摩王想兩下', url: 'https://www.youtube.com/@TheSecond-LevelRoom', lang: '中文', desc: '王鴻嬪（曾任 JPMorgan、Morgan Stanley 主管）拆解資本市場、退休金與主權基金等「大錢」怎麼影響市場。' },
      { name: '楊世光在金錢爆', url: yt('楊世光在金錢爆'), lang: '中文', desc: '每日全球經濟與市場分析，談利率、匯率、債券殖利率與資金輪動。', paid: '近期多集為「會員專屬」，需付費加入頻道會員' },
      { name: '財經M平方 MacroMicro', url: 'https://www.youtube.com/channel/UC6LU7FUBvbFCh_cQasrHZ_Q', lang: '中文', desc: '用數據和圖表看總經與產業趨勢，適合練習「看數據說話」。', paid: '影片免費；網站部分圖表與功能需付費會員' },
      { name: 'Patrick Boyle', url: 'https://www.youtube.com/@PBoyle', lang: '英文', desc: '前避險基金經理、大學金融講師，用冷靜幽默的方式解析金融新聞與市場結構。' },
    ],
  },
  {
    title: '估值與基本面：一家公司值多少錢',
    intro: '學會用財報和合理假設估算價值，而不是只看股價漲跌。',
    items: [
      { name: 'Aswath Damodaran', url: 'https://www.youtube.com/channel/UCLvnJL8htRR1T9cbSccaoVw', lang: '英文', desc: '紐約大學（NYU）教授，被稱為「估值教父」。完整公開估值、公司理財、投資哲學等大學課程。' },
    ],
  },
  {
    title: '長期投資與理財規劃',
    intro: '資產配置、長期紀律，以及怎麼避開常見的投資陷阱。',
    items: [
      { name: '又上財經學院（闕又上）', url: yt('又上財經學院 闕又上'), lang: '中文', desc: '闕又上講全方位理財規劃與長期投資紀律（阿甘投資法），內容涵蓋投資、保險、退休規劃。' },
      { name: 'Ben Felix', url: 'https://www.youtube.com/@BenFelixCSI', lang: '英文', desc: '以學術研究為根據談指數投資、因子投資與資產配置，每個說法都附研究出處。' },
    ],
  },
];

export default function ChannelsPage() {
  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <p className="text-body-sm">
          <Link href="/learn" className="text-brand hover:underline">← 回學習</Link>
        </p>
        <h1 className="text-h1">延伸學習：推薦頻道</h1>
        <p className="max-w-[44rem] text-body text-ink-soft">
          這裡只放觀念清楚、講財經基礎知識的頻道，不收報明牌、帶單的節目。點名稱會在新分頁打開，自己挑有興趣的看。
        </p>
      </header>

      {GROUPS.map((g) => (
        <section key={g.title} className="space-y-2">
          <div>
            <h2 className="text-h2">{g.title}</h2>
            <p className="text-body-sm text-ink-mute">{g.intro}</p>
          </div>
          <ul className="card-grid grid grid-cols-1 gap-3 lg:grid-cols-2">
            {g.items.map((c) => (
              <li key={c.name} className="card flex flex-col gap-1.5 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <a href={c.url} target="_blank" rel="noopener noreferrer" className="font-serif text-base font-bold text-brand hover:underline">
                    {c.name} ↗
                  </a>
                  <span className="chip">{c.lang}</span>
                  {c.paid && <span className="chip bg-warn-soft text-warn">部分付費</span>}
                </div>
                <p className="text-body-sm leading-6 text-ink-soft">{c.desc}</p>
                {c.paid && <p className="text-caption text-warn">付費說明：{c.paid}</p>}
              </li>
            ))}
          </ul>
        </section>
      ))}

      <p className="text-caption leading-5 text-ink-mute">
        頻道內容是創作者的個人觀點，不是本站的投資建議。看到「保證獲利」「跟著買」「加入群組帶單」這類說法，請直接離開。英文頻道大多有自動字幕，可以在 YouTube 設定裡開啟中文翻譯。
      </p>
    </div>
  );
}
