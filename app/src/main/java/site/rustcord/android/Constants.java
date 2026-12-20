package site.rustcord.android;

public class Constants {
    public static final String USER_AGENT = "RustCord-Android";
    private static final String REPO = "BallisticOK/RustCord";
    private static final String RELEASES_API_URL = "https://api.github.com/repos/" + REPO + "/releases/tags/";

    /** The client. Every push to the main branch updates this release. */
    public static final String CLIENT_RELEASE_API_URL = RELEASES_API_URL + "devbuild";
    public static final String CLIENT_DOWNLOAD_URL = "https://github.com/" + REPO + "/releases/download/devbuild/";
    public static final String COMMIT_URL = "https://github.com/" + REPO + "/commit/";

    /** This app. The release always holds the newest APK. */
    public static final String APP_RELEASE_API_URL = RELEASES_API_URL + "android";
    public static final String APP_RELEASE_PAGE_URL = "https://github.com/" + REPO + "/releases/tag/android";
}
