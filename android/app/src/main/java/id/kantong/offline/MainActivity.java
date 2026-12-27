package id.kantong.offline;

import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import androidx.activity.EdgeToEdge;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    static final String DEFAULT_SURFACE_HEX = "#F4EFE4";
    private static final int DEFAULT_SURFACE_COLOR = 0xFFF4EFE4;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(NotificationCapturePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        applySystemBarColorInternal(DEFAULT_SURFACE_COLOR);

        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            ViewCompat.setOnApplyWindowInsetsListener(contentView, (view, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return windowInsets;
            });
            ViewCompat.requestApplyInsets(contentView);
        }
    }

    void applySystemBarBackground(String hex) {
        int color = parseSurfaceHex(hex);
        runOnUiThread(() -> {
            if (isFinishing() || isDestroyed()) {
                return;
            }
            applySystemBarColorInternal(color);
        });
    }

    private void applySystemBarColorInternal(int color) {
        Window window = getWindow();
        if (window != null) {
            View decorView = window.getDecorView();
            if (decorView != null) {
                decorView.setBackgroundColor(color);
                WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, decorView);
                if (controller != null) {
                    controller.setAppearanceLightStatusBars(true);
                    controller.setAppearanceLightNavigationBars(true);
                }
            }
        }

        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            contentView.setBackgroundColor(color);
        }
    }

    private static int parseSurfaceHex(String hex) {
        if (hex != null) {
            String trimmed = hex.trim();
            if (trimmed.matches("^#[0-9a-fA-F]{6}$")) {
                try {
                    return Color.parseColor(trimmed);
                } catch (IllegalArgumentException ignored) {
                    // Fall back to default cream surface color
                }
            }
        }
        return DEFAULT_SURFACE_COLOR;
    }
}
