package com.zys.quotes

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import androidx.core.content.ContextCompat
import kotlinx.coroutines.flow.MutableSharedFlow

/** Termux 執行完一個指令後的結果 */
data class TermuxResult(val id: Int, val stdout: String, val stderr: String, val exitCode: Int)

/** 各個指令的結果都從這裡送回來,用 id 對應是哪一個指令 */
object TermuxResults {
    val flow = MutableSharedFlow<TermuxResult>(extraBufferCapacity = 32)
}

/**
 * 這個 App 本身不抓報價:真正的報價引擎在手機的 Termux 裡(~/zys),
 * 這裡只是用 Termux 的「RUN_COMMAND」功能叫它「開 / 關 / 回報狀態 / 儲存金鑰」。
 * 金鑰只會被寫進 Termux 的私有資料夾,不會存在這個 App 裡,也不會傳到網路上。
 */
object TermuxBridge {
    private const val TERMUX = "com.termux"
    const val PERMISSION = "com.termux.permission.RUN_COMMAND"
    private const val HOME = "/data/data/com.termux/files/home"
    private var lastId = 0

    fun nextId(): Int = synchronized(this) { ++lastId }

    fun isInstalled(ctx: Context): Boolean =
        try {
            ctx.packageManager.getPackageInfo(TERMUX, 0)
            true
        } catch (e: PackageManager.NameNotFoundException) {
            false
        }

    fun hasPermission(ctx: Context): Boolean =
        ContextCompat.checkSelfPermission(ctx, PERMISSION) == PackageManager.PERMISSION_GRANTED

    /** 在 Termux 背景執行 `~/zys/app.sh <args>`;結果會以相同的 [id] 從 [TermuxResults] 送回 */
    fun run(ctx: Context, id: Int, vararg args: String) {
        val back = Intent(ctx, ResultReceiver::class.java).setPackage(ctx.packageName).putExtra("id", id)
        val pending = PendingIntent.getBroadcast(ctx, id, back, PendingIntent.FLAG_MUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val intent = Intent("com.termux.RUN_COMMAND").apply {
            setClassName(TERMUX, "com.termux.app.RunCommandService")
            putExtra("com.termux.RUN_COMMAND_PATH", "/data/data/com.termux/files/usr/bin/bash")
            putExtra("com.termux.RUN_COMMAND_ARGUMENTS", arrayOf("$HOME/zys/app.sh", *args))
            putExtra("com.termux.RUN_COMMAND_WORKDIR", "$HOME/zys")
            putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
            putExtra("com.termux.RUN_COMMAND_PENDING_INTENT", pending)
        }
        ctx.startForegroundService(intent)
    }
}

class ResultReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val id = intent.getIntExtra("id", 0)
        val b = intent.getBundleExtra("result")
        TermuxResults.flow.tryEmit(
            TermuxResult(
                id = id,
                stdout = b?.getString("stdout") ?: "",
                stderr = b?.getString("stderr") ?: "",
                exitCode = b?.getInt("exitCode", -1) ?: -1,
            ),
        )
    }
}
