#!/data/data/com.termux/files/usr/bin/bash
# 證研社 Worker:更新程式並建立 ON/OFF 開關(通知欄按鈕)。這個腳本不含任何金鑰。
set -e
export DEBIAN_FRONTEND=noninteractive
D=/sdcard/Download
mkdir -p ~/zys ~/.shortcuts

echo "[1/4] 安裝通知功能(termux-api)..."
pkg install -y termux-api -o Dpkg::Options::=--force-confnew

echo "[2/4] 更新程式..."
cp "$D/zys-worker.mjs" ~/zys/zys-worker.mjs
rm -f "$D/zys-worker.mjs"

echo "[3/4] 建立開關..."
# ── 通知欄開關:一則一直在的通知,上面有「開啟 / 關閉」按鈕 ──
cat > ~/zys/notify.sh <<'EOS'
#!/data/data/com.termux/files/usr/bin/bash
# 用法:notify.sh on|off ["說明文字"]
command -v termux-notification >/dev/null 2>&1 || exit 0
case "$1" in
  on)  termux-notification --id zys --ongoing --priority low \
         --title "證研社報價:執行中 ●" --content "${2:-平日 13:45 會自動關閉。要提早關閉請按「關閉」}" \
         --button1 "關閉" --button1-action "$HOME/zys/off.sh" ;;
  off) termux-notification --id zys --ongoing --priority low \
         --title "證研社報價:已關閉 ○" --content "${2:-按「開啟」開始抓即時報價}" \
         --button1 "開啟" --button1-action "$HOME/zys/on.sh" ;;
esac
EOS

# ── 啟動檔:worker 正常結束(盤後/假日自動結束,代碼 0)就不再重啟;異常結束才 5 秒後重啟 ──
cat > ~/zys/start.sh <<'EOS'
#!/data/data/com.termux/files/usr/bin/bash
cd ~/zys
if [ ! -f .env ]; then echo "還沒有設定金鑰,請先執行:~/zys/set-keys.sh"; exit 1; fi
echo $$ > run.pid
termux-wake-lock
REASON=""
cleanup() { termux-wake-unlock 2>/dev/null; rm -f ~/zys/run.pid; ~/zys/notify.sh off "$REASON"; }
trap cleanup EXIT
~/zys/notify.sh on
while true; do
  node --env-file=.env zys-worker.mjs
  code=$?
  if [ "$code" -eq 0 ]; then
    echo "worker 正常結束(不是盤中時段),不再重新啟動。"
    REASON="已自動關閉(盤後或假日)。下個交易日要用時按「開啟」"
    break
  fi
  echo "worker 異常停止(代碼 $code),5 秒後自動重新啟動..."
  sleep 5
done
EOS

cat > ~/zys/on.sh <<'EOS'
#!/data/data/com.termux/files/usr/bin/bash
cd ~/zys
# 有新版程式(zys-worker.new)就在啟動前換上,滑 OFF 再滑 ON 就會更新
if [ -f zys-worker.new ]; then mv -f zys-worker.new zys-worker.mjs; fi
if [ -f run.pid ] && kill -0 "$(cat run.pid)" 2>/dev/null; then
  echo "✔ 已經在執行中。"; exit 0
fi
if [ ! -f .env ]; then echo "✘ 還沒有設定金鑰,請先執行:~/zys/set-keys.sh"; ~/zys/notify.sh off "還沒有設定金鑰"; exit 1; fi
# setsid:讓程式脫離這個終端機視窗,關掉視窗或從最近使用的 App 清除也不會被一起結束
setsid nohup ./start.sh > worker.log 2>&1 < /dev/null &
sleep 10
echo "---- 目前狀態 ----"
tail -3 worker.log
echo "✔ 已開啟。平日 13:45 之後(或假日)會自動關閉。"
EOS

cat > ~/zys/off.sh <<'EOS'
#!/data/data/com.termux/files/usr/bin/bash
cd ~/zys
if [ -f run.pid ]; then
  pid="$(cat run.pid)"
  pkill -P "$pid" 2>/dev/null || true
  kill "$pid" 2>/dev/null || true
fi
pkill -f zys-worker.mjs 2>/dev/null || true
rm -f run.pid
termux-wake-unlock 2>/dev/null || true
~/zys/notify.sh off
echo "✔ 已關閉。手機不會再於背景執行報價服務,也不再耗電。"
EOS

cat > ~/zys/status.sh <<'EOS'
#!/data/data/com.termux/files/usr/bin/bash
cd ~/zys
if [ -f run.pid ] && kill -0 "$(cat run.pid)" 2>/dev/null; then echo "● 執行中"; else echo "○ 已關閉"; fi
command -v termux-battery-status >/dev/null 2>&1 && termux-battery-status 2>/dev/null | grep -E '"percentage"|"status"' | tr -d ' ,'
echo "---- 最近的紀錄 ----"
tail -5 worker.log 2>/dev/null || echo "(還沒有紀錄)"
EOS

