package site.rustcord.android;

import android.net.Uri;

public final class Utils {
    static boolean isDiscordUrl(Uri url) {
        // The scheme matters: javascript://discord.com/%0a... has Discord's host too
        if (url == null || !"https".equals(url.getScheme())) return false;

        var authority = url.getAuthority();
        if (authority == null) return false;

        switch (authority) {
            case "discord.com":
            case "ptb.discord.com":
            case "canary.discord.com":
                return true;
            default:
                return false;
        }
    }
}
