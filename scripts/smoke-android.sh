#!/usr/bin/env bash
# Starttest im Emulator: installieren, starten, Testschlüssel per Deep Link, alle Reiter antippen,
# danach Absturz (FATAL), JS-Fehler (FH-CRASH/FH-ERROR/Uncaught) und Bildschirminhalt prüfen.
set -u
APK="$1"; PKG=io.github.fabiangrunau92.fitnesshub
mkdir -p smoke
adb wait-for-device
# Google-Dienste stürzen kurz nach dem Hochfahren ab und reißen die App mit: erst zur Ruhe kommen lassen
sleep 60
# -g: Freigaben erteilt, sonst liegt ein Systemdialog vor der App
adb install -r -g "$APK" || { echo "Installation fehlgeschlagen"; exit 1; }
adb logcat -c
adb shell am start -W -n $PKG/.MainActivity
sleep 25
adb exec-out screencap -p > smoke/1-start.png
adb shell am start -W -a android.intent.action.VIEW -d "fitnesshub://setup/smoketest-key" $PKG
sleep 20
adb exec-out screencap -p > smoke/2-key.png
# Reiter unten antippen (Bildschirm 1080 breit, Leiste ganz unten)
read W H < <(adb shell wm size | sed -E 's/.* ([0-9]+)x([0-9]+).*/\1 \2/')
adb shell am start -W -n $PKG/.MainActivity; sleep 5
# Einführung überspringen, sonst treffen die Tipps auf die Leiste nur das Blatt davor
adb shell input tap $(( W * 30 / 100 )) $(( H * 894 / 1000 )); sleep 3
for i in 0 1 2 3 4 5 6; do
  adb shell input tap $(( W * (2 * i + 1) / 14 )) $(( H - H / 22 ))
  sleep 6
  adb exec-out screencap -p > smoke/3-tab$i.png
done
# Hintergrund und zurück (Rückkehr-Abruf)
adb shell input keyevent KEYCODE_HOME; sleep 4
adb shell am start -W -n $PKG/.MainActivity; sleep 10
adb exec-out screencap -p > smoke/4-resume.png
adb logcat -d > smoke/logcat.txt
grep -E "Capacitor/Console|chromium" smoke/logcat.txt > smoke/console.txt || true
# Warum ein Prozess endete (auch ohne FATAL): Signal, Speichermangel, ANR, beendet durch das System
grep -E "Fatal signal|tombstoned|DEBUG +:|lowmemorykiller|ANR in|has died|Force (stopping|finishing)|Killing .*$PKG|am_(crash|anr|kill|proc_died)|Zygote *: Process|FhNative|StackOverflow|OutOfMemory" smoke/logcat.txt > smoke/ende.txt || true
echo "--- Prozessende ---"; grep -E "$PKG|Fatal|DEBUG|ANR|lowmemory|Zygote" smoke/ende.txt | tail -60
adb shell dumpsys activity exit-info $PKG | head -40 | tee -a smoke/ende.txt
fail=0
# API-Key: nach einem Neustart noch da, aber nirgends im Klartext auf dem Gerät
adb logcat -c; adb shell am force-stop $PKG; adb shell am start -W -n $PKG/.MainActivity; sleep 20
adb logcat -d > smoke/neustart.txt
if ! grep -q "FH-SECRET 1" smoke/neustart.txt; then echo "API-Key nach Neustart nicht lesbar"; fail=1; fi
adb root >/dev/null; sleep 5; adb wait-for-device
D=/data/data/$PKG
adb shell "grep -rl fh-settings $D" | grep -q . || { echo "App-Speicher nicht lesbar, Prüfung wertlos"; fail=1; }
adb shell "ls $D/shared_prefs" | grep -q fh_secret.xml || { echo "verschlüsselte Ablage fehlt"; fail=1; }
if adb shell "grep -rlE 'smoketest-key|$(printf 'API_KEY:smoketest-key' | base64)' $D" | tee smoke/klartext.txt | grep .; then echo "API-Key liegt im Klartext"; fail=1; fi
if ! adb shell pidof $PKG >/dev/null; then echo "App läuft nicht mehr"; fail=1; fi
# nur Abstürze unserer App, nicht die der Google-Dienste im Emulator
if grep -E "AndroidRuntime: Process: $PKG" -A8 smoke/logcat.txt; then echo "Nativer Absturz"; fail=1; fi
echo "--- Konsole der App (Ausschnitt) ---"; grep -E "Capacitor/Console" smoke/logcat.txt | tail -40
if grep -E "FH-CRASH|FH-ERROR|FH-REJECT" smoke/logcat.txt || grep -E "Capacitor/Console.*Uncaught" smoke/logcat.txt; then echo "JS-Fehler"; fail=1; fi
n=$(md5sum smoke/3-tab*.png | cut -d' ' -f1 | sort -u | wc -l); echo "verschiedene Reiter: $n"; grep -h "FH-SECRET" smoke/neustart.txt
[ "$n" -lt 5 ] && { echo "Reiter lassen sich nicht öffnen"; fail=1; }
grep -q "Capacitor/Console" smoke/logcat.txt || { echo "keine Konsole im Protokoll, JS-Fehler blieben unbemerkt"; fail=1; }
# schwarzer Bildschirm? (PNG fast nur eine Farbe → sehr klein)
for f in smoke/2-key.png smoke/4-resume.png; do
  s=$(stat -c %s "$f"); echo "$f $s Bytes"
  [ "$s" -lt 40000 ] && { echo "Bildschirm leer: $f"; fail=1; }
done
exit $fail
