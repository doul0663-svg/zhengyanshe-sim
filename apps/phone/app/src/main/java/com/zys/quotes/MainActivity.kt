package com.zys.quotes

import android.content.ClipboardManager
import android.content.Context
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.lerp as lerpColor
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.lerp as lerpDp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull

private val Mint = Color(0xFF58C9A5)
private val MintDark = Color(0xFF2E9C7A)
private val Cream = Color(0xFFFFF8F0)
private val Warm = Color(0xFFD9D2CB)
private val Ink = Color(0xFF4A3F3A)
private val Soft = Color(0xFF8C817B)
private val Pink = Color(0xFFFFB3C1)
private val Peach = Color(0xFFFFE8D6)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme(colorScheme = lightColorScheme(primary = Mint, onPrimary = Color.White, background = Cream, surface = Cream)) {
                App()
            }
        }
    }
}

/** 引擎(手機上的 Termux)回報的狀態 */
data class Status(val running: Boolean, val keys: Boolean, val url: String, val last: String)

private fun parseStatus(out: String): Status {
    val m = out.lines().mapNotNull { l -> l.split("=", limit = 2).takeIf { it.size == 2 }?.let { it[0].trim() to it[1].trim() } }.toMap()
    return Status(running = m["RUNNING"] == "1", keys = m["KEYS"] == "1", url = m["URL"].orEmpty(), last = m["LAST"].orEmpty())
}

/** 叫 Termux 裡的引擎做一件事,等它回報結果;逾時回傳 null */
private suspend fun Context.ask(vararg args: String, timeoutMs: Long = 25_000): TermuxResult? {
    val id = TermuxBridge.nextId()
    return withTimeoutOrNull(timeoutMs) {
        coroutineScope {
            val waiter = async(start = CoroutineStart.UNDISPATCHED) { TermuxResults.flow.first { it.id == id } }
            try {
                TermuxBridge.run(this@ask, id, *args)
            } catch (e: Exception) {
                waiter.cancel()
                return@coroutineScope null
            }
            waiter.await()
        }
    }
}

