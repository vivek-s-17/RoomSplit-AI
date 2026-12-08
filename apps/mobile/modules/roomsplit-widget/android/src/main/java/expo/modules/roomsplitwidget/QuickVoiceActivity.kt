package expo.modules.roomsplitwidget

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.view.Gravity
import android.widget.FrameLayout
import android.widget.TextView
import android.widget.Toast
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID

/**
 * Widget mic: a transparent screen that listens, sends the sentence to the quick-expense function with the
 * signed-in session the app last stored, and shows the result. The app UI never opens unless something is
 * missing (no session, no mic permission) or the server needs more detail; then the app takes over.
 * Only the widget starts this (not exported). It listens once per tap and stops on its own.
 */
class QuickVoiceActivity : Activity() {
  private var recognizer: SpeechRecognizer? = null
  private lateinit var label: TextView
  private var finished = false

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    val prefs = getSharedPreferences(QuickAddWidgetProvider.PREFS, Context.MODE_PRIVATE)
    val ready = !prefs.getString(QuickAddWidgetProvider.KEY_TOKEN, null).isNullOrEmpty() &&
      prefs.getLong(QuickAddWidgetProvider.KEY_EXPIRES, 0L) > System.currentTimeMillis() / 1000 + 30 &&
      !prefs.getString(QuickAddWidgetProvider.KEY_ROOM, null).isNullOrEmpty() &&
      checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED &&
      SpeechRecognizer.isRecognitionAvailable(this)
    if (!ready) {
      openApp(null)
      finish()
      return
    }

    label = TextView(this).apply {
      text = "Listening…"
      textSize = 18f
      setTextColor(Color.WHITE)
      gravity = Gravity.CENTER
      setPadding(56, 40, 56, 40)
      background = GradientDrawable().apply { setColor(Color.parseColor("#14102B")); cornerRadius = 48f }
    }
    val root = FrameLayout(this)
    root.addView(label, FrameLayout.LayoutParams(FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.CENTER))
    root.setOnClickListener { finish() } // a tap outside cancels
    setContentView(root)
    listen()
  }

  private fun listen() {
    val r = SpeechRecognizer.createSpeechRecognizer(this)
    recognizer = r
    r.setRecognitionListener(object : RecognitionListener {
      override fun onResults(results: Bundle?) {
        val text = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.trim().orEmpty()
        if (text.isEmpty()) giveUp("Nothing was heard") else submit(text)
      }
      override fun onPartialResults(partial: Bundle?) {
        partial?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.let { label.text = it }
      }
      override fun onError(error: Int) = giveUp("Didn't catch that")
      override fun onReadyForSpeech(params: Bundle?) {}
      override fun onBeginningOfSpeech() {}
      override fun onRmsChanged(rmsdB: Float) {}
      override fun onBufferReceived(buffer: ByteArray?) {}
      override fun onEndOfSpeech() {}
      override fun onEvent(eventType: Int, params: Bundle?) {}
    })
    r.startListening(
      Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
        putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
        putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault().toLanguageTag())
      },
    )
  }

  private fun giveUp(message: String) {
    if (finished) return
    Toast.makeText(this, message, Toast.LENGTH_SHORT).show()
    finish()
  }

  private fun submit(text: String) {
    label.text = "Saving…"
    val prefs = getSharedPreferences(QuickAddWidgetProvider.PREFS, Context.MODE_PRIVATE)
    prefs.edit().putString(QuickAddWidgetProvider.KEY_STATUS, "processing").putLong(QuickAddWidgetProvider.KEY_STATUS_AT, System.currentTimeMillis()).apply()
    QuickAddWidgetProvider.refresh(this)
    Thread {
      val result = try { post(prefs, text) } catch (e: Exception) { null }
      runOnUiThread { handle(prefs, text, result) }
    }.start()
  }

  private fun post(prefs: android.content.SharedPreferences, text: String): JSONObject? {
    val body = JSONObject()
      .put("idempotency_key", UUID.randomUUID().toString())
      .put("source", "widget_voice")
      .put("room_id", prefs.getString(QuickAddWidgetProvider.KEY_ROOM, null))
      .put("client_date", SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date()))
      .put("transcript", text)
      .put("receipt", JSONObject.NULL)
      .put("force_duplicate", false)
      .put("answer", JSONObject.NULL)
    val conn = URL(prefs.getString(QuickAddWidgetProvider.KEY_URL, "") + "/functions/v1/quick-expense").openConnection() as HttpURLConnection
    try {
      conn.requestMethod = "POST"
      conn.connectTimeout = 15_000
      conn.readTimeout = 20_000
      conn.doOutput = true
      conn.setRequestProperty("Content-Type", "application/json")
      conn.setRequestProperty("Authorization", "Bearer " + prefs.getString(QuickAddWidgetProvider.KEY_TOKEN, ""))
      conn.setRequestProperty("apikey", prefs.getString(QuickAddWidgetProvider.KEY_APIKEY, "") ?: "")
      conn.outputStream.use { it.write(body.toString().toByteArray()) }
      if (conn.responseCode != 200) return null
      return JSONObject(conn.inputStream.bufferedReader().readText())
    } finally {
      conn.disconnect()
    }
  }

  private fun handle(prefs: android.content.SharedPreferences, text: String, result: JSONObject?) {
    if (finished) return
    val edit = prefs.edit().putLong(QuickAddWidgetProvider.KEY_STATUS_AT, System.currentTimeMillis())
    if (result?.optString("status") == "saved") {
      val s = result.getJSONObject("summary")
      val paise = s.getLong("amount_paise")
      val amount = if (paise % 100 == 0L) "₹${paise / 100}" else String.format(Locale.US, "₹%.2f", paise / 100.0)
      val line = listOf(amount, s.optString("paid_by_name"), s.optString("name")).filter { it.isNotBlank() }.joinToString(" · ")
      edit.putString(QuickAddWidgetProvider.KEY_LATEST, line.take(120)).putString(QuickAddWidgetProvider.KEY_STATUS, "saved").apply()
      QuickAddWidgetProvider.refresh(this)
      Toast.makeText(this, "Saved $line. Undo it in the app.", Toast.LENGTH_LONG).show()
    } else {
      // Needs a detail, is a duplicate, was rejected, or the network failed: the app finishes it.
      edit.putString(QuickAddWidgetProvider.KEY_STATUS, "failed").apply()
      QuickAddWidgetProvider.refresh(this)
      Toast.makeText(this, "Needs a detail. Opening RoomSplit.", Toast.LENGTH_SHORT).show()
      openApp(text)
    }
    finish()
  }

  private fun openApp(text: String?) {
    val uri = "roomsplit://quick-capture?mode=voice" + if (text != null) "&text=" + Uri.encode(text) else "&autostart=1"
    startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(uri)).setPackage(packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  }

  override fun finish() {
    finished = true
    recognizer?.destroy()
    recognizer = null
    super.finish()
  }
}
