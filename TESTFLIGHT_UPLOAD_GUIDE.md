# iOS Clean Build & TestFlight Upload Guide

This guide documents the exact steps and commands used to clean, archive, and upload **OneClickToShop** (`com.oneclick.shop`, Team `Q36Q3DNV8N`) to TestFlight / App Store Connect.

---

## Prerequisites

- **Xcode** installed with the Apple Developer account for team `Q36Q3DNV8N` signed in (**Xcode → Settings → Accounts**).
- Dependencies already installed (`yarn install` and `yarn podinstall` / `pod install` in `ios/` if JS/native dependencies changed).
- Export compliance is already configured in `ios/OneClickToShop/Info.plist`:
  ```xml
  <key>ITSAppUsesNonExemptEncryption</key>
  <false/>
  ```

---

## Step 1: Check and Bump the Build Number

App Store Connect rejects duplicate build numbers under the same version. Check the current version (`MARKETING_VERSION`) and build number (`CURRENT_PROJECT_VERSION`):

```bash
grep -E "CURRENT_PROJECT_VERSION|MARKETING_VERSION" ios/OneClickToShop.xcodeproj/project.pbxproj
```

Increment `CURRENT_PROJECT_VERSION` (for both `Debug` and `Release` build configurations) in:
- `ios/OneClickToShop.xcodeproj/project.pbxproj`

For example, bump `CURRENT_PROJECT_VERSION = 80;` to `81` (or bump `MARKETING_VERSION` if releasing a new app version).

---

## Step 2: Clean the Build Folder

Run `xcodebuild clean` on the workspace and remove any previous local `.xcarchive`:

```bash
rm -rf ios/build/OneClickToShop.xcarchive
cd ios && xcodebuild \
  -workspace OneClickToShop.xcworkspace \
  -scheme OneClickToShop \
  clean
```

Expected output ends with:
```text
** CLEAN SUCCEEDED **
```

---

## Step 3: Build the Release Archive (`.xcarchive`)

Build a Release archive targeting generic iOS (`arm64`):

```bash
cd ios && xcodebuild \
  -workspace OneClickToShop.xcworkspace \
  -scheme OneClickToShop \
  -configuration Release \
  -destination 'generic/platform=iOS' \
  -archivePath build/OneClickToShop.xcarchive \
  archive \
  -allowProvisioningUpdates
```

Expected output ends with:
```text
** ARCHIVE SUCCEEDED **
```

### Verify Archive Info (Optional)

Confirm the version, build number, bundle ID, and team in the generated archive:

```bash
/usr/libexec/PlistBuddy -c "Print" ios/build/OneClickToShop.xcarchive/Info.plist
```

---

## Step 4: Upload to TestFlight

You can upload either **via CLI (`xcodebuild -exportArchive`)** or **via the Xcode Organizer UI**.

### Option A: Upload Directly via CLI (Automated)

1. Create an `ExportOptions.plist` file (for example at `/tmp/ExportOptions.plist`):

   ```xml
   <?xml version="1.0" encoding="UTF-8"?>
   <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
   <plist version="1.0">
   <dict>
   	<key>destination</key>
   	<string>upload</string>
   	<key>method</key>
   	<string>app-store-connect</string>
   	<key>signingStyle</key>
   	<string>automatic</string>
   	<key>stripSwiftSymbols</key>
   	<true/>
   	<key>teamID</key>
   	<string>Q36Q3DNV8N</string>
   	<key>uploadSymbols</key>
   	<true/>
   </dict>
   </plist>
   ```

2. Export and upload the archive to App Store Connect:

   ```bash
   xcodebuild -exportArchive \
     -archivePath ios/build/OneClickToShop.xcarchive \
     -exportOptionsPlist /tmp/ExportOptions.plist \
     -exportPath /tmp/OneClickToShopExport \
     -allowProvisioningUpdates
   ```

Expected output ends with:
```text
Progress 100%: Uploaded package is processing.
Progress 100%: Upload succeeded.
Uploaded OneClickToShop
** EXPORT SUCCEEDED **
```

> **Note:** If you see an `App Store Connect Warning` mentioning `SDK version issue... Starting April 2027, iOS and iPadOS apps must be built with the iOS 27 SDK or later`, it is only an advance notice from Apple and does not affect the upload or TestFlight.

### Option B: Register & Upload via Xcode Organizer (Manual UI)

1. Copy the archive into Xcode's Archives directory and open it in Xcode Organizer:

   ```bash
   ARCHIVE_DIR=~/Library/Developer/Xcode/Archives/$(date +"%Y-%m-%d")
   mkdir -p "$ARCHIVE_DIR"
   cp -R ios/build/OneClickToShop.xcarchive "$ARCHIVE_DIR/OneClickToShop.xcarchive"
   open -a Xcode "$ARCHIVE_DIR/OneClickToShop.xcarchive"
   ```

2. In **Xcode Organizer**:
   - Select the newly created archive.
   - Click **Distribute App**.
   - Select **TestFlight & App Store** → **Upload**.
   - Keep **Automatically manage signing** selected and click **Upload**.

---

## Step 5: Move the Build to "Testing" in App Store Connect

1. Open [App Store Connect](https://appstoreconnect.apple.com) → **1 Click** → **TestFlight**.
2. Wait **5–15 minutes** for the build status to transition from **Processing** to **Ready to Submit**.
3. Ensure the build is added to a tester group so testers can install it:
   - **Internal Testing:** Add the build to your internal group(s) (or enable **Automatic Distribution** in the group settings) — the status changes immediately to **Testing**.
   - **External Testing:** Add the build to your external group, enter **What to Test**, and click **Submit for Review** (requires Apple Beta App Review before changing to **Testing**).

---

## Quick Copy-Paste All-in-One Script

After bumping `CURRENT_PROJECT_VERSION` in `ios/OneClickToShop.xcodeproj/project.pbxproj`:

```bash
rm -rf ios/build/OneClickToShop.xcarchive /tmp/OneClickToShopExport

cat <<'EOF' > /tmp/ExportOptions.plist
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>destination</key>
	<string>upload</string>
	<key>method</key>
	<string>app-store-connect</string>
	<key>signingStyle</key>
	<string>automatic</string>
	<key>stripSwiftSymbols</key>
	<true/>
	<key>teamID</key>
	<string>Q36Q3DNV8N</string>
	<key>uploadSymbols</key>
	<true/>
</dict>
</plist>
EOF

(
  cd ios && \
  xcodebuild -workspace OneClickToShop.xcworkspace -scheme OneClickToShop clean && \
  xcodebuild -workspace OneClickToShop.xcworkspace -scheme OneClickToShop -configuration Release -destination 'generic/platform=iOS' -archivePath build/OneClickToShop.xcarchive archive -allowProvisioningUpdates
) && \
xcodebuild -exportArchive -archivePath ios/build/OneClickToShop.xcarchive -exportOptionsPlist /tmp/ExportOptions.plist -exportPath /tmp/OneClickToShopExport -allowProvisioningUpdates
```
