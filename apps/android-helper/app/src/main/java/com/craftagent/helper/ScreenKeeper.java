package com.craftagent.helper;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Log;

/**
 * Keeps the phone's screen on while Craft is driving it.
 *
 * scrcpy asks for this itself, by writing `Settings.Global.STAY_ON_WHILE_PLUGGED_IN` — which needs
 * `WRITE_SECURE_SETTINGS`, which MIUI withholds from the shell. The server catches that failure and
 * says nothing, so the phone sleeps on its own timer and the pane fills with black frames and a
 * status bar: the picture is faithful, the screen is just off (measured on the M2011J18C).
 *
 * A wake lock does the same job without touching settings. `ACQUIRE_CAUSES_WAKEUP` is what turns a
 * sleeping display back on, and the lock is held only while the host is actually talking — the same
 * silence rule the input method follows, so an app that dies cannot leave a phone with its screen
 * stuck on.
 */
public final class ScreenKeeper {

    private static final String TAG = "CraftScreenKeeper";
    private static final long CHECK_INTERVAL_MS = 5_000L;

    private static Handler handler;
    private static PowerManager.WakeLock wakeLock;
    /** Whether the held lock is the kind that turns a dark screen back on. */
    private static boolean wakeLockCanWake = false;
    private static boolean watching = false;

    private ScreenKeeper() {}

    /** Start following the host, once per process. */
    public static synchronized void start(final Context context) {
        if (watching) return;
        watching = true;
        handler = new Handler(Looper.getMainLooper());
        final Context app = context.getApplicationContext();
        handler.post(new Runnable() {
            @Override
            public void run() {
                sync(app);
                if (handler != null) {
                    handler.postDelayed(this, CHECK_INTERVAL_MS);
                }
            }
        });
    }

    /**
     * Wake the display now, without waiting for the next tick.
     *
     * The tick runs every five seconds, so a screen that went dark just after one would stay dark
     * until the next — up to ten seconds, which reads as "it will not wake any more" (用户报告).
     * The phone already tells us the moment it sleeps (the same broadcast that redraws the
     * notification), so the wake is driven by that event and the tick becomes only a safety net.
     */
    public static void wakeNow(Context context) {
        try {
            if (!CommandServer.isWatching() || !ImeBridge.hostPresent()) return;
            PowerManager power = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
            if (power == null || power.isInteractive()) return;
            release();
            acquireWake(context, power);
        } catch (Throwable t) {
            Log.w(TAG, "immediate wake failed: " + t.getMessage());
        }
    }

    /** Stop watching and let the screen behave normally again. */
    public static synchronized void stop() {
        watching = false;
        if (handler != null) {
            handler.removeCallbacksAndMessages(null);
            handler = null;
        }
        release();
    }

    /**
     * One decision, made from the same fact the input method uses: did the host talk recently?
     *
     * A screen that is already on is left alone — waking costs a flash of brightness, and the point
     * is to stop the display sleeping, not to announce anything.
     */
    private static void sync(Context context) {
        try {
            // Both: a pane says it is watching, and the host is still alive to say so. The second
            // half only covers a desktop that died without telling us.
            if (!CommandServer.isWatching() || !ImeBridge.hostPresent()) {
                release();
                return;
            }
            PowerManager power = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
            if (power == null) return;
            boolean interactive = power.isInteractive();
            boolean held = wakeLock != null && wakeLock.isHeld();
            // The decision is re-made every tick, from what the display is doing *now*.
            //
            // This used to short-circuit on "a lock is already held", which meant a dim lock taken
            // while the screen was on stayed the only lock forever: the person pressed power, the
            // display went dark, and every later tick saw a held lock and did nothing. Measured:
            // eight seconds of pings with a dark screen and no wake (用户报告). The lock has to be
            // *upgraded* when the screen goes off, so "held" is not the question — "held and able
            // to wake" is.
            if (interactive) {
                if (held && !wakeLockCanWake) return;
                release();
                acquireDim(context, power);
            } else {
                if (held && wakeLockCanWake) return;
                release();
                acquireWake(context, power);
            }
        } catch (Throwable t) {
            Log.w(TAG, "screen keeper step failed: " + t.getMessage());
        }
    }

    /** Screen already on: enough to keep it from timing out, without forcing brightness up. */
    @SuppressWarnings("deprecation")
    private static void acquireDim(Context context, PowerManager power) {
        wakeLock = power.newWakeLock(PowerManager.SCREEN_DIM_WAKE_LOCK, "craft:driving");
        wakeLockCanWake = false;
        wakeLock.setReferenceCounted(false);
        wakeLock.acquire();
        Log.i(TAG, "screen kept on while Craft drives");
    }

    /** Screen dark: this is the one that turns it back on. */
    @SuppressWarnings("deprecation")
    private static void acquireWake(Context context, PowerManager power) {
        wakeLock = power.newWakeLock(
                PowerManager.SCREEN_BRIGHT_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP,
                "craft:wake");
        wakeLockCanWake = true;
        wakeLock.setReferenceCounted(false);
        wakeLock.acquire();
        Log.i(TAG, "screen woken because Craft is driving");
    }

    private static void release() {
        PowerManager.WakeLock lock = wakeLock;
        wakeLock = null;
        wakeLockCanWake = false;
        if (lock == null) return;
        try {
            if (lock.isHeld()) {
                lock.release();
                Log.i(TAG, "screen keeper released");
            }
        } catch (Throwable ignored) {}
    }
}
