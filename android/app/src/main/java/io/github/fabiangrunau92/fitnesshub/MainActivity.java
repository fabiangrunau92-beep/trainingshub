package io.github.fabiangrunau92.fitnesshub;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(WidgetBridgePlugin.class);
        registerPlugin(FhNativePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // große Systemschrift nur gedämpft übernehmen (max. 115 %), sonst brechen Kacheln und Zahlen um
        try {
            android.webkit.WebSettings ws = getBridge().getWebView().getSettings();
            ws.setTextZoom(Math.min(ws.getTextZoom(), 115));
        } catch (Exception e) {
            // WebView noch nicht bereit
        }
    }
}
