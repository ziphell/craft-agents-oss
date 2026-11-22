package com.craftagent.helper;

import android.graphics.Color;
import android.inputmethodservice.InputMethodService;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;
import android.view.inputmethod.InputMethodManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * The input method Craft types through, with no keyboard of its own.
 *
 * Two problems, one component:
 *
 * - **Every field, not just ordinary ones.** Chrome's address bar refuses `ACTION_SET_TEXT`, and
 *   the accessibility tree offers no other way in. An input method commits through
 *   {@link InputConnection}, which is how typing works, so it works there too.
 * - **Nothing covering the screen.** This method has no input view, so focusing a field on the
 *   phone no longer costs half the picture. That occlusion is what a soft keyboard is *for*, and
 *   while Craft is the one typing it is only in the way.
 *
 * The cost is real and stated in the pane: the phone's keyboard is this one while the pane is
 * open. So the method is not silent about its own exit — when Craft stops talking to the helper
 * (`ImeBridge.hostPresent`), it shows a small panel that switches the person back to their own
 * keyboard. An input method with no keys is indistinguishable from a broken phone, and that is
 * not a state to leave anyone in.
 */
public class CraftImeService extends InputMethodService {

    private static final String TAG = "CraftImeService";

    private final ImeBridge.InputMethodServiceHolder holder =
            new ImeBridge.InputMethodServiceHolder() {
                @Override
                public boolean commit(String text) {
                    InputConnection connection = getCurrentInputConnection();
                    if (connection == null) {
                        return false;
                    }
                    connection.commitText(text, 1);
                    return true;
                }

                @Override
                public boolean deleteBack() {
                    InputConnection connection = getCurrentInputConnection();
                    if (connection == null) {
                        return false;
                    }
                    return connection.deleteSurroundingText(1, 0);
                }

                @Override
                public boolean sendKey(int keyCode) {
                    return ImeBridge.sendKeyPair(getCurrentInputConnection(), keyCode);
                }
            };

    @Override
    public void onCreate() {
        super.onCreate();
        ImeBridge.attach(holder);
    }

    @Override
    public void onDestroy() {
        ImeBridge.detach(holder);
        super.onDestroy();
    }

    @Override
    public void onStartInput(EditorInfo attribute, boolean restarting) {
        super.onStartInput(attribute, restarting);
        // The connection is asked for on each commit instead of cached: Android swaps it when the
        // focused field changes, and a cached one writes into the field that used to be focused.
    }

    /**
     * No keyboard while Craft is driving.
     *
     * `null` means "this method has no input view", which is exactly the intent: the pane is the
     * keyboard. When the host has gone quiet the method offers its escape hatch instead, because
     * a phone whose keyboard silently disappeared is a phone the person cannot use.
     */
    @Override
    public View onCreateInputView() {
        if (ImeBridge.hostPresent()) {
            return null;
        }
        Log.i(TAG, "host is not present; showing the way back to the system keyboard");
        return buildEscapeView();
    }

    @Override
    public boolean onEvaluateInputViewShown() {
        return !ImeBridge.hostPresent();
    }

    /** A panel with one job: put the person's own keyboard back. */
    private View buildEscapeView() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(Color.parseColor("#1B1B1B"));
        root.setPadding(dp(16), dp(12), dp(16), dp(12));

        TextView label = new TextView(this);
        label.setText("Craft Agent 已断开。请切换回原输入法。");
        label.setTextColor(Color.parseColor("#E6E6E6"));
        label.setTextSize(14f);
        root.addView(label, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        Button button = new Button(this);
        button.setText("切换输入法");
        button.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                InputMethodManager imm =
                        (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
                if (imm != null) {
                    imm.showInputMethodPicker();
                }
                // The picker is the platform's own; it is also the only switch an input method may
                // perform, so this hands the decision back rather than making it.
            }
        });
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        params.topMargin = dp(8);
        root.addView(button, params);
        return root;
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
