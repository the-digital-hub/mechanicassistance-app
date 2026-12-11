const fs = require('fs');
const path = require('path');
const { withInfoPlist, withDangerousMod, withXcodeProject } = require('@expo/config-plugins');

/**
 * Expo config plugin for the order Live Activity (iOS).
 *
 *  - Info.plist of the app: NSSupportsLiveActivities (without it ActivityKit refuses to start anything).
 *  - Copies the widget sources into ios/MALiveActivity/: the card (plugins/live-activity/LiveActivityWidget.swift) and
 *    the attributes it shares with the app (modules/live-activity/ios/OrderActivityAttributes.swift), plus an Info.plist.
 *  - Adds the "MALiveActivity" widget-extension target to the Xcode project, embedded in the app and signed with the
 *    app's team. Idempotent: `expo prebuild` without --clean finds the target and leaves it alone.
 *
 * The extension's bundle id is <app bundle id>.LiveActivity; app.json declares it under
 * extra.eas.build.experimental.ios.appExtensions so EAS creates its provisioning profile.
 */

const TARGET = 'MALiveActivity';
const DEFAULT_TEAM = '54CB7356AZ'; // eas.json → submit.production.ios.appleTeamId
const DEPLOYMENT_TARGET = '16.4';

const SOURCES = [
  { from: path.join('plugins', 'live-activity', 'LiveActivityWidget.swift'), to: 'LiveActivityWidget.swift' },
  { from: path.join('modules', 'live-activity', 'ios', 'OrderActivityAttributes.swift'), to: 'OrderActivityAttributes.swift' },
];

const INFO_PLIST = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key><string>$(DEVELOPMENT_LANGUAGE)</string>
  <key>CFBundleDisplayName</key><string>Mechanic Assistance</string>
  <key>CFBundleExecutable</key><string>$(EXECUTABLE_NAME)</string>
  <key>CFBundleIdentifier</key><string>$(PRODUCT_BUNDLE_IDENTIFIER)</string>
  <key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
  <key>CFBundleName</key><string>$(PRODUCT_NAME)</string>
  <key>CFBundlePackageType</key><string>$(PRODUCT_BUNDLE_PACKAGE_TYPE)</string>
  <key>CFBundleShortVersionString</key><string>$(MARKETING_VERSION)</string>
  <key>CFBundleVersion</key><string>$(CURRENT_PROJECT_VERSION)</string>
  <key>NSExtension</key>
  <dict>
    <key>NSExtensionPointIdentifier</key><string>com.apple.widgetkit-extension</string>
  </dict>
</dict>
</plist>
`;

function withLiveActivityInfoPlist(config) {
  return withInfoPlist(config, (cfg) => {
    cfg.modResults.NSSupportsLiveActivities = true;
    return cfg;
  });
}

function withLiveActivityFiles(config) {
  return withDangerousMod(config, [
    'ios',
    (cfg) => {
      const root = cfg.modRequest.projectRoot;
      const dir = path.join(cfg.modRequest.platformProjectRoot, TARGET);
      fs.mkdirSync(dir, { recursive: true });
      for (const { from, to } of SOURCES) {
        fs.copyFileSync(path.join(root, from), path.join(dir, to));
      }
      fs.writeFileSync(path.join(dir, `${TARGET}-Info.plist`), INFO_PLIST);
      return cfg;
    },
  ]);
}

function setOnTargetConfigs(proj, settings) {
  const configs = proj.pbxXCBuildConfigurationSection();
  for (const key of Object.keys(configs)) {
    const c = configs[key];
    if (c && c.buildSettings && c.buildSettings.PRODUCT_NAME === `"${TARGET}"`) {
      Object.assign(c.buildSettings, settings);
    }
  }
}

function withLiveActivityTarget(config) {
  return withXcodeProject(config, (cfg) => {
    const proj = cfg.modResults;
    if (proj.pbxTargetByName(TARGET)) return cfg;

    const bundleId = `${cfg.ios?.bundleIdentifier ?? 'com.mechanicassistance.app'}.LiveActivity`;
    const target = proj.addTarget(TARGET, 'app_extension', TARGET, bundleId);

    // Files: a group in the project tree, then the Sources phase of the new target.
    const files = SOURCES.map((s) => s.to);
    const group = proj.addPbxGroup([...files, `${TARGET}-Info.plist`], TARGET, TARGET);
    const mainGroup = proj.getFirstProject().firstProject.mainGroup;
    proj.addToPbxGroup(group.uuid, mainGroup);
    proj.addBuildPhase(files, 'PBXSourcesBuildPhase', 'Sources', target.uuid);
    proj.addBuildPhase([], 'PBXResourcesBuildPhase', 'Resources', target.uuid);
    proj.addBuildPhase([], 'PBXFrameworksBuildPhase', 'Frameworks', target.uuid);

    // Same version and team as the app, so the extension is accepted next to it.
    const mainSettings = {};
    const configs = proj.pbxXCBuildConfigurationSection();
    for (const key of Object.keys(configs)) {
      const bs = configs[key]?.buildSettings;
      if (bs && bs.PRODUCT_NAME && !String(bs.PRODUCT_NAME).includes(TARGET) && bs.MARKETING_VERSION) {
        Object.assign(mainSettings, bs);
        break;
      }
    }
    setOnTargetConfigs(proj, {
      SWIFT_VERSION: '5.0',
      IPHONEOS_DEPLOYMENT_TARGET: DEPLOYMENT_TARGET,
      TARGETED_DEVICE_FAMILY: '"1,2"',
      CODE_SIGN_STYLE: 'Automatic',
      DEVELOPMENT_TEAM: mainSettings.DEVELOPMENT_TEAM || process.env.APPLE_TEAM_ID || DEFAULT_TEAM,
      MARKETING_VERSION: mainSettings.MARKETING_VERSION || '1.0',
      CURRENT_PROJECT_VERSION: mainSettings.CURRENT_PROJECT_VERSION || '1',
      CLANG_ENABLE_MODULES: 'YES',
      SWIFT_EMIT_LOC_STRINGS: 'YES',
      GENERATE_INFOPLIST_FILE: 'NO',
    });
    return cfg;
  });
}

module.exports = (config) =>
  withLiveActivityTarget(withLiveActivityFiles(withLiveActivityInfoPlist(config)));
