package com.craftagent.helper;

import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.KeyEvent;
import android.view.inputmethod.InputConnection;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;

/**
 * The seam between the input method and the HTTP server.
 *
 * An input method is the only component that can put text into *any* focused field: it commits
 * through {@link InputConnection}, the same door typing goes through, so a field that refuses
 * accessibility actions (Chrome's address bar) still takes its text. That is why this exists at
 * all — `ACTION_SET_TEXT` covers ordinary fields, and this covers the rest.
 *
 * The connection belongs to the main thread, so every call here posts to it and waits, the way
 * {@code GestureController.setClipboard} does. Nothing is retried: a field with no connection is a
 * fact, not a race.
 */
public final class ImeBridge {

    private static final String TAG = "CraftImeBridge";
    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static final long CALL_TIMEOUT_MS = 1500L;

    /** The running input method, or null when Android has not instantiated it. */
    private static volatile InputMethodServiceHolder holder;

    /** When the host last talked to the server, so the keyboard can come back on its own. */
    private static final AtomicLong LAST_HOST_CONTACT = new AtomicLong(0L);

    private ImeBridge() {}

    /** What the input method publishes about itself — kept minimal on purpose. */
    interface InputMethodServiceHolder {
        /** Commit text at the cursor. */
        boolean commit(String text);

        /** Delete the character before the cursor. */
        boolean deleteBack();

        /** Send a bare key event (enter, for instance). */
        boolean sendKey(int keyCode);
    }

    static void attach(InputMethodServiceHolder service) {
        holder = service;
    }

    static void detach(InputMethodServiceHolder service) {
        if (holder == service) {
            holder = null;
        }
    }

    /** The host reached the server; while it keeps doing so the keyboard stays out of the way. */
    public static void hostContact() {
        LAST_HOST_CONTACT.set(System.currentTimeMillis());
    }

    /**
     * Whether Craft was here recently enough to still be driving.
     *
     * This is what keeps the phone usable when Craft is not: an input method with no keyboard is
     * indistinguishable from a broken phone, so after a minute of silence the method shows its own
     * way out instead of pretending the host is still there.
     */
    public static boolean hostPresent() {
        long last = LAST_HOST_CONTACT.get();
        return last != 0L && System.currentTimeMillis() - last < 60_000L;
    }

    public static boolean available() {
        return holder != null;
    }

    public static boolean commit(String text) {
        return call(new Call() {
            @Override
            public boolean run(InputMethodServiceHolder target) {
                return target.commit(text);
            }
        });
    }

    public static boolean deleteBack() {
        return call(new Call() {
            @Override
            public boolean run(InputMethodServiceHolder target) {
                return target.deleteBack();
            }
        });
    }

    public static boolean sendKey(final int keyCode) {
        return call(new Call() {
            @Override
            public boolean run(InputMethodServiceHolder target) {
                return target.sendKey(keyCode);
            }
        });
    }

    private interface Call {
        boolean run(InputMethodServiceHolder target);
    }

    private static boolean call(final Call call) {
        final InputMethodServiceHolder target = holder;
        if (target == null) {
            return false;
        }
        final CountDownLatch latch = new CountDownLatch(1);
        final AtomicBoolean ok = new AtomicBoolean(false);
        MAIN.post(new Runnable() {
            @Override
            public void run() {
                try {
                    ok.set(call.run(target));
                } catch (Throwable t) {
                    Log.w(TAG, "input method call failed", t);
                } finally {
                    latch.countDown();
                }
            }
        });
        try {
            latch.await(CALL_TIMEOUT_MS, TimeUnit.MILLISECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        return ok.get();
    }

    /** Builds a key event pair for a bare key press, for the holder's convenience. */
    static boolean sendKeyPair(InputConnection connection, int keyCode) {
        if (connection == null) {
            return false;
        }
        connection.sendKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, keyCode));
        connection.sendKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, keyCode));
        return true;
    }
}
