package com.lg.video;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.view.View;
import android.view.animation.AccelerateInterpolator;
import android.view.animation.OvershootInterpolator;

/**
 * ★11-30 M3E 换代：原生侧 Material 3 Expressive token 与形状/动效帮助类。
 *
 * 零新依赖（不引 Material 库）：GradientDrawable/RippleDrawable 做形状与状态层，
 * OvershootInterpolator 做弹簧按压回弹。
 *
 * 色彩：M3 角色角色表（纯黑白基底——用户定案深色=#000/浅色=#fff），primary =
 * 用户自定义强调色（payload 传入；容器色由强调色运行时调和衍生，与 themes.js 同参数）。
 */
final class Ui {

    // ── M3 色彩角色（当前主题套） ──
    final int surface, surfaceLow, surfaceC, surfaceHigh, surfaceHighest;
    final int onSurface, onSurfaceVariant, outline, outlineVariant;
    final int primary, onPrimary, primaryContainer, onPrimaryContainer;
    final int secondaryContainer, onSecondaryContainer;
    final int error, onError;
    final int statePress;
    final boolean light;

    static final int ACCENT_DEFAULT = 0xFF8B30D6;

    private final Context ctx;

    private Ui(Context ctx, boolean light, int accent) {
        this.ctx = ctx;
        this.light = light;
        if (light) {
            surface = 0xFFFFFFFF;
            surfaceLow = 0xFFF6F6F6;
            surfaceC = 0xFFEFEFEF;
            surfaceHigh = 0xFFE6E6E6;
            surfaceHighest = 0xFFDCDCDC;
            onSurface = 0xFF141414;
            onSurfaceVariant = 0xFF6F6F6F;
            outline = 0xFF7A7A7A;
            outlineVariant = 0x24000000;
            secondaryContainer = 0xFFD9D9D9;
            onSecondaryContainer = 0xFF1D1D1D;
            error = 0xFFB3261E;
            onError = 0xFFFFFFFF;
            statePress = 0x1F000000;
            primaryContainer = blend(accent, 0xFFFFFFFF, 0.16f);
            onPrimaryContainer = blend(accent, 0xFF000000, 0.45f);
        } else {
            surface = 0xFF000000;
            surfaceLow = 0xFF0B0B0B;
            surfaceC = 0xFF121212;
            surfaceHigh = 0xFF1A1A1A;
            surfaceHighest = 0xFF242424;
            onSurface = 0xFFF2F2F2;
            onSurfaceVariant = 0xFF9A9A9A;
            outline = 0xFF8A8A8A;
            outlineVariant = 0x24FFFFFF;
            secondaryContainer = 0xFF2E2E2E;
            onSecondaryContainer = 0xFFE8E8E8;
            error = 0xFFFFB4AB;
            onError = 0xFF5C1109;
            statePress = 0x24FFFFFF;
            primaryContainer = blend(accent, 0xFF1A1A1A, 0.30f);
            onPrimaryContainer = blend(accent, 0xFFFFFFFF, 0.45f);
        }
        primary = accent;
        onPrimary = 0xFFFFFFFF;
    }

    static Ui dark(Context c, int accent) { return new Ui(c, false, accent); }

    static Ui light(Context c, int accent) { return new Ui(c, true, accent); }

    /** payload accent 字串（#RRGGBB/RRGGBB）→ int；非法回落默认强调色 */
    static int parseAccent(String raw) {
        if (raw == null) return ACCENT_DEFAULT;
        String h = raw.trim().replace("#", "");
        if (h.length() == 3) {
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < 3; i++) { char c = h.charAt(i); sb.append(c).append(c); }
            h = sb.toString();
        }
        try {
            if (h.length() == 6) return 0xFF000000 | (int) Long.parseLong(h, 16);
        } catch (Exception ignored) {
        }
        return ACCENT_DEFAULT;
    }

    /** RGB 线性混色（t = top 占比），primary 容器色衍生用（与 themes.js mix 同参） */
    static int blend(int base, int top, float t) {
        int r = Math.round(Color.red(base) + (Color.red(top) - Color.red(base)) * t);
        int g = Math.round(Color.green(base) + (Color.green(top) - Color.green(base)) * t);
        int b = Math.round(Color.blue(base) + (Color.blue(top) - Color.blue(base)) * t);
        return 0xFF000000 | (r << 16) | (g << 8) | b;
    }

    int dp(int v) {
        return Math.round(v * ctx.getResources().getDisplayMetrics().density);
    }

    // ── M3E 形状（radius 999 = 全胶囊惯用法） ──

    /** 全胶囊填充面 */
    GradientDrawable pill(int fill) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(fill);
        d.setCornerRadius(dp(999));
        return d;
    }

    /** 全胶囊填充 + 描边（未选中 chip 等） */
    GradientDrawable pill(int fill, int strokeColor, int strokeDp) {
        GradientDrawable d = pill(fill);
        d.setStroke(dp(strokeDp), strokeColor);
        return d;
    }

    /** 任意圆角填充面 */
    GradientDrawable rounded(int fill, int radiusDp) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(fill);
        d.setCornerRadius(dp(radiusDp));
        return d;
    }

    /** 状态层：RippleDrawable（内容 + 全胶囊波纹遮罩）——M3 pressed state layer */
    Drawable ripple(Drawable content, int rippleColor) {
        GradientDrawable mask = pill(0xFFFFFFFF);
        return new RippleDrawable(ColorStateList.valueOf(rippleColor), content, mask);
    }

    Drawable ripplePill(int fill, int rippleColor) {
        return ripple(pill(fill), rippleColor);
    }

    Drawable ripplePill(int fill, int strokeColor, int strokeDp, int rippleColor) {
        return ripple(pill(fill, strokeColor, strokeDp), rippleColor);
    }

    // ── M3E 弹簧按压：快缩 + Overshoot 过冲弹回 ──

    static void bounce(View v) {
        v.animate().scaleX(0.92f).scaleY(0.92f).setDuration(60)
                .setInterpolator(new AccelerateInterpolator())
                .withEndAction(() -> v.animate().scaleX(1f).scaleY(1f).setDuration(230)
                        .setInterpolator(new OvershootInterpolator(2.5f)).start())
                .start();
    }

    /** click + 弹簧按压二合一（弹回只在 view 已附着时生效，动画框架自行处理） */
    static void bindBounce(View v, View.OnClickListener l) {
        v.setOnClickListener(w -> {
            bounce(v);
            l.onClick(w);
        });
    }
}
