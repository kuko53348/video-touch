package com.fletbox.video.touch;

import android.content.Intent;
import android.os.Bundle;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.PluginHandle;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Local plugin: it ships in this app, not in a Capacitor package.
        registerPlugin(NewPipePlugin.class);
        super.onCreate(savedInstanceState);
        captureSharedText(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureSharedText(intent);
        if (getBridge() != null) {
            PluginHandle handle = getBridge().getPlugin("NewPipe");
            if (handle != null && handle.getInstance() instanceof NewPipePlugin) {
                ((NewPipePlugin) handle.getInstance()).emitSharedText();
            }
        }
    }

    /** "Share → Video Touch" from YouTube or any other app lands here. */
    private void captureSharedText(Intent intent) {
        if (intent == null) return;
        String text = intent.getStringExtra(Intent.EXTRA_TEXT);
        if (text == null) text = intent.getStringExtra(Intent.EXTRA_SUBJECT);
        if (text != null) NewPipePlugin.captureSharedText(text);
    }
}