@Composable
fun App() {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var status by remember { mutableStateOf<Status?>(null) }
    var busy by remember { mutableStateOf(false) }
    var showSettings by remember { mutableStateOf(false) }
    var problem by remember { mutableStateOf(false) }
    var permOk by remember { mutableStateOf(TermuxBridge.hasPermission(ctx)) }
    val installed = remember { TermuxBridge.isInstalled(ctx) }
    val permLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { permOk = it }

    suspend fun refresh() {
        val r = ctx.ask("status", timeoutMs = 12_000)
        if (r == null) {
            problem = true
        } else {
            status = parseStatus(r.stdout)
            problem = false
        }
    }

    val lifecycle = LocalLifecycleOwner.current.lifecycle
    LaunchedEffect(permOk) {
        if (!permOk || !installed) return@LaunchedEffect
        lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            while (true) {
                if (!busy) refresh()
                delay(5_000)
            }
        }
    }

    fun toggle() {
        val st = status
        if (busy) return
        if (st == null || !st.keys) {
            showSettings = true
            return
        }
        busy = true
        scope.launch {
            ctx.ask(if (st.running) "off" else "on", timeoutMs = 45_000)
            delay(500)
            refresh()
            busy = false
        }
    }

    val st = status
    val on = st?.running == true
    val ready = installed && permOk && st != null && !problem

    Box(Modifier.fillMaxSize().background(Cream).systemBarsPadding()) {
        Column(
            Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 24.dp, vertical = 16.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Column {
                    Text("證研社報價", fontSize = 28.sp, fontWeight = FontWeight.Bold, color = Ink)
                    Text("即時報價小幫手", fontSize = 14.sp, color = Soft)
                }
                TextButton(onClick = { showSettings = true }) { Text("⚙ 設定", color = Soft) }
            }

            Spacer(Modifier.height(36.dp))
            BigSwitch(on = on, busy = busy, dimmed = !ready, onToggle = ::toggle)
            Spacer(Modifier.height(20.dp))

            val title = when {
                busy -> "處理中,請稍等…"
                !ready -> "還沒準備好"
                on -> "● 報價服務執行中"
                else -> "○ 已關閉"
            }
            Text(title, fontSize = 20.sp, fontWeight = FontWeight.Bold, color = if (on && !busy) MintDark else Soft)
            val last = Regex("\\d{2}:\\d{2}:\\d{2}").find(st?.last.orEmpty())?.value
            Text(
                when {
                    busy -> if (on) "正在關閉…" else "正在啟動,大約 10 秒"
                    !ready -> "照下面的提示做一下就好 ✨"
                    on -> "每 5 秒更新一次報價" + (last?.let { "(最近一次 $it)" } ?: "")
                    else -> "現在不會在背景耗電"
                },
                fontSize = 14.sp,
                color = Soft,
                textAlign = TextAlign.Center,
            )

            Spacer(Modifier.height(24.dp))

            if (!installed) {
                Hint("找不到 Termux", "這個 App 需要先安裝 Termux 才能運作(它是真正抓報價的引擎)。", null) {}
            } else if (!permOk) {
                Hint("需要你的允許", "請允許這個 App 控制 Termux,才能幫你開關報價服務。", "允許") { permLauncher.launch(TermuxBridge.PERMISSION) }
            } else if (problem) {
                Hint("連不上報價引擎", "請確認 Termux 沒有被你手動關掉(通知欄的 Termux 不要按 Exit),然後再試一次。", "重試") {
                    scope.launch { refresh() }
                }
            } else if (st != null && !st.keys) {
                Hint("第一次使用 🔑", "先把資料庫金鑰貼進來,開關才能用。", "去貼上金鑰") { showSettings = true }
            }

            Spacer(Modifier.height(8.dp))
            InfoCard(
                listOf(
                    "⏱  開啟後每 5 秒更新一次報價(盤中 09:00–13:30)",
                    "🌙  平日 13:45 之後會自動關閉,不會整晚耗電",
                    "🔋  關閉時完全不耗電;開啟時盡量插著電",
                    "📵  開啟後螢幕關掉、把 App 滑掉都不會停",
                ),
            )
            Spacer(Modifier.height(24.dp))
        }

        if (showSettings) {
            SettingsDialog(
                alreadySet = st?.keys == true,
                urlHint = st?.url.orEmpty(),
                onClose = { showSettings = false },
                onSaved = {
                    showSettings = false
                    scope.launch { refresh() }
                },
            )
        }
    }
}

