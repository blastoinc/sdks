package com.blastoinc.android

import android.app.Activity
import android.app.AlertDialog
import android.graphics.Bitmap
import android.graphics.Canvas
import android.view.WindowManager
import android.widget.*
import java.io.ByteArrayOutputStream

class BlastoFeedbackSheet(private val client: BlastoClient) {
    fun show(activity: Activity) {
        runCatching {
            val title = EditText(activity).apply { hint = "Title" }
            val description = EditText(activity).apply { hint = "Details" }
            val feature = CheckBox(activity).apply { text = "Feature request" }
            val screenshot = CheckBox(activity).apply { text = "Include screenshot of the app" }
            val form = LinearLayout(activity).apply {
                orientation = LinearLayout.VERTICAL
                listOf(title, description, feature, screenshot).forEach { addView(it) }
            }
            AlertDialog.Builder(activity).setTitle("Send feedback").setView(form)
                .setNegativeButton("Cancel", null).setPositiveButton("Send") { _, _ ->
                    runCatching {
                        val png = if (screenshot.isChecked) capture(activity) else null
                        val summary = title.text.toString()
                        val details = description.text.toString()
                        if (feature.isChecked) client.submitFeatureRequest(summary, details, png)
                        else client.submitBug(summary, details, png)
                    }
                }.show()
        }
    }

    private fun capture(activity: Activity): ByteArray? = runCatching {
        if ((activity.window.attributes.flags and WindowManager.LayoutParams.FLAG_SECURE) != 0) return null
        val view = activity.window.decorView
        val scale = minOf(1f, 1280f / maxOf(view.width, view.height))
        val bitmap = Bitmap.createBitmap((view.width * scale).toInt(), (view.height * scale).toInt(), Bitmap.Config.ARGB_8888)
        try {
            view.draw(Canvas(bitmap).apply { scale(scale, scale) })
            ByteArrayOutputStream().use {
                bitmap.compress(Bitmap.CompressFormat.PNG, 100, it)
                it.toByteArray()
            }
        } finally { bitmap.recycle() }
    }.getOrNull()
}
