package app.morelscout.android;

public final class NavigationPolicyTest {
    private static void check(boolean passed, String label) {
        if (!passed) throw new AssertionError(label);
    }

    public static void main(String[] args) {
        check(NavigationPolicy.appPage(NavigationPolicy.HOME), "home");
        check(NavigationPolicy.appPage(NavigationPolicy.HOME + "index.html?auth=1#fundbuch"), "auth callback and route");
        check(NavigationPolicy.appOrigin("https://sven87-alt.github.io:443"), "explicit TLS port");
        check(NavigationPolicy.https("https://www.openstreetmap.org/") != null, "HTTPS external link");
        for (String invalid : new String[]{
                "http://sven87-alt.github.io/MorelScout/",
                "https://sven87-alt.github.io.evil.example/MorelScout/",
                "https://sven87-alt.github.io@evil.example/MorelScout/",
                "https://user@sven87-alt.github.io/MorelScout/",
                "https://sven87-alt.github.io:444/MorelScout/",
                "https://sven87-alt.github.io/MorelScoutOther/",
                "https://sven87-alt.github.io/MorelScout/%2e%2e/other",
                "https://sven87-alt.github.io/MorelScout/../other",
                "https://sven87-alt.github.io/MorelScout/%5c../other",
                "file:///MorelScout/index.html",
                "javascript:alert(1)",
                "intent://sven87-alt.github.io/MorelScout/"
        }) check(!NavigationPolicy.appPage(invalid), invalid);
        check(!NavigationPolicy.appOrigin(NavigationPolicy.HOME), "origin has no app path");
        check(!NavigationPolicy.appOrigin("https://sven87-alt.github.io/#a"), "origin has no fragment");
        check(NavigationPolicy.allowedFrame("about:blank"), "empty embedded frame");
        check(NavigationPolicy.allowedFrame("about:srcdoc"), "inline embedded frame");
        check(NavigationPolicy.allowedFrame("https://challenges.cloudflare.com/"), "HTTPS widget frame");
        check(!NavigationPolicy.allowedFrame("http://challenges.cloudflare.com/"), "plaintext frame");
        check(!NavigationPolicy.allowedFrame("content://example/private"), "local content frame");
        check(!NavigationPolicy.appPage("about:blank"), "empty frame cannot replace MorelScout");
        check(NavigationPolicy.contactDraft("mailto:morelscout@gmx.de"), "published contact address");
        check(NavigationPolicy.contactDraft("mailto:morelscout@gmx.de?subject=MorelScout&body=Hallo%0AWelt"),
                "existing contact form");
        check(!NavigationPolicy.contactDraft("mailto:another@example.com"), "different recipient");
        check(!NavigationPolicy.contactDraft("mailto:morelscout@gmx.de?subject=x&body=y&bcc=z"),
                "additional recipients");
        check(!NavigationPolicy.appPage("mailto:morelscout@gmx.de"), "contact is never a WebView page");
        System.out.println("NavigationPolicy: 29 checks passed");
    }
}
