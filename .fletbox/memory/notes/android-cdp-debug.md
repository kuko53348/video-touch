# Inspecting the APK over adb (CDP)

- What: a release APK is not debuggable, so the WebView has no DevTools socket. Temporarily add `debuggable true` to the `release` buildType, build with `npm run android:sign` (same release key → installs in place, keeps data), then: `adb forward tcp:9333 localabstract:webview_devtools_remote_$PID` and drive `http://127.0.0.1:9333/json`. **Remove the flag and rebuild** when the debugging session ends.
- Why: 2026-12-17, finding why video played audio only: the phone's WebView, its media codecs and the plugin calls could only be measured with CDP.
- How to apply: MIUI blocks `adb shell input` (INJECT_EVENTS), so drive the UI through CDP; media pauses while `document.visibilityState` is hidden (phone locked) and resumes on the next gesture.
