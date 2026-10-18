# 證研社模擬交易 Worker(盤中報價撮合 + 收盤後所有資料更新)
# 建置:在專案根目錄執行  docker build -f apps/worker/Dockerfile -t zhengyanshe-worker .
# 注意:此檔尚未在實際的雲端主機上驗證過,第一次部署時請照 docs/DEPLOY-WORKER.md 的檢查清單確認。
FROM node:22-slim

WORKDIR /app
ENV TZ=Asia/Taipei \
    NODE_ENV=production

# 先只複製各套件的 package.json 以利用快取(npm workspaces 需要所有成員的 package.json 都在)
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/worker/package.json apps/worker/
COPY apps/web/package.json apps/web/

# 只安裝 worker(含它依賴的 shared)的套件。tsx 是 devDependency,但執行 TypeScript 需要它,所以不加 --omit=dev
RUN npm ci --workspace=@zys/worker --include-workspace-root

COPY packages/shared packages/shared
COPY apps/worker apps/worker

# 雲端主機會設定 PORT 並定期呼叫 GET /health;卡住時回 503,主機會自動重啟
EXPOSE 8080
ENV PORT=8080

CMD ["npx", "tsx", "apps/worker/src/index.ts"]
