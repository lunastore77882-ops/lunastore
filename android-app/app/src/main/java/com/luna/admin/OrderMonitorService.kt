package com.luna.admin

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.speech.tts.TextToSpeech
import android.Manifest
import android.content.pm.PackageManager
import androidx.core.content.ContextCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale

class OrderMonitorService : Service(), TextToSpeech.OnInitListener {
    companion object {
        const val STATUS_CHANNEL_ID = "luna_admin_status"
        const val ORDER_CHANNEL_ID = "luna_admin_new_orders"
        const val PREFS_NAME = "luna_admin_prefs"
        const val LAST_ORDER_ID = "last_order_id"
        private const val POLL_INTERVAL_MS = 15_000L
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private lateinit var monitorHandler: Handler
    private lateinit var monitorThread: HandlerThread
    private var wakeLock: PowerManager.WakeLock? = null
    private var textToSpeech: TextToSpeech? = null
    private var mediaPlayer: MediaPlayer? = null

    private val pollRunnable = object : Runnable {
        override fun run() {
            monitorHandler.post {
                checkLatestOrder()
                monitorHandler.postDelayed(this, POLL_INTERVAL_MS)
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        monitorThread = HandlerThread("LunaOrderMonitor")
        monitorThread.start()
        monitorHandler = Handler(monitorThread.looper)

        val powerManager = getSystemService(Context.POWER_SERVICE) as PowerManager
        wakeLock = powerManager.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "LunaAdmin::OrderMonitor")
        wakeLock?.acquire()

        textToSpeech = TextToSpeech(this, this)
        createChannels()
        startForeground(1001, createStatusNotification())
        pollRunnable.run()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        createChannels()
        startForeground(1001, createStatusNotification())
        return START_STICKY
    }

    override fun onDestroy() {
        monitorHandler.removeCallbacks(pollRunnable)
        monitorThread.quitSafely()
        mediaPlayer?.release()
        textToSpeech?.shutdown()
        wakeLock?.release()
        wakeLock = null
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onInit(status: Int) {
        if (status == TextToSpeech.SUCCESS) {
            textToSpeech?.language = Locale.forLanguageTag("az-AZ")
        }
    }

    private fun createChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val notificationManager =
                getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

            val statusChannel = NotificationChannel(
                STATUS_CHANNEL_ID,
                "Luna Admin status",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Luna sifariş monitorunun daimi statusu"
                setShowBadge(false)
            }
            notificationManager.createNotificationChannel(statusChannel)

            val defaultSound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
            val audioAttributes = AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build()
            val orderChannel = NotificationChannel(
                ORDER_CHANNEL_ID,
                "Yeni sifarişlər",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Yeni Luna sifarişləri üçün xəbərdarlıq"
                enableVibration(true)
                vibrationPattern = longArrayOf(0, 500, 200, 500)
                setSound(defaultSound, audioAttributes)
            }
            notificationManager.createNotificationChannel(orderChannel)
        }
    }

    private fun createStatusNotification(): Notification {
        val launchIntent = Intent(this, MainActivity::class.java)
        val pendingIntent = PendingIntent.getActivity(
            this,
            0,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        return NotificationCompat.Builder(this, STATUS_CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle("Luna Admin")
            .setContentText("Luna Admin aktivdir — sifarişlər izlənilir")
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setContentIntent(pendingIntent)
            .build()
    }

    private fun checkLatestOrder() {
        var connection: HttpURLConnection? = null
        try {
            connection = (URL("https://lunastore0.vercel.app/api/admin/latest-order").openConnection()
                as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 10_000
                readTimeout = 10_000
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Cache-Control", "no-cache")
            }
            if (connection.responseCode != HttpURLConnection.HTTP_OK) return

            val jsonText = connection.inputStream.bufferedReader().use { it.readText() }
            val json = JSONObject(jsonText)
            val id = json.optLong("id", 0L)
            if (id <= 0L) return

            val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val previousId = prefs.getLong(LAST_ORDER_ID, 0L)
            if (previousId == 0L) {
                prefs.edit().putLong(LAST_ORDER_ID, id).apply()
                return
            }
            if (id <= previousId) return

            prefs.edit().putLong(LAST_ORDER_ID, id).apply()
            val name = json.optString("customer_name", "").ifBlank { "Müştəri" }
            val amount = json.optDouble("total_amount", 0.0)
            val amountText = String.format(Locale.US, "%.2f", amount)
            val text = "Sifariş #$id — $name ($amountText ₼)"

            mainHandler.post {
                showOrderNotification(id, text)
                playOrderSound(text)
            }
        } catch (_: Exception) {
            // Temporary network failures are ignored until the next poll.
        } finally {
            connection?.disconnect()
        }
    }

    private fun showOrderNotification(id: Long, text: String) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) != PackageManager.PERMISSION_GRANTED
        ) {
            return
        }

        val launchIntent = Intent(this, MainActivity::class.java)
        val pendingIntent = PendingIntent.getActivity(
            this,
            id.toInt(),
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val notification = NotificationCompat.Builder(this, ORDER_CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle("Yeni sifariş gəldi! 🛍️")
            .setContentText(text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(text))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setVibrate(longArrayOf(0, 500, 200, 500))
            .setAutoCancel(true)
            .setFullScreenIntent(pendingIntent, true)
            .setContentIntent(pendingIntent)
            .build()

        NotificationManagerCompat.from(this).notify(id.toInt(), notification)
    }

    private fun playOrderSound(text: String) {
        val resourceId = resources.getIdentifier("yeni_sifaris", "raw", packageName)
        if (resourceId != 0) {
            try {
                mediaPlayer?.release()
                mediaPlayer = MediaPlayer.create(this, resourceId)
                mediaPlayer?.setOnCompletionListener { player ->
                    player.release()
                    if (mediaPlayer === player) mediaPlayer = null
                }
                mediaPlayer?.start()
                return
            } catch (_: Exception) {
                mediaPlayer = null
            }
        }

        textToSpeech?.speak(
            "Yeni sifariş gəldi. $text",
            TextToSpeech.QUEUE_FLUSH,
            null,
            "luna-new-order"
        )
    }
}
