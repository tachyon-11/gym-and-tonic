package expo.modules.circlenfc

import android.nfc.cardemulation.HostApduService
import android.os.Bundle
import android.os.SystemClock

internal object CircleTap {
  val select = byteArrayOf(0, 0xA4.toByte(), 4, 0, 8, 0xF0.toByte(), 0x47, 0x54, 0x4F, 0x4E, 0x49, 0x43, 1)
  val ok = byteArrayOf(0x90.toByte(), 0)
  val codePattern = Regex("[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}")
  data class Offer(val code: String, val deadline: Long)

  @Volatile var offer: Offer? = null
}

class CircleNfcService : HostApduService() {
  override fun processCommandApdu(commandApdu: ByteArray, extras: Bundle?): ByteArray {
    val offer = CircleTap.offer
    val select = CircleTap.select
    if (!commandApdu.contentEquals(select) && !commandApdu.contentEquals(select + 0.toByte())) {
      return byteArrayOf(0x6A, 0x82.toByte())
    }
    if (offer == null || SystemClock.elapsedRealtime() >= offer.deadline) {
      return byteArrayOf(0x69, 0x85.toByte())
    }
    return offer.code.toByteArray(Charsets.US_ASCII) + CircleTap.ok
  }

  override fun onDeactivated(reason: Int) = Unit
}