# ── 貼上金鑰:把 .env 裡的那兩行整段貼上就好 ──
cat > ~/zys/set-keys.sh <<'EOS'
#!/data/data/com.termux/files/usr/bin/bash
cd ~/zys
echo "請把電腦上 .env 檔裡這兩行「整段」貼上(長按螢幕 → Paste/貼上),貼完按 Enter:"
echo "  SUPABASE_URL=...."
echo "  SUPABASE_SERVICE_ROLE_KEY=...."
U=""; K=""
while [ -z "$U" ] || [ -z "$K" ]; do
  IFS= read -r line || break
  line="${line%$'\r'}"
  case "$line" in
    SUPABASE_URL=*) U="${line#SUPABASE_URL=}" ;;
    SUPABASE_SERVICE_ROLE_KEY=*) K="${line#SUPABASE_SERVICE_ROLE_KEY=}" ;;
  esac
done
# 去掉可能被一起複製進來的引號與空白
U="${U//\"/}"; U="${U//\'/}"; U="$(echo "$U" | tr -d '[:space:]')"
K="${K//\"/}"; K="${K//\'/}"; K="$(echo "$K" | tr -d '[:space:]')"
if [ -z "$U" ] || [ -z "$K" ]; then echo "✘ 沒有讀到兩行都有的內容,沒有儲存。請重新執行 ~/zys/set-keys.sh"; exit 1; fi
umask 077
printf 'SUPABASE_URL=%s\nSUPABASE_SERVICE_ROLE_KEY=%s\nQUOTES_ONLY=1\nAUTO_EXIT=1\n' "$U" "$K" > .env
clear
echo "✔ 金鑰已儲存(畫面已清除)。網址開頭:${U:0:24}…  金鑰長度:${#K} 個字"
echo "接著在通知欄按「開啟」,或執行:~/zys/on.sh"
EOS
chmod +x ~/zys/*.sh

# ── 給「證研社報價」App 呼叫的橋接指令(App 只負責畫面,真正的工作都在這裡)──
cat > ~/zys/app.sh <<'EOS'
#!/data/data/com.termux/files/usr/bin/bash
cd ~/zys || exit 1
case "$1" in
  status)
    running=0; p=$(cat run.pid 2>/dev/null)
    if [ -n "$p" ] && [ -d "/proc/$p" ]; then running=1; fi
    keys=0
    if [ -f .env ] && grep -q '^SUPABASE_SERVICE_ROLE_KEY=.' .env && grep -q '^SUPABASE_URL=.' .env; then keys=1; fi
    echo "RUNNING=$running"
    echo "KEYS=$keys"
    echo "URL=$(grep '^SUPABASE_URL=' .env 2>/dev/null | cut -d= -f2- | cut -c1-30)"
    echo "LAST=$(grep -E '^[(報價|錯誤|自動結束)]' worker.log 2>/dev/null | tail -1 | cut -c1-90)"
    ;;
  on)  ./on.sh  >/dev/null 2>&1; echo OK ;;
  off) ./off.sh >/dev/null 2>&1; echo OK ;;
  save-keys)
    umask 077
    printf 'SUPABASE_URL=%s
SUPABASE_SERVICE_ROLE_KEY=%s
QUOTES_ONLY=1
AUTO_EXIT=1
' "$2" "$3" > .env
    echo OK
    ;;
  *) echo "usage: app.sh status|on|off|save-keys URL KEY"; exit 2 ;;
esac
EOS
chmod +x ~/zys/app.sh

# 允許「證研社報價」App 控制 Termux(只開這一項)
mkdir -p ~/.termux
touch ~/.termux/termux.properties
if grep -q '^[# ]*allow-external-apps' ~/.termux/termux.properties; then
  sed -i 's/^[# ]*allow-external-apps.*/allow-external-apps = true/' ~/.termux/termux.properties
else
  echo 'allow-external-apps = true' >> ~/.termux/termux.properties
fi
termux-reload-settings 2>/dev/null || true

# 桌面小工具(Termux:Widget)備用捷徑
cat > ~/.shortcuts/證研社-開啟報價.sh <<'EOS'
#!/data/data/com.termux/files/usr/bin/bash
~/zys/on.sh
sleep 4
EOS
cat > ~/.shortcuts/證研社-關閉報價.sh <<'EOS'
#!/data/data/com.termux/files/usr/bin/bash
~/zys/off.sh
sleep 3
EOS
cat > ~/.shortcuts/證研社-報價狀態.sh <<'EOS'
#!/data/data/com.termux/files/usr/bin/bash
~/zys/status.sh
sleep 6
EOS
chmod +x ~/.shortcuts/*.sh

echo "[4/4] 建立通知欄開關..."
if [ -f ~/zys/run.pid ] && kill -0 "$(cat ~/zys/run.pid)" 2>/dev/null; then ~/zys/notify.sh on; else ~/zys/notify.sh off; fi

rm -f "$D/zys-update.sh"
echo "✔ 完成。下拉通知欄,會看到「證研社報價」,上面有開啟/關閉按鈕。"
