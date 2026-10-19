#!/data/data/com.termux/files/usr/bin/bash
# 證研社 Worker:更新程式並建立「開啟 / 關閉 / 狀態」開關。這個腳本不含任何金鑰。
set -e
D=/sdcard/Download
mkdir -p ~/zys ~/.shortcuts

# 1. 新版程式
cp "$D/zys-worker.mjs" ~/zys/zys-worker.mjs
rm -f "$D/zys-worker.mjs"

# 2. 啟動檔(給 on.sh 呼叫):worker 正常結束(盤後/假日自動結束,結束代碼 0)就不再重啟並釋放喚醒鎖;
#    異常結束才會 5 秒後重新啟動
cat > ~/zys/start.sh <<'EOS'
#!/data/data/com.termux/files/usr/bin/bash
cd ~/zys
if [ ! -f .env ]; then echo "還沒有設定金鑰,請先執行:~/zys/set-keys.sh"; exit 1; fi
echo $$ > run.pid
termux-wake-lock
trap 'termux-wake-unlock 2>/dev/null; rm -f ~/zys/run.pid' EXIT
while true; do
  node --env-file=.env zys-worker.mjs
  code=$?
  if [ "$code" -eq 0 ]; then
    echo "worker 正常結束(不是盤中時段),不再重新啟動。"
    break
  fi
  echo "worker 異常停止(代碼 $code),5 秒後自動重新啟動..."
  sleep 5
done
EOS

# 3. 開啟
cat > ~/zys/on.sh <<'EOS'
#!/data/data/com.termux/files/usr/bin/bash
cd ~/zys
if [ -f run.pid ] && kill -0 "$(cat run.pid)" 2>/dev/null; then
  echo "✔ 已經在執行中。"; exit 0
fi
if [ ! -f .env ]; then echo "✘ 還沒有設定金鑰,請先執行:~/zys/set-keys.sh"; exit 1; fi
nohup ./start.sh > worker.log 2>&1 &
sleep 10
echo "---- 目前狀態 ----"
tail -3 worker.log
echo "✔ 已開啟。平日 13:45 之後(或假日)會自動關閉。"
EOS

# 4. 關閉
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
echo "✔ 已關閉。手機不會再於背景執行報價服務,也不再耗電。"
EOS

# 5. 狀態
cat > ~/zys/status.sh <<'EOS'
#!/data/data/com.termux/files/usr/bin/bash
cd ~/zys
if [ -f run.pid ] && kill -0 "$(cat run.pid)" 2>/dev/null; then echo "● 執行中"; else echo "○ 已關閉"; fi
echo "---- 最近的紀錄 ----"
tail -5 worker.log 2>/dev/null || echo "(還沒有紀錄)"
EOS

# 6. 金鑰設定(由你在手機上貼上,輸入時不顯示金鑰內容)。同時設定 QUOTES_ONLY 與 AUTO_EXIT
cat > ~/zys/set-keys.sh <<'EOS'
#!/data/data/com.termux/files/usr/bin/bash
cd ~/zys
read -r -p "貼上 SUPABASE_URL 後按 Enter: " U
read -r -s -p "貼上 SUPABASE_SERVICE_ROLE_KEY 後按 Enter(畫面不會顯示): " K
echo
if [ -z "$U" ] || [ -z "$K" ]; then echo "有欄位是空的,沒有儲存。"; exit 1; fi
umask 077
printf 'SUPABASE_URL=%s\nSUPABASE_SERVICE_ROLE_KEY=%s\nQUOTES_ONLY=1\nAUTO_EXIT=1\n' "$U" "$K" > .env
echo "✔ 已儲存。要開始報價請執行:~/zys/on.sh"
EOS

chmod +x ~/zys/*.sh

# 7. 桌面小工具(Termux:Widget)用的捷徑:點一下就執行,執行完畫面會顯示結果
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

rm -f "$D/zys-update.sh"
echo "✔ 完成。可用指令:~/zys/on.sh(開)  ~/zys/off.sh(關)  ~/zys/status.sh(狀態)"
