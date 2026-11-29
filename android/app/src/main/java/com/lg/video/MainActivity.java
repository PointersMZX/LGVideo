package com.lg.video;

import android.os.Bundle;

import androidx.core.view.WindowCompat;

import com.getcapacitor.BridgeActivity;

import org.json.JSONObject;

/** ★11-30 M3E：主界面状态栏/导航栏跟随应用主题（themes.js 持久化的 theme 键） */
public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(VoidBridgePlugin.class);
        super.onCreate(savedInstanceState);
    }

    @Override
    public void onResume() {
        super.onResume();
        applySystemBarTheme();
    }

    /** 从 settings.json 读主题：浅色=白底黑字，深色=黑底白字；设置页切主题返回时即时生效 */
    private void applySystemBarTheme() {
        try {
            final JSONObject s = new JsonStore(this).readSettings();
            final boolean light = "light".equals(s.optString("theme", "dark"));
            final int barColor = light ? 0xFFFFFFFF : 0xFF000000;
            getWindow().setStatusBarColor(barColor);
            getWindow().setNavigationBarColor(barColor);
            WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView())
                    .setAppearanceLightStatusBars(light);
            WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView())
                    .setAppearanceLightNavigationBars(light);
        } catch (Exception ignored) {
        }
    }
}
