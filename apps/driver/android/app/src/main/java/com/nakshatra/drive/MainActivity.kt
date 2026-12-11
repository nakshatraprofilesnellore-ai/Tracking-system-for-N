package com.nakshatra.drive

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import com.google.firebase.auth.FirebaseAuth

class MainActivity : ComponentActivity() {
    private val requestCode = 410
    private lateinit var status: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(40, 56, 40, 40)
        }
        val title = TextView(this).apply { text = "Drive · Driver"; textSize = 26f }
        status = TextView(this).apply {
            text = "GPS tracking is not connected. Sign in with your assigned Driver account first."
            textSize = 15f
            setPadding(0, 28, 0, 28)
        }
        val start = Button(this).apply {
            text = "Enable location tracking"
            setOnClickListener { requestTrackingPermissions() }
        }
        root.addView(title); root.addView(status); root.addView(start)
        setContentView(root)
        updateStatus()
    }

    private fun updateStatus() {
        status.text = if (FirebaseAuth.getInstance().currentUser == null) {
            "Not signed in. Driver authentication must be connected before GPS can be submitted."
        } else {
            "Signed in. Grant location permissions to start the visible background tracking service."
        }
    }

    private fun requestTrackingPermissions() {
        if (FirebaseAuth.getInstance().currentUser == null) {
            status.text = "Please sign in with your Driver account before enabling tracking."
            return
        }
        val permissions = mutableListOf(
            Manifest.permission.ACCESS_FINE_LOCATION,
            Manifest.permission.ACCESS_COARSE_LOCATION
        )
        if (Build.VERSION.SDK_INT >= 33) permissions.add(Manifest.permission.POST_NOTIFICATIONS)
        if (Build.VERSION.SDK_INT >= 29) permissions.add(Manifest.permission.ACCESS_BACKGROUND_LOCATION)
        val missing = permissions.filter {
            ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED
        }
        if (missing.isNotEmpty()) {
            ActivityCompat.requestPermissions(this, missing.toTypedArray(), requestCode)
        } else startTracking()
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == this.requestCode) {
            val fine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
            val coarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
            if (fine || coarse) startTracking()
            else status.text = "Location permission was not granted. GPS is not running."
        }
    }

    private fun startTracking() {
        val intent = Intent(this, LocationTrackingService::class.java)
        ContextCompat.startForegroundService(this, intent)
        status.text = "Location service requested. Check the persistent notification for tracking status."
    }
}
