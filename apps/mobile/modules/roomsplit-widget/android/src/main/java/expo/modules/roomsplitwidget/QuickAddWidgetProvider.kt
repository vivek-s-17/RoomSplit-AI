package expo.modules.roomsplitwidget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews

/**
 * Home-screen quick-add widget. It never listens in the background. The mic opens a transparent listening
 * screen (QuickVoiceActivity) that saves without showing the app; the camera opens the app on the
 * quick-capture screen (a user tap, which Android allows from a widget). The app writes the latest expense and a status into SharedPreferences and asks for a refresh.
 */
class QuickAddWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, appWidgetIds: IntArray) {
    for (id in appWidgetIds) manager.updateAppWidget(id, build(context))
  }

  companion object {
    const val PREFS = "roomsplit_widget"
    const val KEY_LATEST = "latest"
    const val KEY_STATUS = "status"
    const val KEY_STATUS_AT = "status_at"
    // Session the app hands over so the mic can save without opening the app. Access token only, never the refresh token.
    const val KEY_TOKEN = "access_token"
    const val KEY_EXPIRES = "expires_at" // epoch seconds
    const val KEY_URL = "supabase_url"
    const val KEY_APIKEY = "supabase_key"
    const val KEY_ROOM = "room_id"

    private const val PROCESSING_MAX_MS = 60_000L
    private const val RESULT_MAX_MS = 10 * 60_000L

    /** Redraws every placed widget. Safe to call when none is placed. */
    fun refresh(context: Context) {
      val manager = AppWidgetManager.getInstance(context)
      val ids = manager.getAppWidgetIds(ComponentName(context, QuickAddWidgetProvider::class.java))
      for (id in ids) manager.updateAppWidget(id, build(context))
    }

    private fun link(context: Context, uri: String, requestCode: Int): PendingIntent {
      val intent = Intent(Intent.ACTION_VIEW, Uri.parse(uri)).apply {
        setPackage(context.packageName) // only this app can answer
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      return PendingIntent.getActivity(context, requestCode, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    private fun statusText(context: Context, status: String?, at: Long): String {
      val age = System.currentTimeMillis() - at
      return when {
        status == "processing" && age < PROCESSING_MAX_MS -> context.getString(R.string.roomsplit_widget_status_processing)
        status == "saved" && age < RESULT_MAX_MS -> context.getString(R.string.roomsplit_widget_status_saved)
        status == "failed" && age < RESULT_MAX_MS -> context.getString(R.string.roomsplit_widget_status_failed)
        else -> "" // stale states fall back to idle, so a killed app cannot leave "Saving…" on screen
      }
    }

    fun build(context: Context): RemoteViews {
      val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      val latest = prefs.getString(KEY_LATEST, null)
      val views = RemoteViews(context.packageName, R.layout.quick_add_widget)

      views.setTextViewText(
        R.id.widget_latest,
        if (latest.isNullOrBlank()) context.getString(R.string.roomsplit_widget_empty) else latest,
      )
      views.setTextViewText(
        R.id.widget_status,
        statusText(context, prefs.getString(KEY_STATUS, null), prefs.getLong(KEY_STATUS_AT, 0L)),
      )
      val mic = Intent(context, QuickVoiceActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      views.setOnClickPendingIntent(R.id.widget_mic, PendingIntent.getActivity(context, 1, mic, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
      views.setOnClickPendingIntent(R.id.widget_camera, link(context, "roomsplit://quick-capture?mode=receipt&autostart=camera", 2))
      return views
    }
  }
}
