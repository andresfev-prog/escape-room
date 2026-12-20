package com.blackoutprotocol.escaperoom;

import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.Window;
import android.view.WindowManager;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

/**
 * Native Android School Kiosk Activity for Blackout Protocol:
 * - Always keeps screen awake during timed 10:00 STEAM escape sessions (FLAG_KEEP_SCREEN_ON)
 * - Enforces true edge-to-edge immersive mode hiding status & navigation bars
 *   with BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE (re-applied on focus & resume)
 * - Uses dark Bunker Industrial window background (#0B0D0F) for zero white flash on startup
 */
public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        window.getDecorView().setBackgroundColor(Color.parseColor("#0B0D0F"));

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams params = window.getAttributes();
            params.layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            window.setAttributes(params);
        }

        WindowCompat.setDecorFitsSystemWindows(window, false);
        enterImmersiveKioskMode();
    }

    @Override
    public void onResume() {
        super.onResume();
        enterImmersiveKioskMode();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            enterImmersiveKioskMode();
        }
    }

    private void enterImmersiveKioskMode() {
        Window window = getWindow();
        if (window == null) return;
        WindowInsetsControllerCompat controller =
            WindowCompat.getInsetsController(window, window.getDecorView());
        if (controller != null) {
            controller.setSystemBarsBehavior(
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            );
            controller.hide(WindowInsetsCompat.Type.systemBars());
        }
    }
}
