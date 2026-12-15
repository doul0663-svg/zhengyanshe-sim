/** 由 scripts/signal-stats.mjs 自動產生，請不要手改。每個訊號出現後 10 個交易日的漲跌統計（up：上漲比例 %、avg／med：平均／中位數報酬 %）。 */
export const SIGNAL_STATS = {
  "from": "2025-10-01",
  "to": "2026-12-15",
  "stocks": 535,
  "horizon": 10,
  "base": {
    "n": 122450,
    "up": 46.6,
    "avg": 0.85,
    "med": -0.45
  },
  "signals": {
    "gc": {
      "n": 3790,
      "up": 45,
      "avg": 0.7,
      "med": -0.68
    },
    "dc": {
      "n": 3980,
      "up": 47.5,
      "avg": 1.09,
      "med": -0.32
    },
    "ma20up": {
      "n": 7290,
      "up": 45.8,
      "avg": 0.84,
      "med": -0.51
    },
    "ma20down": {
      "n": 7337,
      "up": 47.4,
      "avg": 0.92,
      "med": -0.26
    },
    "bullalign": {
      "n": 2667,
      "up": 45.3,
      "avg": 1.03,
      "med": -0.78
    },
    "breakout": {
      "n": 4222,
      "up": 47.5,
      "avg": 2.17,
      "med": -0.51
    },
    "breakdown": {
      "n": 5295,
      "up": 47.3,
      "avg": 0.02,
      "med": -0.42
    },
    "volburst": {
      "n": 4813,
      "up": 46.1,
      "avg": 1.95,
      "med": -0.95
    },
    "volblack": {
      "n": 1683,
      "up": 46.5,
      "avg": 1.2,
      "med": -0.59
    },
    "kdlow": {
      "n": 3083,
      "up": 44.8,
      "avg": -0.63,
      "med": -0.82
    },
    "kdhigh": {
      "n": 1307,
      "up": 48.2,
      "avg": 2.1,
      "med": -0.27
    },
    "rsilow": {
      "n": 1655,
      "up": 49.7,
      "avg": 0.76,
      "med": 0
    },
    "rsihigh": {
      "n": 2226,
      "up": 46.9,
      "avg": 2.47,
      "med": -0.6
    },
    "macdpos": {
      "n": 4859,
      "up": 45.3,
      "avg": 0.74,
      "med": -0.69
    },
    "macdneg": {
      "n": 4759,
      "up": 48.8,
      "avg": 1.54,
      "med": 0
    },
    "bolllow": {
      "n": 3683,
      "up": 50.4,
      "avg": 0.82,
      "med": 0.22
    },
    "bollhigh": {
      "n": 4184,
      "up": 47.1,
      "avg": 2.12,
      "med": -0.6
    },
    "hammer": {
      "n": 2219,
      "up": 45.2,
      "avg": 0.43,
      "med": -0.71
    },
    "hanging": {
      "n": 1766,
      "up": 46.6,
      "avg": 1.57,
      "med": -0.53
    },
    "invhammer": {
      "n": 727,
      "up": 55.6,
      "avg": 3.35,
      "med": 1.12
    },
    "shootstar": {
      "n": 346,
      "up": 47.1,
      "avg": 1.32,
      "med": -0.62
    },
    "bullengulf": {
      "n": 2404,
      "up": 48.1,
      "avg": 2.11,
      "med": -0.27
    },
    "bearengulf": {
      "n": 4508,
      "up": 45,
      "avg": 0.19,
      "med": -0.92
    },
    "mstar": {
      "n": 330,
      "up": 44.5,
      "avg": 0.56,
      "med": -1.05
    },
    "estar": {
      "n": 517,
      "up": 48.9,
      "avg": 1.04,
      "med": 0
    },
    "wbottom": {
      "n": 375,
      "up": 46.1,
      "avg": 1.34,
      "med": -0.88
    },
    "mtop": {
      "n": 310,
      "up": 40.6,
      "avg": -2.16,
      "med": -1.24
    },
    "hsbottom": {
      "n": 145,
      "up": 39.3,
      "avg": 1.77,
      "med": -1.79
    },
    "hstop": {
      "n": 182,
      "up": 44.5,
      "avg": -1.24,
      "med": -1.04
    },
    "triup": {
      "n": 299,
      "up": 47.2,
      "avg": 0.96,
      "med": -0.54
    },
    "tridown": {
      "n": 312,
      "up": 45.8,
      "avg": 0.13,
      "med": -0.53
    }
  }
} as const;