/** 可愛的大開關:開 = 綠色 + 笑臉,關 = 灰色 + 睡著 */
@Composable
fun BigSwitch(on: Boolean, busy: Boolean, dimmed: Boolean, onToggle: () -> Unit) {
    val haptic = LocalHapticFeedback.current
    val progress by animateFloatAsState(if (on) 1f else 0f, spring(dampingRatio = Spring.DampingRatioMediumBouncy, stiffness = 260f), label = "switch")
    val trackW = 264.dp
    val thumb = 108.dp
    val pad = 12.dp
    Box(
        Modifier
            .alpha(if (dimmed || busy) 0.55f else 1f)
            .size(width = trackW, height = thumb + pad * 2)
            .clip(RoundedCornerShape(66.dp))
            .background(lerpColor(Warm, Mint, progress))
            .clickable(enabled = !busy) {
                haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                onToggle()
            },
    ) {
        Text("ON", Modifier.align(Alignment.CenterStart).padding(start = 36.dp).alpha(progress), color = Color.White, fontSize = 32.sp, fontWeight = FontWeight.ExtraBold)
        Text("OFF", Modifier.align(Alignment.CenterEnd).padding(end = 30.dp).alpha(1f - progress), color = Color(0xFFA79D96), fontSize = 32.sp, fontWeight = FontWeight.ExtraBold)
        if (!on) Text("z Z", Modifier.align(Alignment.TopEnd).padding(top = 6.dp, end = 36.dp).alpha(1f - progress), color = Color(0xFFA79D96), fontSize = 14.sp, fontWeight = FontWeight.Bold)
        Canvas(Modifier.offset(x = lerpDp(pad, trackW - pad - thumb, progress), y = pad).size(thumb)) {
            val r = size.minDimension / 2
            drawCircle(Color(0x22000000), r, Offset(r, r + 3.dp.toPx()))
            drawCircle(Color.White, r, Offset(r, r))
            drawCircle(Pink.copy(alpha = 0.85f), r * 0.15f, Offset(r * 0.5f, r * 1.2f))
            drawCircle(Pink.copy(alpha = 0.85f), r * 0.15f, Offset(r * 1.5f, r * 1.2f))
            val stroke = Stroke(width = r * 0.09f, cap = StrokeCap.Round)
            if (on) {
                drawArc(Ink, 200f, 140f, false, Offset(r * 0.40f, r * 0.60f), Size(r * 0.34f, r * 0.36f), style = stroke)
                drawArc(Ink, 200f, 140f, false, Offset(r * 1.26f, r * 0.60f), Size(r * 0.34f, r * 0.36f), style = stroke)
                drawArc(Ink, 20f, 140f, false, Offset(r * 0.76f, r * 0.98f), Size(r * 0.48f, r * 0.40f), style = stroke)
            } else {
                drawLine(Ink, Offset(r * 0.40f, r * 0.86f), Offset(r * 0.74f, r * 0.86f), r * 0.09f, StrokeCap.Round)
                drawLine(Ink, Offset(r * 1.26f, r * 0.86f), Offset(r * 1.60f, r * 0.86f), r * 0.09f, StrokeCap.Round)
                drawCircle(Ink, r * 0.07f, Offset(r, r * 1.32f))
            }
        }
    }
}

@Composable
private fun Hint(title: String, body: String, button: String?, onClick: () -> Unit) {
    Column(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(Peach).padding(18.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(title, fontSize = 17.sp, fontWeight = FontWeight.Bold, color = Ink)
        Spacer(Modifier.height(6.dp))
        Text(body, fontSize = 14.sp, color = Ink, textAlign = TextAlign.Center)
        if (button != null) {
            Spacer(Modifier.height(12.dp))
            Button(onClick = onClick, colors = ButtonDefaults.buttonColors(containerColor = Mint)) { Text(button) }
        }
    }
}

@Composable
private fun InfoCard(lines: List<String>) {
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(Color.White).padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        lines.forEach { Text(it, fontSize = 14.sp, color = Ink) }
    }
}

private fun clipboardText(ctx: Context): String =
    (ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).primaryClip?.getItemAt(0)?.coerceToText(ctx)?.toString().orEmpty()

private fun extract(name: String, text: String): String? =
    Regex("(?m)^\\s*$name\\s*=\\s*(.+?)\\s*$").find(text)?.groupValues?.get(1)?.trim('"', '\'')

