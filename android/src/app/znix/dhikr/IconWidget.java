package app.znix.dhikr;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

/** A one-cell widget that looks like an app icon, in the exact color of the theme. */
public class IconWidget extends AppWidgetProvider {
    private static final int IMMUTABLE = 1 << 26;   // PendingIntent.FLAG_IMMUTABLE

    static RemoteViews draw(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.icon_widget);
        v.setInt(R.id.back, "setColorFilter", Icons.back(c));
        v.setInt(R.id.moon, "setColorFilter", Icons.moon(c));
        Intent i = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setOnClickPendingIntent(R.id.icon, PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | IMMUTABLE));
        return v;
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) { m.updateAppWidget(ids, draw(c)); }
}
