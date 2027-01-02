#!/usr/bin/env bash
# Test mit echten Einträgen in Health Connect, danach die fertige App starten und ansehen
set -u
O=samsung-bridge/app/build/outputs/apk; P=io.github.fabiangrunau92.zeppbridge
mkdir -p bridge-out
adb install -r $O/debug/app-debug.apk && adb install -r $O/androidTest/debug/app-debug-androidTest.apk || exit 1
# Meldungen des Emulators selbst („Pixel Launcher isn't responding“) verdecken sonst die App: neue unterdrücken, offene schließen
adb shell settings put global hide_error_dialogs 1
mitte() { adb shell uiautomator dump /sdcard/u.xml >/dev/null; adb shell cat /sdcard/u.xml | grep -o "text=\"$1\"[^>]*" | head -1 | sed -E 's/.*bounds="\[([0-9]+),([0-9]+)\]\[([0-9]+),([0-9]+)\]".*/\1 \2 \3 \4/' | awk '{print int(($1+$3)/2), int(($2+$4)/2)}'; }
frei() {
  for _ in 1 2 3; do
    read -r X Y < <(mitte "Close app") || return 0
    adb shell input tap "$X" "$Y"; sleep 3
  done
}
adb logcat -c
adb shell am instrument -w -r -e notClass $P.UpdateTest $P.test/androidx.test.runner.AndroidJUnitRunner | tee bridge-out/test.txt
fail=0
grep -q "^OK (" bridge-out/test.txt || fail=1
# alle Reiter mit Werten, oben und nach unten gewischt; danach dasselbe mit großer Schrift
reiter() {
  for t in 0 1 2 3; do
    adb shell am start -S -W -n $P/.MainActivity --ei tab $t >/dev/null; sleep 3; frei
    adb exec-out screencap -p > bridge-out/$1-$t-a.png
    for u in b c; do adb shell input swipe 500 1500 500 500 500; sleep 1; adb exec-out screencap -p > bridge-out/$1-$t-$u.png; done
  done
}
adb shell wm size 1080x2340; adb shell wm density 480; sleep 3
reiter normal
adb shell settings put system font_scale 1.3; sleep 3
reiter gross
adb shell settings put system font_scale 1.0; adb shell wm size reset; adb shell wm density reset; sleep 2
# Update aus der App heraus, von dieser Fassung auf die nächste
VOR=$(adb shell dumpsys package $P | grep -m1 -o 'versionCode=[0-9]*')
adb push bridge-next.apk /data/local/tmp/next.apk; adb shell chmod 644 /data/local/tmp/next.apk
adb shell appops set $P REQUEST_INSTALL_PACKAGES allow
timeout 90 adb shell am instrument -w -r -e class $P.UpdateTest $P.test/androidx.test.runner.AndroidJUnitRunner | tee bridge-out/update.txt
sleep 5; NACH=$(adb shell dumpsys package $P | grep -m1 -o 'versionCode=[0-9]*')
echo "Update: $VOR -> $NACH, $(adb logcat -d | grep -c UPDATE-BEREIT) mal bereit" | tee -a bridge-out/update.txt
adb logcat -d | grep -q UPDATE-BEREIT || fail=1
[ "$VOR" != "$NACH" ] || fail=1
adb logcat -d | grep -A14 ZeppBridge
adb uninstall $P.test; adb uninstall $P
adb install $O/release/app-release.apk || fail=1
adb shell am start -W -n $P/.MainActivity; sleep 5; frei; adb exec-out screencap -p > bridge-out/2-neu.png
# Freigabe-Abfrage von Health Connect muss sich öffnen
read -r X Y < <(mitte Freigeben)
adb shell input tap $X $Y; sleep 6; adb exec-out screencap -p > bridge-out/4-freigabe.png
adb shell dumpsys activity activities | grep -m1 ResumedActivity | tee bridge-out/freigabe.txt
grep -qi "health" bridge-out/freigabe.txt || fail=1
adb shell input keyevent KEYCODE_BACK; sleep 2
adb shell settings put system font_scale 1.3; sleep 4; adb exec-out screencap -p > bridge-out/3-gross.png
adb logcat -d > /tmp/log.txt
grep -A25 "FATAL EXCEPTION" /tmp/log.txt > bridge-out/absturz.txt && fail=1
adb shell pidof $P >/dev/null || fail=1
echo "Ergebnis: $fail" >> bridge-out/absturz.txt
exit $fail
