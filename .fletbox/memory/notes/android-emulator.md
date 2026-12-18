# Android emulator (Pixel_10a)

- What: the virtual phone is usable for structure and extraction, NOT for playback: the emulator's AOSP WebView fails every googlevideo stream with `MEDIA_ELEMENT_ERROR: Format error` (error 4, networkState 3) because YouTube's URLs require range requests (`rqh=1`), while the same WebView decodes local AAC/H.264 fine and can reach the host. The physical phone plays them.
- Why: verified 2026-12-18 - fresh <audio> with the URL fails the same way, data-URI AAC/H.264 play, no-cors fetch resolves. Also: YouTube may answer LOGIN_REQUIRED to anonymous access from the Mac's IP (the phone on mobile data is not blocked).
- How to apply: use the emulator to check extraction, player structure and UI wiring; test real playback on the owner's phone. Boot: `~/Library/Android/sdk/emulator/emulator -avd Pixel_10a -no-window -no-audio -gpu swiftshader_indirect`, CDP via `adb forward tcp:9223 localabstract:webview_devtools_remote_<pid>`.
