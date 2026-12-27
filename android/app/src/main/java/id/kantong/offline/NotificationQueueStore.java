package id.kantong.offline;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

final class NotificationQueueStore {

    private static final Object LOCK = new Object();
    private static final String PREFS_NAME = "kantong_notif_prefs";
    private static final String KEY_ENABLED = "enabled";
    private static final String KEY_ALLOWED_PACKAGES = "allowed_packages";
    private static final String KEY_PENDING_QUEUE_JSON = "pending_queue_json";
    private static final String KEY_RECENT_DEDUPE_JSON = "recent_dedupe_json";
    private static final String KEY_DEBUG_CAPTURE_ALL = "debug_capture_all";
    private static final String KEY_DEBUG_LOGS_JSON = "debug_logs_json";

    private static final int MAX_QUEUE_SIZE = 100;
    private static final int MAX_DEDUPE_ENTRIES = 50;
    private static final int MAX_DEBUG_LOGS = 20;
    private static final long DEDUPE_WINDOW_MS = 15_000L;

    private NotificationQueueStore() {}

    private static SharedPreferences getPrefs(Context context) {
        return context.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    static String normalizePackageName(String packageName) {
        if (packageName == null) {
            return "";
        }
        return packageName.trim().toLowerCase(Locale.ROOT);
    }

    static void setConfig(
        Context context,
        boolean enabled,
        Set<String> allowedPackages,
        boolean debugCaptureAll
    ) {
        Set<String> defensiveCopy = new HashSet<>();
        if (allowedPackages != null) {
            for (String pkg : allowedPackages) {
                String normalized = normalizePackageName(pkg);
                if (!normalized.isEmpty()) {
                    defensiveCopy.add(normalized);
                }
            }
        }

        synchronized (LOCK) {
            SharedPreferences prefs = getPrefs(context);
            prefs.edit()
                .putBoolean(KEY_ENABLED, enabled)
                .putStringSet(KEY_ALLOWED_PACKAGES, new HashSet<>(defensiveCopy))
                .putBoolean(KEY_DEBUG_CAPTURE_ALL, debugCaptureAll)
                .commit();
        }
    }

    static boolean isEnabled(Context context) {
        synchronized (LOCK) {
            return getPrefs(context).getBoolean(KEY_ENABLED, false);
        }
    }

    static boolean isDebugCaptureAll(Context context) {
        synchronized (LOCK) {
            return getPrefs(context).getBoolean(KEY_DEBUG_CAPTURE_ALL, false);
        }
    }

    static boolean isPackageAllowed(Context context, String packageName) {
        String normalizedPkg = normalizePackageName(packageName);
        if (normalizedPkg.isEmpty()) {
            return false;
        }
        synchronized (LOCK) {
            Set<String> stored = getPrefs(context).getStringSet(KEY_ALLOWED_PACKAGES, null);
            return containsPackage(stored, normalizedPkg);
        }
    }

    static void appendDebugLog(
        Context context,
        String packageName,
        String title,
        String text,
        long postedAt,
        boolean inAllowlist
    ) {
        if (packageName == null || packageName.trim().isEmpty()) {
            return;
        }
        String safePackage = packageName.trim();
        String safeTitle = title != null ? title.trim() : "";
        String safeText = text != null ? text.trim() : "";
        long timestamp = postedAt > 0L ? postedAt : System.currentTimeMillis();

        JSONObject entry = new JSONObject();
        try {
            entry.put("packageName", safePackage);
            entry.put("title", safeTitle);
            entry.put("text", safeText);
            entry.put("postedAt", timestamp);
            entry.put("inAllowlist", inAllowlist);
        } catch (JSONException ignored) {
            return;
        }

        synchronized (LOCK) {
            SharedPreferences prefs = getPrefs(context);
            JSONArray logs = parseArray(prefs.getString(KEY_DEBUG_LOGS_JSON, "[]"));
            while (logs.length() >= MAX_DEBUG_LOGS) {
                logs.remove(0);
            }
            logs.put(entry);
            prefs.edit()
                .putString(KEY_DEBUG_LOGS_JSON, logs.toString())
                .commit();
        }
    }

    static JSONArray getDebugLogs(Context context) {
        synchronized (LOCK) {
            SharedPreferences prefs = getPrefs(context);
            return parseArray(prefs.getString(KEY_DEBUG_LOGS_JSON, "[]"));
        }
    }

    static void clearDebugLogs(Context context) {
        synchronized (LOCK) {
            getPrefs(context)
                .edit()
                .putString(KEY_DEBUG_LOGS_JSON, "[]")
                .commit();
        }
    }

    static JSONObject enqueueIfAccepted(
        Context context,
        String packageName,
        String title,
        String text,
        long postedAt
    ) {
        if (packageName == null || packageName.trim().isEmpty()) {
            return null;
        }
        String safePackage = packageName.trim();
        String normalizedPkg = normalizePackageName(safePackage);
        if (normalizedPkg.isEmpty()) {
            return null;
        }
        String safeTitle = title != null ? title.trim() : "";
        String safeText = text != null ? text.trim() : "";
        if (safeTitle.isEmpty() && safeText.isEmpty()) {
            return null;
        }

        synchronized (LOCK) {
            SharedPreferences prefs = getPrefs(context);
            if (!prefs.getBoolean(KEY_ENABLED, false)) {
                return null;
            }

            Set<String> storedAllowed = prefs.getStringSet(KEY_ALLOWED_PACKAGES, null);
            if (!containsPackage(storedAllowed, normalizedPkg)) {
                return null;
            }

            long now = System.currentTimeMillis();
            String dedupeKey = normalizedPkg + "|" + normalizeForDedupe(safeTitle) + "|" + normalizeForDedupe(safeText);

            JSONArray existingDedupe = parseArray(prefs.getString(KEY_RECENT_DEDUPE_JSON, "[]"));
            JSONArray prunedDedupe = new JSONArray();
            boolean isDuplicate = false;

            for (int i = 0; i < existingDedupe.length(); i++) {
                JSONObject entry = existingDedupe.optJSONObject(i);
                if (entry == null) {
                    continue;
                }
                long t = entry.optLong("t", 0L);
                String k = entry.optString("k", "");
                if (t > 0L && (now - t) >= 0L && (now - t) <= DEDUPE_WINDOW_MS) {
                    prunedDedupe.put(entry);
                    if (dedupeKey.equals(k)) {
                        isDuplicate = true;
                    }
                }
            }

            if (isDuplicate) {
                prefs.edit()
                    .putString(KEY_RECENT_DEDUPE_JSON, prunedDedupe.toString())
                    .commit();
                return null;
            }

            try {
                JSONObject dedupeEntry = new JSONObject();
                dedupeEntry.put("k", dedupeKey);
                dedupeEntry.put("t", now);
                prunedDedupe.put(dedupeEntry);
            } catch (JSONException ignored) {
                return null;
            }

            while (prunedDedupe.length() > MAX_DEDUPE_ENTRIES) {
                prunedDedupe.remove(0);
            }

            JSONArray queue = parseArray(prefs.getString(KEY_PENDING_QUEUE_JSON, "[]"));
            while (queue.length() >= MAX_QUEUE_SIZE) {
                queue.remove(0);
            }

            JSONObject item = new JSONObject();
            try {
                item.put("id", UUID.randomUUID().toString());
                item.put("packageName", safePackage);
                item.put("title", safeTitle);
                item.put("text", safeText);
                item.put("postedAt", postedAt > 0L ? postedAt : now);
            } catch (JSONException ignored) {
                return null;
            }

            queue.put(item);

            prefs.edit()
                .putString(KEY_PENDING_QUEUE_JSON, queue.toString())
                .putString(KEY_RECENT_DEDUPE_JSON, prunedDedupe.toString())
                .commit();

            return item;
        }
    }

    static JSONArray getPending(Context context) {
        synchronized (LOCK) {
            SharedPreferences prefs = getPrefs(context);
            return parseArray(prefs.getString(KEY_PENDING_QUEUE_JSON, "[]"));
        }
    }

    static int[] ackPending(Context context, Set<String> idsToRemove) {
        Set<String> targetIds = idsToRemove != null ? new HashSet<>(idsToRemove) : new HashSet<>();

        synchronized (LOCK) {
            SharedPreferences prefs = getPrefs(context);
            JSONArray queue = parseArray(prefs.getString(KEY_PENDING_QUEUE_JSON, "[]"));
            if (targetIds.isEmpty() || queue.length() == 0) {
                return new int[] { 0, queue.length() };
            }

            JSONArray remaining = new JSONArray();
            int removed = 0;

            for (int i = 0; i < queue.length(); i++) {
                JSONObject item = queue.optJSONObject(i);
                if (item == null) {
                    continue;
                }
                String id = item.optString("id", "");
                if (!id.isEmpty() && targetIds.contains(id)) {
                    removed++;
                } else {
                    remaining.put(item);
                }
            }

            if (removed > 0) {
                prefs.edit()
                    .putString(KEY_PENDING_QUEUE_JSON, remaining.toString())
                    .commit();
            }

            return new int[] { removed, remaining.length() };
        }
    }

    private static boolean containsPackage(Set<String> stored, String normalizedTarget) {
        if (stored == null || stored.isEmpty() || normalizedTarget.isEmpty()) {
            return false;
        }
        Set<String> copy = new HashSet<>(stored);
        for (String entry : copy) {
            if (normalizedTarget.equals(normalizePackageName(entry))) {
                return true;
            }
        }
        return false;
    }

    private static JSONArray parseArray(String raw) {
        if (raw == null || raw.trim().isEmpty()) {
            return new JSONArray();
        }
        try {
            return new JSONArray(raw);
        } catch (JSONException ignored) {
            return new JSONArray();
        }
    }

    private static String normalizeForDedupe(String value) {
        if (value == null) {
            return "";
        }
        return value.trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
    }
}
