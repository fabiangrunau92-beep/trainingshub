#!/usr/bin/env bash
# Test mit echten Einträgen in Health Connect, danach die fertige App starten und ansehen
set -u
O=samsung-bridge/app/build/outputs/apk; P=io.github.fabiangrunau92.zeppbridge
mkdir -p bridge-out
adb install -r $O/debug/app-debug.apk && adb install -r $O/androidTest/debug/app-debug-androidTest.apk || exit 1
adb logcat -c
adb shell am instrument -w -r $P.test/androidx.test.runner.AndroidJUnitRunner | tee bridge-out/test.txt
fail=0
grep -q "^OK (" bridge-out/test.txt || fail=1
# Ansicht nach dem Test (debug, mit Werten), dann frische Release-App
adb shell am start -W -n $P/.MainActivity; sleep 6; adb exec-out screencap -p > bridge-out/1-werte.png
adb logcat -d | grep -A14 ZeppBridge
adb uninstall $P.test; adb uninstall $P
adb install $O/release/app-release.apk || fail=1
adb shell am start -W -n $P/.MainActivity; sleep 5; adb exec-out screencap -p > bridge-out/2-neu.png
adb shell settings put system font_scale 1.3; sleep 4; adb exec-out screencap -p > bridge-out/3-gross.png
adb logcat -d > /tmp/log.txt
grep -A25 "FATAL EXCEPTION" /tmp/log.txt | tee bridge-out/absturz.txt && fail=1
adb shell pidof $P >/dev/null || fail=1
echo "Ergebnis: $fail" >> bridge-out/absturz.txt
exit $fail
