#!/usr/bin/env bash
# Build the accessibility helper APK and stage it into apps/electron/resources/.
#
# Usage:
#   bash apps/android-helper/build_apk.sh              build, sign and stage
#   bash apps/android-helper/build_apk.sh --check      verify staging; never writes
#   bash apps/android-helper/build_apk.sh --new-key    create helper.keystore, then build
#
# The APK is a **pinned artifact**: it is built deliberately, on one machine, and committed next to
# its manifest under `apps/electron/resources/`. Packaging (electron-builder on Windows/macOS/Linux)
# only *reads* those two files, so two platform builds can never race on them.
#
# The signing key is committed (`helper.keystore`; password `android` — a public debug credential).
# An APK signed by a different key cannot upgrade one already installed on a phone
# (`INSTALL_FAILED_UPDATE_INCOMPATIBLE`), so generating a key per machine would make that failure
# routine. `--new-key` exists only for the case where the key was genuinely lost, and it means
# existing installs must be uninstalled once.
#
# The manifest has no timestamp. Its identity is `package` + `version_code` + `sha256`, so rebuilding
# unchanged source does not dirty git — only a real helper change does.
#
# Output:
#   apps/electron/resources/accessibility-helper.apk
#   apps/electron/resources/accessibility-helper.json
# (Override the directory with CRAFT_HELPER_OUT for a smoke build outside the repo.)
set -e

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$DIR"

OUT_DIR="${CRAFT_HELPER_OUT:-$DIR/../electron/resources}"
VERSION_FILE="app/build.gradle.kts"
KEYSTORE="$DIR/helper.keystore"

MODE=build
NEW_KEY=0
for arg in "$@"; do
    case "$arg" in
        --check) MODE=check ;;
        --new-key) NEW_KEY=1 ;;
        *) echo "Unknown argument: $arg (expected --check or --new-key)" >&2; exit 1 ;;
    esac
done

