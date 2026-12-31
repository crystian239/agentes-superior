#!/usr/bin/env python3
"""Gera as 80 subclasses de slot (4 plataformas x 20) e o AndroidManifest.xml.
Cada slot roda em processo proprio -> WebView com dados isolados por conta."""
import os

ROOT = os.path.join(os.path.dirname(__file__), "..")
SRC = os.path.join(ROOT, "src/com/crystian/agentessuperior")
PLATFORMS = ["muse", "claude", "gemini", "chatgpt"]

activities = []
for plat in PLATFORMS:
    for slot in range(1, 21):
        name = f"Slot_{plat}_{slot:02d}"
        with open(os.path.join(SRC, name + ".java"), "w") as f:
            f.write("package com.crystian.agentessuperior;\n\n"
                    f"/** Slot {slot} de {plat}: processo proprio, sessao isolada. */\n"
                    f"public class {name} extends AccountActivity {{}}\n")
        activities.append(
            f'        <activity android:name=".{name}" android:exported="false"\n'
            f'            android:process=":{plat}{slot:02d}"\n'
            f'            android:windowSoftInputMode="adjustResize"\n'
            f'            android:configChanges="orientation|screenSize|keyboardHidden" />')

manifest = f'''<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="com.crystian.agentessuperior"
    android:versionCode="115"
    android:versionName="3.93">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE"
        android:maxSdkVersion="28" />

    <uses-sdk android:minSdkVersion="24" android:targetSdkVersion="34" />

    <application
        android:label="Agentes Superior"
        android:icon="@mipmap/ic_launcher"
        android:theme="@android:style/Theme.Material.NoActionBar"
        android:allowBackup="true"
        android:supportsRtl="true">
        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:screenOrientation="fullSensor"
            android:configChanges="orientation|screenSize|keyboardHidden">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
{chr(10).join(activities)}
    </application>
</manifest>
'''
with open(os.path.join(ROOT, "AndroidManifest.xml"), "w") as f:
    f.write(manifest)
print("OK: 80 slots + manifesto")
