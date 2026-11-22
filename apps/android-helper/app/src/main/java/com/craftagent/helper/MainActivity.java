package com.craftagent.helper;

import android.app.Activity;
import android.content.ComponentName;
import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.inputmethod.InputMethodManager;

/**
 * A window for the platform's input-method chooser, and nothing else.
 *
 * `showInputMethodPicker` is ignored unless the calling app has a window in front (measured: from
 * the accessibility service it silently does nothing, and from an activity that calls `finish()`
 * before the window is up it does the same). So the tile brings this up — translucent, out of
 * recents, no UI — waits for the window to settle, asks for the chooser, and gets out of the way.
 */
public class MainActivity extends Activity {

    private static final long SHOW_DELAY_MS = 350L;
    private static final long CLOSE_DELAY_MS = 2_500L;

    /**
     * Which screen to bring up.
     *
     * `am` cannot build the `ComponentName` extra the accessibility detail page wants, so this
     * activity is the only thing on the device that can ask for *this service's* page rather than
     * the long list of every accessibility service installed.
     */
    private static final String EXTRA_ACTION = "craft.action";
    private static final String ACTION_PICKER = "picker";
    private static final String ACTION_ACCESSIBILITY = "a11y";
    private static final String ACTION_UNLOCK = "unlock";

    private final Handler handler = new Handler(Looper.getMainLooper());

    private boolean accessibilityRequested = false;
    private boolean unlockRequested = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        String requested = getIntent() == null ? null : getIntent().getStringExtra(EXTRA_ACTION);
        accessibilityRequested = ACTION_ACCESSIBILITY.equals(requested);
        unlockRequested = ACTION_UNLOCK.equals(requested);
        handler.postDelayed(new Runnable() {
            @Override
            public void run() {
                if (unlockRequested) {
                    dismissKeyguard();
                    handler.postDelayed(new Runnable() {
                        @Override
                        public void run() {
                            finish();
                        }
                    }, 600L);
                    return;
                }
                if (accessibilityRequested) {
                    showAccessibilityDetail();
                    finish();
                    return;
                }
                showChooser();
                // The chooser is a system window; ours is only the excuse for it. Leaving after a
                // moment keeps recents clean and does not close the dialog.
                handler.postDelayed(new Runnable() {
                    @Override
                    public void run() {
                        finish();
                    }
                }, CLOSE_DELAY_MS);
            }
        }, SHOW_DELAY_MS);
    }

    /**
     * Remove a **swipe-only** keyguard.
     *
     * There is no credential to protect, so dismissing it is the same as the person swiping — and it
     * spares them a trip to the phone for something the app may do. A secure lock is refused here
     * on purpose: bypassing it would be a different act, not a convenience.
     */
    private void dismissKeyguard() {
        try {
            android.app.KeyguardManager keyguard =
                    (android.app.KeyguardManager) getSystemService(KEYGUARD_SERVICE);
            if (keyguard == null || keyguard.isKeyguardSecure()) return;
            if (keyguard.isKeyguardLocked()) {
                keyguard.requestDismissKeyguard(this, null);
            }
        } catch (Throwable ignored) {}
    }

    /** This service's own accessibility page, with the switch that turns it on. */
    private void showAccessibilityDetail() {
        try {
            Intent detail = new Intent(
                    // The constant is `Settings.ACTION_ACCESSIBILITY_DETAILS_SETTINGS`; spelled out
                    // because this SDK stub does not carry the field, and the value is stable.
                    "android.settings.ACCESSIBILITY_DETAILS_SETTINGS");
            detail.putExtra(
                    Intent.EXTRA_COMPONENT_NAME,
                    new ComponentName(this, CraftAccessibilityService.class));
            detail.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(detail);
        } catch (Throwable t) {
            // Older platforms have no detail page; the list is the honest fallback.
            try {
                startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            } catch (Throwable ignored) {}
        }
    }

    private void showChooser() {
        try {
            InputMethodManager imm =
                    (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
            if (imm != null) {
                imm.showInputMethodPicker();
            }
        } catch (Throwable ignored) {}
    }

    @Override
    protected void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        super.onDestroy();
    }
}
