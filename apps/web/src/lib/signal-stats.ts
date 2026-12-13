/** 由 scripts/signal-stats.mjs 自動產生，請不要手改。每個訊號出現後 10 個交易日的漲跌統計（up：上漲比例 %、avg／med：平均／中位數報酬 %）。 */
export const SIGNAL_STATS = {
  "from": "2025-10-01",
  "to": "2026-12-11",
  "stocks": 533,
  "horizon": 10,
  "base": {
    "n": 121905,
    "up": 46.9,
    "avg": 0.94,
    "med": -0.4
  },
  "signals": {
    "gc": {
      "n": 3748,
      "up": 45.3,
      "avg": 0.79,
      "med": -0.62
    },
    "dc": {
      "n": 4018,
      "up": 47.6,
      "avg": 1.13,
      "med": -0.31
    },
    "breakout": {
      "n": 4218,
      "up": 47.6,
      "avg": 2.2,
      "med": -0.46
    },
    "breakdown": {
      "n": 5291,
      "up": 47.3,
      "avg": 0.02,
      "med": -0.41
    },
    "kdlow": {
      "n": 3087,
      "up": 44.7,
      "avg": -0.63,
      "med": -0.8
    },
    "rsilow": {
      "n": 1663,
      "up": 49.7,
      "avg": 0.76,
      "med": 0
    },
    "volburst": {
      "n": 4788,
      "up": 46.3,
      "avg": 2.02,
      "med": -0.89
    }
  }
} as const;
