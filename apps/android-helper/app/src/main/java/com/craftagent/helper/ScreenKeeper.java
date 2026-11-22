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
            boolean wanted = ImeBridge.hostPresent();
            if (wanted) {
                acquire(context);
            } else {
                release();
            }
        } catch (Throwable t) {
            Log.w(TAG, "screen keeper step failed: " + t.getMessage());
        }
    }

    @SuppressWarnings("deprecation")
    private static void acquire(Context context) {
        if (wakeLock != null && wakeLock.isHeld()) return;
        PowerManager power = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        if (power == null) return;
        if (power.isInteractive()) {
            // Screen already on: SCREEN_DIM is enough to keep it from timing out, and it does not
            // force full brightness on top of what the person was doing.
            wakeLock = power.newWakeLock(PowerManager.SCREEN_DIM_WAKE_LOCK, "craft:driving");
        } else {
            // Asleep: this is the one that turns it back on.
            wakeLock = power.newWakeLock(
                    PowerManager.SCREEN_BRIGHT_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP,
                    "craft:wake");
        }
        wakeLock.setReferenceCounted(false);
        wakeLock.acquire();
        Log.i(TAG, "screen kept on while Craft drives");
    }

    private static void release() {
        PowerManager.WakeLock lock = wakeLock;
        wakeLock = null;
        if (lock == null) return;
        try {
            if (lock.isHeld()) {
                lock.release();
                Log.i(TAG, "screen keeper released");
            }
        } catch (Throwable ignored) {}
    }
}
