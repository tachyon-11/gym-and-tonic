package expo.modules.circlenfc

import android.content.pm.PackageManager
import android.nfc.NfcAdapter
import android.nfc.tech.IsoDep
import android.os.SystemClock
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.IOException

class CircleNfcModule : Module() {
  @Volatile private var reader: NfcAdapter.ReaderCallback? = null

  private fun stop() {
    CircleTap.offer = null
    val wasReading = reader != null
    reader = null
    val activity = appContext.currentActivity ?: return
    if (wasReading) {
      NfcAdapter.getDefaultAdapter(activity)?.disableReaderMode(activity)
    }
  }

  override fun definition() = ModuleDefinition {
    Name("CircleNfc")
    Events("onCode", "onReadError")

    Function("isSupported") {
      val activity = appContext.currentActivity
      activity != null && NfcAdapter.getDefaultAdapter(activity) != null
    }

    AsyncFunction("share") { code: String, ttl: Int ->
      stop()
      val activity = checkNotNull(appContext.currentActivity)
      check(NfcAdapter.getDefaultAdapter(activity)?.isEnabled == true) { "Turn on NFC or use QR." }
      check(activity.packageManager.hasSystemFeature(PackageManager.FEATURE_NFC_HOST_CARD_EMULATION)) {
        "This phone can’t share a code over NFC. Use QR or let the other phone share."
      }
      check(activity.hasWindowFocus()) { "Open Circle before sharing." }
      require(CircleTap.codePattern.matches(code) && ttl in 1..60000)
      CircleTap.offer = CircleTap.Offer(code, SystemClock.elapsedRealtime() + ttl)
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("read") {
      stop()
      val activity = checkNotNull(appContext.currentActivity)
      val adapter = checkNotNull(NfcAdapter.getDefaultAdapter(activity)) { "NFC unavailable. Use QR." }
      check(adapter.isEnabled) { "Turn on NFC or use QR." }
      check(activity.hasWindowFocus()) { "Open Circle before reading." }
      val callback = object : NfcAdapter.ReaderCallback {
        override fun onTagDiscovered(tag: android.nfc.Tag) {
          if (reader !== this) return
          val iso = IsoDep.get(tag) ?: return
          try {
            val code = iso.use {
              it.connect()
              it.timeout = 1500
              val reply = it.transceive(CircleTap.select)
              if (reply.size != 38 || !reply.takeLast(2).toByteArray().contentEquals(CircleTap.ok)) return
              String(reply, 0, 36, Charsets.US_ASCII)
            }
            if (reader === this && CircleTap.codePattern.matches(code)) sendEvent("onCode", mapOf("code" to code))
          } catch (_: IOException) {
            if (reader === this) sendEvent("onReadError", emptyMap<String, String>())
          }
        }
      }
      reader = callback
      adapter.enableReaderMode(activity, callback,
        NfcAdapter.FLAG_READER_NFC_A or NfcAdapter.FLAG_READER_SKIP_NDEF_CHECK, null)
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("stop") { stop() }.runOnQueue(Queues.MAIN)
    OnActivityEntersBackground { stop() }
    OnActivityDestroys { stop() }
  }
}