# The version lives in one place: app/build.gradle.kts. Both the build and --check read it, so the
# manifest cannot disagree with the module.
VERSION_CODE="$(sed -n 's/^[[:space:]]*versionCode[[:space:]]*=[[:space:]]*\([0-9][0-9]*\).*/\1/p' "$VERSION_FILE" | head -n 1)"
VERSION_NAME="$(sed -n 's/^[[:space:]]*versionName[[:space:]]*=[[:space:]]*"\([^"]*\)".*/\1/p' "$VERSION_FILE" | head -n 1)"
if [ -z "$VERSION_CODE" ] || [ -z "$VERSION_NAME" ]; then
    echo "Error: could not read versionCode / versionName from $VERSION_FILE" >&2
    exit 1
fi

_to_posix() {
    if command -v cygpath >/dev/null 2>&1; then
        cygpath -u "$1"
    else
        printf '%s' "$1"
    fi
}

# Python packages the DEX, writes the manifest and hashes the APK. Prefer the project venv; the
# Windows Store "python" stub is on PATH but exits 49.
find_python() {
    local candidate
    for candidate in "${PYTHON:-}" "$DIR/../../.venv/Scripts/python.exe" "$DIR/../../.venv/bin/python" python3 python; do
        if [ -n "$candidate" ] && "$candidate" -c "import zipfile" >/dev/null 2>&1; then
            printf '%s' "$candidate"
            return 0
        fi
    done
    return 1
}

if ! PYTHON_BIN="$(find_python)"; then
    echo "Error: python3 not found (needed to package the DEX and write accessibility-helper.json)" >&2
    exit 1
fi

# ── --check: verify the staged pair, write nothing ────────────────────────────────────────────────
if [ "$MODE" = "check" ]; then
    APK="$OUT_DIR/accessibility-helper.apk"
    MANIFEST="$OUT_DIR/accessibility-helper.json"
    failed=0

    if [ ! -f "$APK" ]; then
        echo "✗ missing $APK — run: bun run android:helper:build" >&2
        failed=1
    fi
    if [ ! -f "$MANIFEST" ]; then
        echo "✗ missing $MANIFEST — run: bun run android:helper:build" >&2
        failed=1
    fi
    if [ "$failed" -ne 0 ]; then
        exit 1
    fi

    ACTUAL_SHA="$("$PYTHON_BIN" -c 'import hashlib,sys; print(hashlib.sha256(open(sys.argv[1],"rb").read()).hexdigest())' "$APK")"
    "$PYTHON_BIN" - "$MANIFEST" "$ACTUAL_SHA" "$VERSION_CODE" "$VERSION_NAME" <<'PY'
import json
import sys

manifest_path, actual_sha, version_code, version_name = sys.argv[1:5]
try:
    with open(manifest_path, encoding="utf-8") as fh:
        manifest = json.load(fh)
except (OSError, ValueError) as error:
    print(f"✗ cannot read {manifest_path}: {error}", file=sys.stderr)
    sys.exit(1)

problems = []
if manifest.get("package") != "com.craftagent.helper":
    problems.append(f"package: {manifest.get('package')!r} != 'com.craftagent.helper'")
if str(manifest.get("version_code")) != str(version_code):
    problems.append(f"version_code: manifest {manifest.get('version_code')} != module {version_code}")
if manifest.get("version_name") != version_name:
    problems.append(f"version_name: manifest {manifest.get('version_name')!r} != module {version_name!r}")
if manifest.get("sha256") != actual_sha:
    problems.append(f"sha256: manifest {manifest.get('sha256')} != apk {actual_sha}")

if problems:
    for problem in problems:
        print(f"✗ helper manifest disagrees with the staged APK: {problem}", file=sys.stderr)
    print("  run: bun run android:helper:build", file=sys.stderr)
    sys.exit(1)

print(f"✓ helper APK matches its manifest ({version_name} / {version_code}, sha256 {actual_sha[:12]}…)")
PY
    exit $?
fi

# ── build: locate the Android toolchain ──────────────────────────────────────────────────────────
SDK_ROOT="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
if [ -n "$SDK_ROOT" ]; then
    SDK_ROOT="$(_to_posix "$SDK_ROOT")"
fi
if [ -z "$SDK_ROOT" ] || [ ! -d "$SDK_ROOT" ]; then
    for candidate in \
        "$HOME/Library/Android/sdk" \
        "$HOME/Android/Sdk" \
        /opt/android-sdk \
        /usr/local/share/android-sdk \
        "$( [ -n "$LOCALAPPDATA" ] && _to_posix "$LOCALAPPDATA/Android/Sdk" )"; do
        if [ -n "$candidate" ] && [ -d "$candidate" ]; then
            SDK_ROOT="$candidate"
            break
        fi
    done
fi

if [ -z "$SDK_ROOT" ] || [ ! -d "$SDK_ROOT" ]; then
    echo "Error: Android SDK not found. Set ANDROID_HOME." >&2
    exit 1
fi

BUILD_TOOLS="$(find "$SDK_ROOT/build-tools" -maxdepth 1 -mindepth 1 | sort -V | tail -n 1)"
PLATFORM="$(find "$SDK_ROOT/platforms" -maxdepth 1 -mindepth 1 | sort -V | tail -n 1)"

if [ -z "$BUILD_TOOLS" ] || [ ! -d "$BUILD_TOOLS" ]; then
    echo "Error: No build-tools found under $SDK_ROOT/build-tools" >&2
    exit 1
fi
if [ -z "$PLATFORM" ] || [ ! -f "$PLATFORM/android.jar" ]; then
    echo "Error: android.jar not found under $SDK_ROOT/platforms" >&2
    exit 1
fi

if [ -z "$JAVA_HOME" ]; then
    for candidate in \
        "/Applications/Android Studio.app/Contents/jbr/Contents/Home" \
        "$(_to_posix "${PROGRAMFILES:-/c/Program Files}/Android/Android Studio/jbr")" \
        "/opt/android-studio/jbr"; do
        if [ -n "$candidate" ] && [ -x "$candidate/bin/javac" ] || [ -x "$candidate/bin/javac.exe" ]; then
            export JAVA_HOME="$candidate"
            break
        fi
    done
fi
if [ -n "$JAVA_HOME" ]; then
    export PATH="$JAVA_HOME/bin:$PATH"
fi

if ! command -v javac >/dev/null 2>&1; then
    echo "Error: javac not found in PATH or JAVA_HOME" >&2
    exit 1
fi

# Build-tools ship as .exe / .bat wrappers on Windows; resolve the right name once.
_tool() {
    local base="$BUILD_TOOLS/$1"
    for suffix in "" ".exe" ".bat"; do
        if [ -f "$base$suffix" ]; then
            printf '%s' "$base$suffix"
            return 0
        fi
    done
    echo "Error: $1 not found under $BUILD_TOOLS" >&2
    exit 1
}
AAPT2="$(_tool aapt2)"
D8="$(_tool d8)"
ZIPALIGN="$(_tool zipalign)"
APKSIGNER="$(_tool apksigner)"

# ── signing key ──────────────────────────────────────────────────────────────────────────────────
if [ ! -f "$KEYSTORE" ]; then
    if [ "$NEW_KEY" -eq 1 ]; then
        echo "Creating $KEYSTORE ..."
        keytool -genkeypair -v -keystore "$KEYSTORE" \
            -storepass android -alias androiddebugkey -keypass android \
            -keyalg RSA -keysize 2048 -validity 10000 \
            -dname "CN=Craft Helper Debug,O=Craft,C=US"
        echo "Created a NEW helper key. Commit it, and uninstall the helper once on any phone that"
        echo "already has the old one — a different signature cannot upgrade it in place."
    else
        echo "Error: $KEYSTORE is missing." >&2
        echo "It is committed on purpose: one key signs every build, so a phone can upgrade in" >&2
        echo "place. Restore it from git. Only if it is truly lost, run with --new-key (and expect" >&2
        echo "existing installs to need an uninstall)." >&2
        exit 1
    fi
fi

echo "=================================================="
echo " Building accessibility-helper.apk"
echo " Version:     $VERSION_NAME (code $VERSION_CODE)"
echo " Build Tools: $(basename "$BUILD_TOOLS")"
echo " Platform:    $(basename "$PLATFORM")"
echo " Java:        $(javac -version 2>&1)"
echo " Output:      $OUT_DIR"
echo "=================================================="

# ── build ────────────────────────────────────────────────────────────────────────────────────────
rm -rf build
mkdir -p build/gen build/obj build/apk build/res_compiled

echo "-> Compiling resources..."
"$AAPT2" compile --dir app/src/main/res -o build/res_compiled/res.zip

echo "-> Linking APK..."
"$AAPT2" link \
    -I "$PLATFORM/android.jar" \
    --manifest app/src/main/AndroidManifest.xml \
    --min-sdk-version 24 \
    --target-sdk-version 35 \
    --version-code "$VERSION_CODE" \
    --version-name "$VERSION_NAME" \
    --java build/gen \
    -o build/apk/unaligned.apk \
    build/res_compiled/res.zip

echo "-> Compiling Java sources..."
JAVA_FILES="$(find build/gen app/src/main/java -name "*.java")"
javac -encoding UTF-8 \
    -source 8 -target 8 \
    -Xlint:-options \
    -cp "$PLATFORM/android.jar" \
    -d build/obj \
    $JAVA_FILES

echo "-> Dexing with D8..."
CLASS_FILES="$(find build/obj -name "*.class")"
"$D8" \
    --lib "$PLATFORM/android.jar" \
    --output build/apk/ \
    --min-api 24 \
    $CLASS_FILES

echo "-> Packaging DEX..."
"$PYTHON_BIN" - <<'PY'
import zipfile
with zipfile.ZipFile("build/apk/unaligned.apk", "a", compression=zipfile.ZIP_DEFLATED) as apk:
    apk.write("build/apk/classes.dex", "classes.dex")
PY

echo "-> Zipaligning..."
"$ZIPALIGN" -f -p 4 build/apk/unaligned.apk build/apk/aligned.apk

echo "-> Signing APK..."
mkdir -p "$OUT_DIR"
"$APKSIGNER" sign \
    --ks "$KEYSTORE" \
    --ks-pass pass:android \
    --key-pass pass:android \
    --ks-key-alias androiddebugkey \
    --out "$OUT_DIR/accessibility-helper.apk" \
    build/apk/aligned.apk

echo "-> Writing accessibility-helper.json..."
VERSION_CODE="$VERSION_CODE" VERSION_NAME="$VERSION_NAME" OUT_DIR="$OUT_DIR" "$PYTHON_BIN" - <<'PY'
import hashlib
import json
import os

out_dir = os.environ["OUT_DIR"]
apk_path = os.path.join(out_dir, "accessibility-helper.apk")
digest = hashlib.sha256(open(apk_path, "rb").read()).hexdigest()
manifest = {
    "package": "com.craftagent.helper",
    "version_code": int(os.environ["VERSION_CODE"]),
    "version_name": os.environ["VERSION_NAME"],
    "sha256": digest,
}
with open(os.path.join(out_dir, "accessibility-helper.json"), "w", encoding="utf-8", newline="\n") as fh:
    json.dump(manifest, fh, indent=2)
    fh.write("\n")
print(json.dumps(manifest, indent=2))
PY

echo "=================================================="
echo " Build SUCCESSFUL!"
echo " APK:      $OUT_DIR/accessibility-helper.apk"
echo " Manifest: $OUT_DIR/accessibility-helper.json"
echo " Commit both (and the version bump) together."
echo "=================================================="
