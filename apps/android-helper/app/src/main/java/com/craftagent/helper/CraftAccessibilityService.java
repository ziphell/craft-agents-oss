package com.craftagent.helper;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.AccessibilityServiceInfo;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInfo;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.util.Log;
import android.view.accessibility.AccessibilityEvent;

/**
 * Craft non-exclusive Accessibility Service with foreground keep-alive support.
 *
 * Runs concurrently with any Android UI testing framework (Mobly, Appium, Espresso)
 * without monopolizing Android's singleton UiAutomationService connection.
 *
 * The service subscribes to window-state changes only: that is the single event it
 * uses (to remember the foreground package / activity), and anything wider costs
 * CPU and battery on a device that is idle between tasks.
 */
public class CraftAccessibilityService extends AccessibilityService {

    private static final String TAG = "CraftA11yService";
    public static final int DEFAULT_PORT = 18888;
    /**
     * Bumped whenever the HTTP contract changes in a way an older host cannot use.
     * 2: token authentication, byte-accurate bodies, visible-only dumps, fields=.
     * 3: input method commands (ime_status / ime_commit / ime_key).
     */
    public static final int PROTOCOL_VERSION = 3;
    // Channel importance is frozen by Android once a channel exists, so a quieter
    // channel needs a new id; the pre-1.1.3 channel is deleted on start.
    private static final String LEGACY_CHANNEL_ID = "craft_helper_channel";
    private static final String CHANNEL_ID = "craft_helper_quiet";
    private static final int NOTIFICATION_ID = 18888;

    private static volatile CraftAccessibilityService instance;
    /** Whether `startForeground` has been called, so a refresh never starts a service twice. */
    private volatile boolean foregroundStarted = false;
    private android.content.BroadcastReceiver imeChangeReceiver;

    private volatile String currentPackageName = "";
    private volatile String currentActivityName = "";
    private CommandServer server;

    public static CraftAccessibilityService getInstance() {
        return instance;
    }

    public String getCurrentPackageName() {
        return currentPackageName;
    }

    public String getCurrentActivityName() {
        return currentActivityName;
    }

