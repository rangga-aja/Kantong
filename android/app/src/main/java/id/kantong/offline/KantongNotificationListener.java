package id.kantong.offline;

import android.app.Notification;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.json.JSONObject;

public class KantongNotificationListener extends NotificationListenerService {

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null) {
            return;
        }

        Notification notification = sbn.getNotification();
        if (notification == null) {
            return;
        }

        String pkg = sbn.getPackageName();
        if (pkg == null || pkg.trim().isEmpty() || getPackageName().equalsIgnoreCase(pkg.trim())) {
            return;
        }

        if (sbn.isOngoing()) {
            return;
        }

        int flags = notification.flags;
        if (
            (flags & Notification.FLAG_ONGOING_EVENT) != 0 ||
            (flags & Notification.FLAG_FOREGROUND_SERVICE) != 0 ||
            (flags & Notification.FLAG_GROUP_SUMMARY) != 0
        ) {
            return;
        }

        if (!NotificationQueueStore.isEnabled(this)) {
            return;
        }

        boolean inAllowlist = NotificationQueueStore.isPackageAllowed(this, pkg);
        String lowerPkg = pkg.trim().toLowerCase(Locale.ROOT);
        boolean isSystemPkg =
            lowerPkg.equals("android") ||
            lowerPkg.startsWith("com.android.") ||
            lowerPkg.startsWith("com.google.android.gms");
        boolean shouldDebugLog = inAllowlist || (NotificationQueueStore.isDebugCaptureAll(this) && !isSystemPkg);

        if (!inAllowlist && !shouldDebugLog) {
            return;
        }

        Bundle extras = notification.extras;
        if (extras == null) {
            return;
        }

        String title = extractText(extras.getCharSequence(Notification.EXTRA_TITLE));
        String body = buildBody(extras);

        if (title.isEmpty() && body.isEmpty()) {
            return;
        }

        long postedAt = sbn.getPostTime() > 0L ? sbn.getPostTime() : System.currentTimeMillis();

        if (shouldDebugLog) {
            NotificationQueueStore.appendDebugLog(this, pkg, title, body, postedAt, inAllowlist);
        }

        if (inAllowlist) {
            JSONObject item = NotificationQueueStore.enqueueIfAccepted(this, pkg, title, body, postedAt);
            if (item != null) {
                NotificationCapturePlugin.emitCaptured(item);
            }
        }
    }

    private static String buildBody(Bundle extras) {
        List<String> segments = new ArrayList<>();
        appendUniqueSegment(segments, extractText(extras.getCharSequence(Notification.EXTRA_BIG_TEXT)));
        appendUniqueSegment(segments, extractText(extras.getCharSequence(Notification.EXTRA_TEXT)));
        appendUniqueSegment(segments, extractText(extras.getCharSequence(Notification.EXTRA_SUB_TEXT)));

        CharSequence[] textLines = extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES);
        if (textLines != null) {
            for (CharSequence line : textLines) {
                appendUniqueSegment(segments, extractText(line));
            }
        }

        if (segments.isEmpty()) {
            return "";
        }
        return String.join(" ", segments);
    }

    private static void appendUniqueSegment(List<String> segments, String candidate) {
        if (candidate == null || candidate.isEmpty()) {
            return;
        }
        String normalizedCandidate = candidate.toLowerCase(Locale.ROOT);
        for (String existing : segments) {
            if (existing.toLowerCase(Locale.ROOT).contains(normalizedCandidate)) {
                return;
            }
        }
        segments.add(candidate);
    }

    private static String extractText(CharSequence value) {
        if (value == null) {
            return "";
        }
        return value.toString().trim();
    }
}
