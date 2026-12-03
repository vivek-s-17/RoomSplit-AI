package expo.modules.roomsplitwidget

import android.content.Context
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** JS bridge for the widget: write what it shows, or wipe it on sign-out. */
class RoomSplitWidgetModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("RoomSplitWidget")

    // latest: null keeps the current line, "" clears it. status: idle | processing | saved | failed.
    Function("update") { latest: String?, status: String ->
      val context = appContext.reactContext
      if (context != null) {
        val edit = context.getSharedPreferences(QuickAddWidgetProvider.PREFS, Context.MODE_PRIVATE).edit()
        if (latest != null) {
          if (latest.isEmpty()) edit.remove(QuickAddWidgetProvider.KEY_LATEST) else edit.putString(QuickAddWidgetProvider.KEY_LATEST, latest.take(120))
        }
        edit.putString(QuickAddWidgetProvider.KEY_STATUS, status)
        edit.putLong(QuickAddWidgetProvider.KEY_STATUS_AT, System.currentTimeMillis())
        edit.apply()
        QuickAddWidgetProvider.refresh(context)
      }
    }

    // Sign-out: remove everything personal from the widget.
    Function("clear") {
      val context = appContext.reactContext
      if (context != null) {
        context.getSharedPreferences(QuickAddWidgetProvider.PREFS, Context.MODE_PRIVATE).edit().clear().apply()
        QuickAddWidgetProvider.refresh(context)
      }
    }
  }
}
