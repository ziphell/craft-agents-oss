package com.craftagent.helper;

import android.app.PendingIntent;
import android.content.Intent;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.provider.Settings;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

/**
 * The way back to a keyboard with keys, as one switch in the shade.
 *
 * Craft's input method has no keys by design, so a phone where it is selected is a phone whose
 * keyboard does nothing — and the person holding it needs a way out that does not involve a
 * computer. A launcher icon would do it, but this app has no business putting one in the drawer;
 * a tile is where a person already looks to flip a phone-level switch, and it can say whether the
 * phone is currently typing through Craft.
 *
 * Tapping it opens the chooser. `showInputMethodPicker` only works while one of our windows is in
 * front, hence the translucent activity behind it.
 */
public class ImeTileService extends TileService {

    @Override
    public void onStartListening() {
        super.onStartListening();
        Tile tile = getQsTile();
        if (tile == null) return;
        tile.setState(craftIsSelected() ? Tile.STATE_ACTIVE : Tile.STATE_INACTIVE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            tile.setSubtitle(craftIsSelected() ? "Craft 正在接管键盘" : "手机自带键盘");
        }
        tile.updateTile();
    }

    @Override
    public void onClick() {
        super.onClick();
        Intent chooser = new Intent(this, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                // From 34 the Intent form is deprecated: the system wants a PendingIntent so it can
                // decide when the activity may actually appear.
                int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
                startActivityAndCollapse(
                        PendingIntent.getActivity(this, 0, chooser, flags));
            } else {
                startActivityAndCollapse(chooser);
            }
        } catch (Throwable ignored) {}
        // The tile's own state follows the phone, not the tap: refresh what it says.
        onStartListening();
    }

    /** Whether the phone is typing through Craft's input method right now. */
    private boolean craftIsSelected() {
        try {
            String current = Settings.Secure.getString(
                    getContentResolver(), Settings.Secure.DEFAULT_INPUT_METHOD);
            return current != null && current.contains("CraftImeService");
        } catch (Throwable t) {
            return false;
        }
    }
}
