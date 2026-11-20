package com.craftagent.helper;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

/**
 * Receives the host's session token.
 *
 * The receiver is guarded in the manifest by
 * {@code android.permission.DUMP}, a permission ordinary apps cannot hold but the
 * adb shell user does, so only something with adb access to the device can set
 * (or clear) the token. It is DUMP rather than WRITE_SECURE_SETTINGS because
 * vendor ROMs (MIUI / HyperOS) strip the latter from the adb shell user, which
 * dropped the broadcast silently and left the helper answering 401 forever.
 *
 * <pre>
 * adb shell am broadcast -n com.craftagent.helper/.TokenReceiver \
 *     -a com.craftagent.helper.SET_TOKEN --es token &lt;hex&gt;
 * </pre>
 */
public class TokenReceiver extends BroadcastReceiver {

    private static final String TAG = "CraftTokenReceiver";
    public static final String ACTION_SET_TOKEN = "com.craftagent.helper.SET_TOKEN";
    public static final String EXTRA_TOKEN = "token";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || !ACTION_SET_TOKEN.equals(intent.getAction())) {
            return;
        }
        String value = intent.getStringExtra(EXTRA_TOKEN);
        TokenStore.set(value);
        Log.i(TAG, TokenStore.isSet() ? "Session token set" : "Session token cleared");
    }
}