    /** Installed helper versionCode, or -1 when the package manager cannot answer. */
    @SuppressWarnings("deprecation")
    public long getVersionCode() {
        try {
            PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                return info.getLongVersionCode();
            }
            return info.versionCode;
        } catch (Throwable t) {
            return -1L;
        }
    }

    public String getVersionName() {
        try {
            PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
            return info.versionName == null ? "" : info.versionName;
        } catch (Throwable t) {
            return "";
        }
    }

    @Override
    public void onServiceConnected() {
        super.onServiceConnected();
        instance = this;
        Log.i(TAG, "CraftAccessibilityService connected");

        // 1. Start foreground service to resist low-memory killer on aggressive custom ROMs
        startForegroundNotification();
        watchInputMethod();
        ScreenKeeper.start(this);

        // 2. Dynamically enforce flags to guarantee compatibility across custom OEM ROMs
        try {
            AccessibilityServiceInfo info = getServiceInfo();
            if (info == null) {
                info = new AccessibilityServiceInfo();
            }
            info.eventTypes = AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED;
            info.feedbackType = AccessibilityServiceInfo.FEEDBACK_GENERIC;
            info.notificationTimeout = 100;
            info.flags |= AccessibilityServiceInfo.FLAG_RETRIEVE_INTERACTIVE_WINDOWS
                    | AccessibilityServiceInfo.FLAG_REPORT_VIEW_IDS;
            // Not-important views are what UIAutomator's compressed dump leaves out;
            // keep them out here too so both backends describe the same tree.
            info.flags &= ~AccessibilityServiceInfo.FLAG_INCLUDE_NOT_IMPORTANT_VIEWS;
            setServiceInfo(info);
            Log.i(TAG, "AccessibilityServiceInfo flags dynamically enforced");
        } catch (Throwable t) {
            Log.w(TAG, "Failed to dynamically configure AccessibilityServiceInfo", t);
        }

        // 3. Start local loopback command server
        if (server != null) {
            server.shutdown();
            server = null;
        }

        server = new CommandServer(this, DEFAULT_PORT);
        server.setDaemon(true);
        server.start();
        Log.i(TAG, "CommandServer started on port " + DEFAULT_PORT);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        return START_STICKY;
    }

    @SuppressWarnings("deprecation")
    private void startForegroundNotification() {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                try {
                    nm.deleteNotificationChannel(LEGACY_CHANNEL_ID);
                } catch (Throwable ignored) {}
                // Ask for IMPORTANCE_MIN (no sound, collapsed in the shade). Android raises
                // foreground-service channels to LOW at most, which is still silent. The
                // notification exists only to keep the service alive on aggressive ROMs;
                // it must not look like something the person needs to act on.
                NotificationChannel channel = new NotificationChannel(
                        CHANNEL_ID,
                        "Craft helper",
                        NotificationManager.IMPORTANCE_MIN
                );
                channel.setDescription("Shown while the Craft helper is installed on this device");
                channel.setShowBadge(false);
                nm.createNotificationChannel(channel);
            }

            Notification.Builder builder;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                builder = new Notification.Builder(this, CHANNEL_ID);
            } else {
                builder = new Notification.Builder(this);
            }

            boolean craftIme = isCraftImeSelected();
            if (craftIme) {
                // The phone's keyboard is Craft's right now. That is a change to something the
                // person uses all day and they may want it back mid-session, so the notification
                // says it and taps through to the input-method settings — the one place the
                // change can be undone without Craft's help.
                builder.setContentTitle("Craft 正在使用自己的输入法")
                        .setContentText("打字由 Craft 输入法提交。此通知通往输入法设置。")
                        .setStyle(new Notification.BigTextStyle().bigText(
                                "Craft 用这个输入法把你在电脑上打的字送到手机输入框，因此手机键盘"
                                + "不会遮挡画面。想换回自己的键盘：从这条通知进入设置，启用并选择"
                                + "另一个；Craft 不会把它改回来。"))
                        .setContentIntent(inputMethodSettingsIntent());
            } else {
                builder.setContentTitle("Craft helper is running")
                        .setContentText("Lets Craft read this screen and type text you enter on your computer.")
                        .setStyle(new Notification.BigTextStyle().bigText(
                                "Installed by Craft to read the screen layout and to write text you "
                                + "type on your computer. It answers only on this device (127.0.0.1:"
                                + DEFAULT_PORT + "), only to the computer connected over USB debugging "
                                + "that holds the session token, and it sends nothing anywhere. Remove "
                                + "it any time from Settings > Apps."));
            }
            builder.setSmallIcon(android.R.drawable.stat_notify_sync)
                    .setOngoing(true);
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
                builder.setPriority(Notification.PRIORITY_MIN);
            }

            if (Build.VERSION.SDK_INT >= 34) {
                startForeground(NOTIFICATION_ID, builder.build(), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(NOTIFICATION_ID, builder.build(), 0);
            } else {
                startForeground(NOTIFICATION_ID, builder.build());
            }
            foregroundStarted = true;
            Log.i(TAG, "Foreground keep-alive notification active");
        } catch (Throwable t) {
            Log.w(TAG, "Foreground notification start skipped or deferred: " + t.getMessage());
        }
    }

    /** Whether the phone is currently typing through Craft's input method. */
    private boolean isCraftImeSelected() {
        try {
            String current = android.provider.Settings.Secure.getString(
                    getContentResolver(),
                    android.provider.Settings.Secure.DEFAULT_INPUT_METHOD);
            return current != null
                    && current.startsWith(getPackageName() + "/")
                    && current.contains("CraftImeService");
        } catch (Throwable t) {
            return false;
        }
    }

    /** Straight to the screen where another keyboard can be chosen. */
    private android.app.PendingIntent inputMethodSettingsIntent() {
        Intent settings = new Intent(android.provider.Settings.ACTION_INPUT_METHOD_SETTINGS);
        settings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? android.app.PendingIntent.FLAG_UPDATE_CURRENT | android.app.PendingIntent.FLAG_IMMUTABLE
                : android.app.PendingIntent.FLAG_UPDATE_CURRENT;
        return android.app.PendingIntent.getActivity(this, NOTIFICATION_ID, settings, flags);
    }

    /**
     * Redraw the notification for the current input method.
     *
     * Called when the platform reports a change and whenever the host talks: between those two,
     * the notification and the phone agree about who is typing, whichever way it was switched.
     */
    public void refreshNotification() {
        if (!foregroundStarted) return;
        startForegroundNotification();
    }

    @SuppressWarnings("deprecation")
    private void stopForegroundNotification() {
        foregroundStarted = false;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE);
            } else {
                stopForeground(true);
            }
        } catch (Throwable ignored) {}
    }

    /**
     * Follow the input method as the person changes it.
     *
     * The pane is not the only hand on this phone: someone may pick it up mid-session and switch
     * back to their own keyboard — possibly a different one than Craft displaced. Listening is how
     * the notification stays true instead of describing the state the pane started with.
     */
    private void watchInputMethod() {
        try {
            imeChangeReceiver = new android.content.BroadcastReceiver() {
                @Override
                public void onReceive(Context context, Intent intent) {
                    refreshNotification();
                    // The same events that redraw the notification also end a waiting `/state`
                    // request, which is what makes a switch visible in the pane at once instead of
                    // at the next poll.
                    CommandServer.stateChanged();
                    // A screen that just went dark is woken here rather than at the next tick: the
                    // tick is every five seconds, and ten seconds of blackness is indistinguishable
                    // from a keeper that stopped working.
                    if (Intent.ACTION_SCREEN_OFF.equals(intent.getAction())) {
                        ScreenKeeper.wakeNow(context);
                    }
                }
            };
            IntentFilter filter = new IntentFilter(Intent.ACTION_INPUT_METHOD_CHANGED);
            // Screen and keyguard changes arrive the same way, and they drive the same badge and
            // the same banner — one counter covers both.
            filter.addAction(Intent.ACTION_SCREEN_ON);
            filter.addAction(Intent.ACTION_SCREEN_OFF);
            filter.addAction(Intent.ACTION_USER_PRESENT);
            filter.addAction(Intent.ACTION_SCREEN_OFF);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(imeChangeReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
            } else {
                registerReceiver(imeChangeReceiver, filter);
            }
        } catch (Throwable t) {
            Log.w(TAG, "could not watch input method changes: " + t.getMessage());
        }
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        if (event == null) return;
        if (event.getEventType() == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
            CharSequence pkg = event.getPackageName();
            CharSequence cls = event.getClassName();
            if (pkg != null) currentPackageName = pkg.toString();
            if (cls != null) currentActivityName = cls.toString();
        }
    }

    @Override
    public void onInterrupt() {
        Log.w(TAG, "CraftAccessibilityService interrupted");
    }

    @Override
    public void onDestroy() {
        super.onDestroy();
        Log.i(TAG, "CraftAccessibilityService destroyed");
        ScreenKeeper.stop();
        if (imeChangeReceiver != null) {
            try {
                unregisterReceiver(imeChangeReceiver);
            } catch (Throwable ignored) {}
            imeChangeReceiver = null;
        }
        stopForegroundNotification();
        if (server != null) {
            server.shutdown();
            server = null;
        }
        if (instance == this) {
            instance = null;
        }
    }
}
