package io.github.guyp2k.rabbitholetv

import android.view.KeyEvent

data class PointerMove(val x: Float, val y: Float, val scroll: Float)

object Pointer {
    private const val STEP = 12f
    private const val FASTEST = 44f

    fun isArrow(keyCode: Int): Boolean = direction(keyCode) != null

    fun step(repeat: Int): Float = minOf(FASTEST, STEP + repeat * 3f)

    fun move(x: Float, y: Float, keyCode: Int, repeat: Int, width: Float, height: Float): PointerMove {
        val (dx, dy) = direction(keyCode) ?: return PointerMove(x, y, 0f)
        val distance = step(repeat)
        val wantedY = y + dy * distance
        val newY = wantedY.coerceIn(0f, height - 1f)
        return PointerMove((x + dx * distance).coerceIn(0f, width - 1f), newY, if (newY == wantedY) 0f else dy * distance * 2)
    }

    private fun direction(keyCode: Int): Pair<Int, Int>? = when (keyCode) {
        KeyEvent.KEYCODE_DPAD_LEFT -> -1 to 0
        KeyEvent.KEYCODE_DPAD_RIGHT -> 1 to 0
        KeyEvent.KEYCODE_DPAD_UP -> 0 to -1
        KeyEvent.KEYCODE_DPAD_DOWN -> 0 to 1
        else -> null
    }
}
