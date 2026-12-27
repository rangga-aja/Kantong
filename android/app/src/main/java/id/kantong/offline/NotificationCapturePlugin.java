package id.kantong.offline;

import android.app.Activity;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

@CapacitorPlugin(name = "NotificationCapture")
public class NotificationCapturePlugin extends Plugin {

    private static volatile NotificationCapturePlugin activeInstance;

    @Override
    public void load() {
        super.load();
        activeInstance = this;
    }

    @Override
    protected void handleOnDestroy() {
        if (activeInstance == this) {
            activeInstance = null;
        }
        super.handleOnDestroy();
    }

    @PluginMethod
    public void isPermissionGranted(PluginCall call) {
        Context context = getContext();
        boolean granted = false;

        if (context != null) {
            Set<String> enabledPackages = NotificationManagerCompat.getEnabledListenerPackages(context);
            boolean packageEnabled = enabledPackages != null && enabledPackages.contains(context.getPackageName());

            ComponentName expectedComponent = new ComponentName(context, KantongNotificationListener.class);
            String flat = Settings.Secure.getString(context.getContentResolver(), "enabled_notification_listeners");
            boolean componentEnabled = false;
            if (flat != null && !flat.trim().isEmpty()) {
                String[] entries = flat.split(":");
                for (String entry : entries) {
                    ComponentName parsed = ComponentName.unflattenFromString(entry);
                    if (expectedComponent.equals(parsed)) {
                        componentEnabled = true;
                        break;
                    }
                }
            }

            granted = packageEnabled && componentEnabled;
        }

        JSObject result = new JSObject();
        result.put("granted", granted);
        call.resolve(result);
    }

    @PluginMethod
    public void openPermissionSettings(PluginCall call) {
        Context context = getContext();
        if (context == null) {
            call.reject("Context unavailable");
            return;
        }

        Intent intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);

        try {
            context.startActivity(intent);
        } catch (Exception ignored) {
            Intent fallback = new Intent(
                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.fromParts("package", context.getPackageName(), null)
            );
            fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(fallback);
        }

        JSObject result = new JSObject();
        result.put("opened", true);
        call.resolve(result);
    }

    @PluginMethod
    public void setConfig(PluginCall call) {
        Context context = getContext();
        if (context == null) {
            call.reject("Context unavailable");
            return;
        }

        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        JSArray allowedArray = call.getArray("allowlist");
        if (allowedArray == null) {
            allowedArray = call.getArray("allowedPackages");
        }
        Set<String> allowedPackages = new HashSet<>();

        if (allowedArray != null) {
            for (int i = 0; i < allowedArray.length(); i++) {
                String pkg = allowedArray.optString(i, null);
                if (pkg != null && !pkg.trim().isEmpty()) {
                    allowedPackages.add(pkg.trim().toLowerCase(Locale.ROOT));
                }
            }
        }

        boolean debugCaptureAll = Boolean.TRUE.equals(call.getBoolean("debugCaptureAll", false));
        NotificationQueueStore.setConfig(context, enabled, allowedPackages, debugCaptureAll);

        JSObject result = new JSObject();
        result.put("ok", true);
        call.resolve(result);
    }

    @PluginMethod
    public void getPendingNotifications(PluginCall call) {
        Context context = getContext();
        if (context == null) {
            call.reject("Context unavailable");
            return;
        }

        JSONArray pending = NotificationQueueStore.getPending(context);
        JSArray notifications = new JSArray();
        for (int i = 0; i < pending.length(); i++) {
            Object item = pending.opt(i);
            if (item != null) {
                notifications.put(item);
            }
        }

        JSObject result = new JSObject();
        result.put("notifications", notifications);
        call.resolve(result);
    }

    @PluginMethod
    public void ackPendingNotifications(PluginCall call) {
        Context context = getContext();
        if (context == null) {
            call.reject("Context unavailable");
            return;
        }

        JSArray idsArray = call.getArray("ids");
        Set<String> ids = new HashSet<>();
        if (idsArray != null) {
            for (int i = 0; i < idsArray.length(); i++) {
                String id = idsArray.optString(i, null);
                if (id != null && !id.trim().isEmpty()) {
                    ids.add(id.trim());
                }
            }
        }

        int[] counts = NotificationQueueStore.ackPending(context, ids);

        JSObject result = new JSObject();
        result.put("removed", counts[0]);
        result.put("remaining", counts[1]);
        call.resolve(result);
    }

    @PluginMethod
    public void getDebugLogs(PluginCall call) {
        Context context = getContext();
        if (context == null) {
            call.reject("Context unavailable");
            return;
        }

        JSONArray logs = NotificationQueueStore.getDebugLogs(context);
        JSArray items = new JSArray();
        for (int i = 0; i < logs.length(); i++) {
            Object item = logs.opt(i);
            if (item != null) {
                items.put(item);
            }
        }

        JSObject result = new JSObject();
        result.put("items", items);
        call.resolve(result);
    }

    @PluginMethod
    public void clearDebugLogs(PluginCall call) {
        Context context = getContext();
        if (context == null) {
            call.reject("Context unavailable");
            return;
        }

        NotificationQueueStore.clearDebugLogs(context);

        JSObject result = new JSObject();
        result.put("ok", true);
        call.resolve(result);
    }

    @PluginMethod
    public void getDynamicPalette(PluginCall call) {
        Context context = getContext();
        if (context == null) {
            call.reject("Context unavailable");
            return;
        }

        JSObject result = new JSObject();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            try {
                result.put("supported", true);
                result.put("primary", colorToHex(ContextCompat.getColor(context, android.R.color.system_accent1_600)));
                result.put("primaryDark", colorToHex(ContextCompat.getColor(context, android.R.color.system_accent1_700)));
                result.put("primarySoft", colorToHex(ContextCompat.getColor(context, android.R.color.system_accent1_100)));
                result.put("surface", colorToHex(ContextCompat.getColor(context, android.R.color.system_neutral1_50)));
                result.put("surfaceCard", colorToHex(ContextCompat.getColor(context, android.R.color.system_neutral1_10)));
                result.put("border", colorToHex(ContextCompat.getColor(context, android.R.color.system_neutral2_200)));
                result.put("text", colorToHex(ContextCompat.getColor(context, android.R.color.system_neutral1_900)));
            } catch (Exception ignored) {
                result = new JSObject();
                result.put("supported", false);
            }
        } else {
            result.put("supported", false);
        }
        call.resolve(result);
    }

    @PluginMethod
    public void setSystemBarBackground(PluginCall call) {
        String hex = call.getString("hex", MainActivity.DEFAULT_SURFACE_HEX);
        Activity activity = getActivity();
        if (activity instanceof MainActivity) {
            ((MainActivity) activity).applySystemBarBackground(hex);
        }

        JSObject result = new JSObject();
        result.put("ok", true);
        call.resolve(result);
    }

    private static String colorToHex(int color) {
        return String.format(Locale.ROOT, "#%06X", (0xFFFFFF & color));
    }

    static void emitCaptured(JSONObject item) {
        NotificationCapturePlugin instance = activeInstance;
        if (instance == null || item == null) {
            return;
        }
        try {
            instance.notifyListeners("notificationCaptured", JSObject.fromJSONObject(item));
        } catch (JSONException ignored) {
            // Ignore malformed JSON payloads
        }
    }
}
