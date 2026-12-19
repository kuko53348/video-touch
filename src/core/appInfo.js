// core/appInfo.js
// One place to fill in when this project is yours: the error report and the
// Settings screen read the same values.
// The versions come from the manifests themselves: package.json is this
// repo's version file (bump it there, not in the code), and the framework
// prints its own in the About modal.
import { version as appVersion } from '../../package.json' with { type: 'json' };

export const APP_NAME = 'Video Touch';
export const APP_VERSION = appVersion;
export const APP_REPO = 'kuko53348/video-touch';
// The community group (one row above Appearance in Settings) and the license
// line in About.
export const APP_COMMUNITY = 'https://chat.whatsapp.com/Jqo7fxMOXXj5bcXpVd8SIE?mode=gi_t';
export const APP_LICENSE = 'MIT';
export const FRAMEWORK_REPO = 'kuko53348/flet-box';
