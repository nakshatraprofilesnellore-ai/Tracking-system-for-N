package com.nakshatra.drive

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.content.ContextCompat

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        if (intent?.action != Intent.ACTION_BOOT_COMPLETED) return
        // Android may prohibit starting a location foreground service from boot
        // because location is a while-in-use permission. The driver must reopen
        // Drive if the OS does not permit automatic restart.
        if (Build.VERSION.SDK_INT < 34) {
            try {
                ContextCompat.startForegroundService(
                    context,
                    Intent(context, LocationTrackingService::class.java)
                )
            } catch (_: Exception) {
                // Do not bypass Android restrictions; app UI will show tracking status.
            }
        }
    }
}
