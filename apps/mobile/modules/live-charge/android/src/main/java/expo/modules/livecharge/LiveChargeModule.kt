package expo.modules.livecharge

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.drawable.Icon
import android.net.Uri
import android.os.Build
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * The running charge as one notification that stays while the car charges: on the lock screen, and on Android 16 and newer as a
 * Live Update (a chip in the status bar with the kWh, and a progress bar). The app and the push task send what it says; this only draws it.
 */
class LiveChargeModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("LiveCharge")

    // title: "Charging · 18.4 kWh"; text: "₹312 · 7.2 kW · WayTara Office"; chip: "18.4 kWh"; progress: 0-100, or below 0 when there is no
    // target; car: the key of the person's car picture (res/drawable-nodpi/car_<key>.webp), "" for none
    Function("show") { title: String, text: String, chip: String, progress: Int, car: String ->
      show(title, text, chip, progress, car)
    }

    Function("clear") {
      manager().cancel(ID)
    }

    // false when the person has turned Live Updates off for the app (Android 16+), or the phone has none
    Function("canPromote") {
      // added in Android 16 (some parts only in 16 QPR2), so an older phone without it simply answers false
      if (Build.VERSION.SDK_INT >= 36) runCatching { manager().canPostPromotedNotifications() }.getOrDefault(false) else false
    }
  }

  private fun manager() = context.getSystemService(NotificationManager::class.java)

  private fun show(title: String, text: String, chip: String, progress: Int, car: String) {
    val nm = manager()
    if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null) {
      nm.createNotificationChannel(
        NotificationChannel(CHANNEL, "Charging now", NotificationManager.IMPORTANCE_LOW).apply {
          description = "The charge that is running: kWh, amount and power, updated while the car charges."
          setShowBadge(false)
          lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        }
      )
    }
    val icon = context.resources.getIdentifier("notification_icon", "drawable", context.packageName)
      .takeIf { it != 0 } ?: context.applicationInfo.icon
    // the person's own car: on the right of the card, and riding along the bar
    val carPicture = car.takeIf { it.matches(Regex("[a-z0-9_]+")) }
      ?.let { context.resources.getIdentifier("car_$it", "drawable", context.packageName) }
      ?.takeIf { it != 0 }
      ?.let { Icon.createWithResource(context, it) }
    val open = context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
      data = Uri.parse("waytaracharge://")
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    }
    val tap = open?.let { PendingIntent.getActivity(context, ID, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT) }

    @Suppress("DEPRECATION")
    val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(context, CHANNEL) else Notification.Builder(context)
    b.setSmallIcon(icon)
      .setColor(GREEN)
      .setContentTitle(title)
      .setContentText(text)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setShowWhen(false)
      .setCategory(Notification.CATEGORY_PROGRESS)
      .setVisibility(Notification.VISIBILITY_PUBLIC)
    tap?.let { b.setContentIntent(it) }
    carPicture?.let { b.setLargeIcon(it) }

    if (Build.VERSION.SDK_INT >= 36) {
      // a Live Update: the bar fills toward the target, with the car's bolt riding on it
      val style = Notification.ProgressStyle()
        .setStyledByProgress(true)
        .setProgressSegments(listOf(Notification.ProgressStyle.Segment(100).setColor(GREEN)))
        .setProgressTrackerIcon(carPicture ?: Icon.createWithResource(context, icon))
      if (progress >= 0) style.setProgress(progress.coerceIn(0, 100)) else style.setProgressIndeterminate(true)
      b.setStyle(style)
      b.setShortCriticalText(chip)
      // the extras key, not setRequestPromotedOngoing(): that method only came with Android 16 QPR2 (36.1)
      b.addExtras(android.os.Bundle().apply { putBoolean(EXTRA_PROMOTE, true) })
    } else if (progress >= 0) {
      b.setProgress(100, progress.coerceIn(0, 100), false)
    } else {
      b.setProgress(0, 0, true)
    }
    nm.notify(ID, b.build())
  }

  companion object {
    private const val CHANNEL = "charging-live"
    private const val ID = 4100
    private val GREEN = Color.parseColor("#22C55E")
    // Notification.EXTRA_REQUEST_PROMOTED_ONGOING: asks Android 16+ to show it as a Live Update
    private const val EXTRA_PROMOTE = "android.requestPromotedOngoing"
  }
}
