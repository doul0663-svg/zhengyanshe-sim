# 用 Android 手機(Termux)跑即時報價

**手機上有一個小 App「證研社報價」(原始碼在 `apps/phone`)**:打開就是一個大 ON/OFF 開關,設定頁有金鑰的貼上說明。App 只負責畫面,真正抓報價的是 Termux 裡的引擎;兩者透過 Termux 的 RUN_COMMAND 功能溝通。
- 編譯:`cd apps/phone && JAVA_HOME="C:/Program Files/Android/Android Studio/jbr" ./gradlew assembleDebug`,產生 `app/build/outputs/apk/debug/app-debug.apk`,用 `adb install -r` 安裝。
- 安裝後要給權限:`adb shell pm grant com.zys.quotes com.termux.permission.RUN_COMMAND`;Termux 要開 `allow-external-apps = true`(`scripts/phone/zys-update.sh` 會設定)。
- 金鑰只存在 Termux 的 `~/zys/.env`(檔案權限 600),App 本身不保存金鑰。

適用:雲端主機還沒準備好、電腦沒網路時的替代方案。**手機只負責盤中即時報價與撮合**,收盤後的資料更新由 GitHub Actions 負責。

## 手機上的開關(三個指令,也可以放在桌面小工具)
| 動作 | 指令 | 說明 |
|---|---|---|
| 開啟 | `~/zys/on.sh` | 開始抓報價並撮合,同時持有喚醒鎖(手機不會睡著) |
| 關閉 | `~/zys/off.sh` | 完全停止並釋放喚醒鎖,不再耗電 |
| 狀態 | `~/zys/status.sh` | 顯示執行中或已關閉與最近的紀錄 |

- **自動關閉**:平日 13:45 之後、或週末,程式會自己結束(`AUTO_EXIT=1`),忘記關也不會整晚耗電。下一個交易日要用時再開。
- 桌面小工具:安裝 Termux:Widget 後,長按桌面 → 小工具 → Termux:Widget,拖出來就會列出「證研社-開啟報價 / 關閉報價 / 報價狀態」。

## 安裝(已在 Pixel 8a / Android 17 上驗證過)
1. 安裝 Termux 與 Termux:Widget(GitHub 發行版,兩個要同一個來源)。
2. 把 `dist/zys-worker.mjs`(用 `npx esbuild` 打包,見下)與 `scripts/phone/zys-update.sh` 放到手機的「下載」資料夾,在 Termux 執行 `bash /sdcard/Download/zys-update.sh`。
3. 執行 `~/zys/set-keys.sh`,貼上 `SUPABASE_URL` 與 `SUPABASE_SERVICE_ROLE_KEY`(輸入時不顯示)。**金鑰不要放進任何會上傳的地方。**
4. 手機設定:Termux 的電池設為「不受限制」;(Android 12 以上)開發人員選項「停用子行程限制」。

打包指令:
```
npx esbuild apps/worker/src/index.ts --bundle --platform=node --format=esm --target=node20 --outfile=dist/zys-worker.mjs --banner:js="import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);"
```

## 注意
- 第一次在 Termux 裝 Node.js 後,要先 `pkg upgrade -y`,否則會出現 `cannot locate symbol "OSSL_PROVIDER_add_conf_parameter"`。
- 同一時間只能有一個即時報價 worker(電腦、手機、雲端擇一),不然會重複對證交所發請求。
- 手機斷網、沒電、被系統殺掉,盤中報價就會停;穩定性不如雲端主機。
