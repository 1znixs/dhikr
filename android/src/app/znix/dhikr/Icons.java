package app.znix.dhikr;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;

/**
 * The launcher icon can only be one that was built into the app, so there is one alias per color and
 * the closest is switched on. The widget has no such limit and is painted in the exact color.
 */
final class Icons {
    private static final String DEFAULT = "d_c08e58";

    private Icons() {}

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("look", Context.MODE_PRIVATE); }
    static int moon(Context c) { return prefs(c).getInt("moon", 0xFFC08E58); }
    static int back(Context c) { return prefs(c).getInt("back", Color.BLACK); }
    static int page(Context c) { return prefs(c).getInt("page", Color.BLACK); }

    static void save(Context c, int moon, int back, int page) {
        prefs(c).edit().putInt("moon", moon).putInt("back", back).putInt("page", page).apply();
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, IconWidget.class));
        if (ids.length > 0) m.updateAppWidget(ids, IconWidget.draw(c));
    }

    /** Names look like d_c08e58: d on black, l on white, then the moon's color. */
    static String closest(String[] names, int moon, int back) {
        char mode = Color.red(back) > 127 ? 'l' : 'd';
        String best = DEFAULT;
        long least = Long.MAX_VALUE;
        for (String n : names) {
            if (n.charAt(0) != mode) continue;
            int c = (int) Long.parseLong(n.substring(2), 16);
            long r = Color.red(c) - Color.red(moon), g = Color.green(c) - Color.green(moon), b = Color.blue(c) - Color.blue(moon);
            long far = r * r + g * g + b * b;
            if (far < least) { least = far; best = n; }
        }
        return best;
    }

    static void apply(Context c) {
        String[] names = c.getResources().getStringArray(R.array.icons);
        String want = closest(names, moon(c), back(c)), now = prefs(c).getString("alias", DEFAULT);
        if (want.equals(now)) return;
        PackageManager pm = c.getPackageManager();
        // the new one first, so the app is never without an icon
        pm.setComponentEnabledSetting(alias(c, want), PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP);
        for (String n : names) {
            if (n.equals(want)) continue;
            int st = pm.getComponentEnabledSetting(alias(c, n));
            boolean on = st == PackageManager.COMPONENT_ENABLED_STATE_ENABLED
                || (st == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT && n.equals(DEFAULT));
            if (on) pm.setComponentEnabledSetting(alias(c, n), PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
        }
        prefs(c).edit().putString("alias", want).commit();
    }

    private static ComponentName alias(Context c, String name) { return new ComponentName(c.getPackageName(), "app.znix.dhikr.icon." + name); }
}