@Composable
private fun SettingsDialog(alreadySet: Boolean, urlHint: String, onClose: () -> Unit, onSaved: () -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var url by remember { mutableStateOf("") }
    var key by remember { mutableStateOf("") }
    var msg by remember { mutableStateOf<String?>(null) }
    var saving by remember { mutableStateOf(false) }
    val focus = LocalFocusManager.current
    // 對話框一打開輸入框會自動取得焦點、跳出鍵盤,先收起來
    LaunchedEffect(Unit) {
        delay(150)
        focus.clearFocus()
    }

    fun save() {
        val u = url.trim()
        val k = key.trim()
        if (!u.startsWith("https://") || k.length < 20) {
            msg = "網址要以 https:// 開頭,金鑰是一長串字(至少 20 個字),請再檢查一下"
            return
        }
        focus.clearFocus()
        saving = true
        scope.launch {
            val r = ctx.ask("save-keys", u, k, timeoutMs = 20_000)
            saving = false
            if (r != null && r.stdout.contains("OK")) {
                url = ""
                key = ""
                onSaved()
            } else {
                msg = "儲存失敗,請確認 Termux 有在運作後再試一次"
            }
        }
    }

    Dialog(onDismissRequest = onClose, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(Modifier.fillMaxSize(), color = Cream) {
            Column(Modifier.systemBarsPadding().imePadding().verticalScroll(rememberScrollState()).padding(24.dp)) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("設定金鑰 🔑", fontSize = 24.sp, fontWeight = FontWeight.Bold, color = Ink)
                    TextButton(onClick = onClose) { Text("關閉", color = Soft) }
                }
                if (alreadySet) {
                    Spacer(Modifier.height(8.dp))
                    Text("✔ 這支手機已經設定過金鑰了(網址開頭:${urlHint.take(24)}…)。要換的話重新貼上並儲存就可以。", fontSize = 14.sp, color = MintDark)
                }
                Spacer(Modifier.height(16.dp))
                InfoCard(
                    listOf(
                        "① 在電腦打開專案資料夾裡的「.env」檔(用記事本就能開)",
                        "② 找到「SUPABASE_URL=」和「SUPABASE_SERVICE_ROLE_KEY=」這兩行,把這兩行複製起來",
                        "③ 傳到這支手機(例如貼到 LINE「我的記事本」,再從手機複製)",
                        "④ 回到這裡,按下面的「一次貼上兩行」就好",
                    ),
                )
                Spacer(Modifier.height(16.dp))
                Button(
                    onClick = {
                        val t = clipboardText(ctx)
                        val u = extract("SUPABASE_URL", t)
                        val k = extract("SUPABASE_SERVICE_ROLE_KEY", t)
                        if (u != null) url = u
                        if (k != null) key = k
                        focus.clearFocus()
                        msg = if (u != null && k != null) "已貼上兩行 ✓ 現在按下面的「儲存到手機」" else "剪貼簿裡找不到這兩行,請確認有複製到「SUPABASE_URL=…」與「SUPABASE_SERVICE_ROLE_KEY=…」"
                    },
                    modifier = Modifier.fillMaxWidth().height(52.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = Mint),
                ) { Text("📋  一次貼上兩行", fontSize = 16.sp) }
                msg?.let {
                    Spacer(Modifier.height(10.dp))
                    Text(it, fontSize = 14.sp, color = Ink)
                }
                Spacer(Modifier.height(12.dp))
                Button(
                    enabled = !saving && url.isNotBlank() && key.isNotBlank(),
                    onClick = { save() },
                    modifier = Modifier.fillMaxWidth().height(52.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = MintDark),
                ) { Text(if (saving) "儲存中…" else "儲存到手機", fontSize = 17.sp) }
                Spacer(Modifier.height(28.dp))
                Text("也可以分開手動貼上:", fontSize = 13.sp, color = Soft)
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(
                    url, { url = it }, label = { Text("網址(SUPABASE_URL)") }, singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri), modifier = Modifier.fillMaxWidth(),
                )
                Spacer(Modifier.height(4.dp))
                OutlinedButton(onClick = { val t = clipboardText(ctx); url = extract("SUPABASE_URL", t) ?: t.trim() }) { Text("貼上網址") }
                Spacer(Modifier.height(12.dp))
                OutlinedTextField(
                    key, { key = it }, label = { Text("金鑰(SUPABASE_SERVICE_ROLE_KEY)") }, singleLine = true,
                    visualTransformation = PasswordVisualTransformation(),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password), modifier = Modifier.fillMaxWidth(),
                )
                Spacer(Modifier.height(4.dp))
                OutlinedButton(onClick = { val t = clipboardText(ctx); key = extract("SUPABASE_SERVICE_ROLE_KEY", t) ?: t.trim() }) { Text("貼上金鑰") }
                Spacer(Modifier.height(16.dp))
                Text("金鑰只會存在這支手機的 Termux 裡,不會上傳到任何地方。用完不要截圖或傳給別人。", fontSize = 12.sp, color = Soft)
            }
        }
    }
}
