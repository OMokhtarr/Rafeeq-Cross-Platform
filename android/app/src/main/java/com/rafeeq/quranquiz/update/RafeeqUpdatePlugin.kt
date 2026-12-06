package com.rafeeq.quranquiz.update

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.install.model.UpdateAvailability

/**
 * RafeeqUpdatePlugin — tells JS whether Google Play offers a newer Rafeeq.
 *
 * JS → Native:
 *   check()     — { available, availableVersionCode? } from Play's In-App
 *                 Updates; never rejects (a sideloaded build, no Play Store or
 *                 no network all answer { available: false })
 *   openStore() — opens Rafeeq's Play Store page
 *
 * Detection only: the update itself happens on the Play Store page, not
 * through Play's flexible/immediate in-app flows.
 */
@CapacitorPlugin(name = "RafeeqUpdate")
class RafeeqUpdatePlugin : Plugin() {

    @PluginMethod
    fun check(call: PluginCall) {
        val unavailable = JSObject().put("available", false)
        try {
            AppUpdateManagerFactory.create(context).appUpdateInfo
                .addOnSuccessListener { info ->
                    if (info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE) {
                        call.resolve(
                            JSObject()
                                .put("available", true)
                                .put("availableVersionCode", info.availableVersionCode()),
                        )
                    } else {
                        call.resolve(unavailable)
                    }
                }
                .addOnFailureListener { call.resolve(unavailable) }
        } catch (e: Exception) {
            call.resolve(unavailable)
        }
    }

    @PluginMethod
    fun openStore(call: PluginCall) {
        val pkg = context.packageName
        try {
            launch(Uri.parse("market://details?id=$pkg"))
        } catch (e: ActivityNotFoundException) {
            try {
                launch(Uri.parse("https://play.google.com/store/apps/details?id=$pkg"))
            } catch (e: ActivityNotFoundException) {
                // No store and no browser: nothing left to open.
            }
        }
        call.resolve()
    }

    private fun launch(uri: Uri) {
        context.startActivity(Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
}
