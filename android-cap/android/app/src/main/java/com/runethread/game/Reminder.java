package com.runethread.game;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

// "Come back and play" reminder in the phone's notification shade, every other day.
// Each time the player leaves the game the clock restarts: the first reminder comes 2 days after the last play,
// then one every 2 days until the game is opened again. Opening the game removes a reminder still showing.
// Alarms are lost when the phone restarts, so BOOT_COMPLETED sets the next one again.
public class Reminder extends BroadcastReceiver {

    static final long EVERY_MS = 2L * 24 * 60 * 60 * 1000; // every other day
    private static final String ACTION = "com.runethread.game.REMINDER";
    private static final String CHANNEL = "reminders";
    private static final int NOTE_ID = 1001;

    private static final String[][] TEXTS = {
        { "Daily Quests are waiting", "New quests and free rewards are ready. Come back to Rune Thread!" },
        { "The runes are calling", "Your adventure in Rune Thread continues. Tap to play." },
        { "Free diamonds today", "Claim your daily free rewards in Rune Thread before they reset." },
    };

    /** Sets the next reminder EVERY_MS from now (replaces the one already set). */
    static void schedule(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        am.set(AlarmManager.RTC, System.currentTimeMillis() + EVERY_MS, alarmIntent(c)); // inexact: no exact-alarm permission needed
    }

    /** Removes a reminder still showing (the player is in the game). */
    static void clear(Context c) {
        NotificationManagerCompat.from(c).cancel(NOTE_ID);
    }

    private static PendingIntent alarmIntent(Context c) {
        Intent i = new Intent(c, Reminder.class).setAction(ACTION);
        return PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    @Override
    public void onReceive(Context c, Intent intent) {
        String a = intent.getAction();
        if (ACTION.equals(a)) show(c);
        schedule(c); // the next one in 2 days (also after a phone restart)
    }

    private static void show(Context c) {
        NotificationManagerCompat nm = NotificationManagerCompat.from(c);
        if (!nm.areNotificationsEnabled()) return; // the player said no, or turned them off
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Play reminders", NotificationManager.IMPORTANCE_DEFAULT);
            ch.setDescription("A reminder every other day when you have not played");
            NotificationManager sys = c.getSystemService(NotificationManager.class);
            if (sys != null) sys.createNotificationChannel(ch);
        }
        String[] t = TEXTS[(int) ((System.currentTimeMillis() / EVERY_MS) % TEXTS.length)];
        Intent open = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent tap = PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_rune)
            .setContentTitle(t[0])
            .setContentText(t[1])
            .setStyle(new NotificationCompat.BigTextStyle().bigText(t[1]))
            .setContentIntent(tap)
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT);
        try { nm.notify(NOTE_ID, b.build()); } catch (SecurityException ignored) { } // permission taken away meanwhile
    }
}
