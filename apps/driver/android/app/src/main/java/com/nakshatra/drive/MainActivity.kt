package com.nakshatra.drive

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.functions.FirebaseFunctions
import com.google.firebase.messaging.FirebaseMessaging

class MainActivity : ComponentActivity() {
    private val requestCode = 410
    private val notificationRequestCode = 411
    private lateinit var status: TextView
    private lateinit var email: EditText
    private lateinit var password: EditText
    private lateinit var fullName: EditText
    private val auth by lazy { FirebaseAuth.getInstance() }
    private val functions by lazy { FirebaseFunctions.getInstance() }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(40, 48, 40, 40) }
        root.addView(TextView(this).apply { text = "Drive · Driver"; textSize = 26f })
        fullName = EditText(this).apply { hint = "Full name (for new Driver registration)" }
        email = EditText(this).apply { hint = "Email address"; inputType = 33 }
        password = EditText(this).apply { hint = "Password"; inputType = 129 }
        status = TextView(this).apply { text = "Sign in or request Driver access."; textSize = 14f; setPadding(0, 20, 0, 20) }
        root.addView(fullName); root.addView(email); root.addView(password)
        root.addView(Button(this).apply { text = "Sign in"; setOnClickListener { signIn() } })
        root.addView(Button(this).apply { text = "Create Driver account"; setOnClickListener { register() } })
        root.addView(Button(this).apply { text = "Enable notifications"; setOnClickListener { requestNotificationPermission() } })
        root.addView(Button(this).apply { text = "Enable location tracking"; setOnClickListener { requestTrackingPermissions() } })
        root.addView(status)
        setContentView(root)
        updateStatus()
    }

    private fun signIn() {
        val mail = email.text.toString().trim()
        val pass = password.text.toString()
        if (mail.isBlank() || pass.isBlank()) { status.text = "Enter your email and password."; return }
        auth.signInWithEmailAndPassword(mail, pass).addOnSuccessListener {
            updateStatus()
        }.addOnFailureListener { status.text = "Sign-in failed: ${it.localizedMessage}" }
    }

    private fun register() {
        val name = fullName.text.toString().trim()
        val mail = email.text.toString().trim()
        val pass = password.text.toString()
        if (name.isBlank() || mail.isBlank() || pass.length < 8) {
            status.text = "Enter your name, email and a password of at least 8 characters."
            return
        }
        auth.createUserWithEmailAndPassword(mail, pass).addOnSuccessListener {
            val profile = hashMapOf("displayName" to name, "phone" to "")
            functions.getHttpsCallable("registerDriverProfile").call(profile)
                .addOnSuccessListener { status.text = "Access request sent. Wait for Owner approval before tracking can start."; registerPushToken() }
                .addOnFailureListener { status.text = "Account created, but access request failed: ${it.localizedMessage}" }
        }.addOnFailureListener { status.text = "Registration failed: ${it.localizedMessage}" }
    }

    private fun updateStatus() {
        status.text = if (auth.currentUser == null) "Not signed in. Create a Driver account or sign in." else
            "Signed in as ${auth.currentUser?.email}. New accounts must be approved by the Owner."
        if (auth.currentUser != null) registerPushToken()
    }

    private fun registerPushToken() {
        FirebaseMessaging.getInstance().token
            .addOnSuccessListener { token ->
                functions.getHttpsCallable("registerDeviceToken")
                    .call(mapOf("token" to token, "platform" to "android"))
            }
    }

    private fun requestTrackingPermissions() {
        if (auth.currentUser == null) { status.text = "Sign in with your Driver account first."; return }
        val permissions = listOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
        val missing = permissions.filter { ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED }
        if (missing.isNotEmpty()) ActivityCompat.requestPermissions(this, missing.toTypedArray(), requestCode)
        else startTracking()
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == notificationRequestCode) {
            val granted = Build.VERSION.SDK_INT < 33 ||
                ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
            status.text = if (granted) "Notifications enabled. Driver alerts can appear on this device."
                else "Notifications are disabled. You can enable them later in Android Settings."
        } else if (requestCode == this.requestCode) {
            val fine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
            val coarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
            if (fine || coarse) startTracking() else status.text = "Location permission not granted. Tracking is off."
        }
    }

    private fun requestNotificationPermission() {
        if (Build.VERSION.SDK_INT < 33) {
            status.text = "Android notification permission is not required on this version."
            return
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) {
            status.text = "Notifications are already enabled on this device."
            return
        }
        ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.POST_NOTIFICATIONS), notificationRequestCode)
    }

    private fun startTracking() {
        ContextCompat.startForegroundService(this, Intent(this, LocationTrackingService::class.java))
        status.text = "Tracking service requested. Check the persistent notification."
    }
}
