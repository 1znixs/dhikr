"""Builds the Android app without Gradle: python3 android/build.py <keystore.jks> <file with its password>
Needs (Ubuntu): aapt zipalign apksigner dalvik-exchange libandroid-23-java, a JDK and node.
The same keystore must sign every version, or phones refuse the update. It is not kept in this repo."""
import json, os, pathlib, shutil, subprocess, sys

VERSION_CODE, VERSION_NAME = 1, '1.0'
here = pathlib.Path(__file__).resolve().parent
out = here / 'build'
jar = '/usr/lib/android-sdk/platforms/android-23/android.jar'
A = 'xmlns:android="http://schemas.android.com/apk/res/android"'
MOON = 'M20 14.5A8 8 0 1 1 9.5 4a6.3 6.3 0 0 0 10.5 10.5z'   # the moon of Nav.dc.html, placed as in icon-512.png

# launcher colors: every preset exactly, and a ring of other hues for the custom color
js = (here.parent / 'runtime.js').read_text(encoding='utf-8')
js = js[js.index('const BASE ='):js.index('const isPlain =')] + '''
const P = [[31, .45, .55], [40, .3, .6], [105, .17, .58], [176, .25, .55], [214, .35, .63], [258, .3, .66], [348, .32, .66]];   // Settings PRESETS
const d = P.map(([h, s, l]) => shade('C08E58', { h, s, l })), l = P.map((p, i) => i ? tint(LIGHT.C08E58, { h: p[0], s: p[1], l: p[2] }) : '#' + LIGHT.C08E58);
for (let h = 0; h < 360; h += 15) for (const s of [.35, .85]) { d.push(toHex(h, s, .6)); l.push(toHex(h, s, .36)); }
d.push('#FFFFFF', '#8C8C8C'); l.push('#1A1A1A', '#6B6B6B');
console.log(JSON.stringify({ d: [...new Set(d)], l: [...new Set(l)] }));'''
colors = json.loads(subprocess.run(['node', '-e', js], capture_output=True, text=True, check=True).stdout)
names = [f'{m}_{c[1:].lower()}' for m in 'dl' for c in colors[m]]
assert 'd_c08e58' in names

shutil.rmtree(out, ignore_errors=True)
res = out / 'res'
shutil.copytree(here / 'res', res)
def put(path, text):
    f = res / path
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text('<?xml version="1.0" encoding="utf-8"?>\n' + text, encoding='utf-8')

def moon(color, size, scale, x, y):
    return (f'<vector {A} android:width="{size}dp" android:height="{size}dp" android:viewportWidth="{size}" android:viewportHeight="{size}">'
            f'<group android:scaleX="{scale}" android:scaleY="{scale}" android:translateX="{x}" android:translateY="{y}">'
            f'<path android:pathData="{MOON}" android:strokeColor="{color}" android:strokeWidth="1.6" android:strokeLineCap="round" android:strokeLineJoin="round"/></group></vector>')

for n in names:
    put(f'drawable/m_{n}.xml', moon('#' + n[2:], 108, 2.471, 23.55, 25.14))
    put(f'mipmap-anydpi-v26/{n}.xml', f'<adaptive-icon {A}><background android:drawable="@color/{n[0]}"/><foreground android:drawable="@drawable/m_{n}"/></adaptive-icon>')
put('drawable/widget_moon.xml', moon('#FFFFFF', 72, 2.471, 5.55, 7.14))
put('values/values.xml', '<resources><string name="name">ذِكر</string><color name="d">#000000</color><color name="l">#FFFFFF</color>'
    '<style name="app" parent="@android:style/Theme.Material.NoActionBar"><item name="android:windowBackground">@color/d</item></style>'
    '<string-array name="icons">' + ''.join(f'<item>{n}</item>' for n in names) + '</string-array></resources>')

alias = '''
    <activity-alias android:name="app.znix.dhikr.icon.{n}" android:targetActivity="app.znix.dhikr.MainActivity" android:icon="@mipmap/{n}" android:enabled="{on}" android:exported="true">
      <intent-filter><action android:name="android.intent.action.MAIN"/><category android:name="android.intent.category.LAUNCHER"/></intent-filter>
    </activity-alias>'''
(out / 'AndroidManifest.xml').write_text(f'''<?xml version="1.0" encoding="utf-8"?>
<manifest {A} package="app.znix.dhikr" android:versionCode="{VERSION_CODE}" android:versionName="{VERSION_NAME}">
  <uses-sdk android:minSdkVersion="26" android:targetSdkVersion="34"/>
  <uses-permission android:name="android.permission.INTERNET"/>
  <uses-permission android:name="android.permission.VIBRATE"/>
  <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION"/>
  <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION"/>
  <uses-feature android:name="android.hardware.location" android:required="false"/>
  <application android:label="@string/name" android:icon="@mipmap/d_c08e58" android:theme="@style/app" android:allowBackup="true">
    <activity android:name="app.znix.dhikr.MainActivity" android:exported="true" android:launchMode="singleTask" android:screenOrientation="portrait"
        android:configChanges="orientation|screenSize|smallestScreenSize|screenLayout|keyboard|keyboardHidden|uiMode|fontScale|locale|layoutDirection">
      <intent-filter><action android:name="android.intent.action.VIEW"/><category android:name="android.intent.category.DEFAULT"/><category android:name="android.intent.category.BROWSABLE"/>
        <data android:scheme="dhikrapp" android:host="import"/></intent-filter>
    </activity>''' + ''.join(alias.format(n=n, on=str(n == 'd_c08e58').lower()) for n in names) + '''
    <receiver android:name="app.znix.dhikr.IconWidget" android:exported="false" android:label="@string/name">
      <intent-filter><action android:name="android.appwidget.action.APPWIDGET_UPDATE"/></intent-filter>
      <meta-data android:name="android.appwidget.provider" android:resource="@xml/icon_widget_info"/>
    </receiver>
  </application>
</manifest>''', encoding='utf-8')

def run(*cmd):
    subprocess.run([str(c) for c in cmd], check=True)

gen, classes = out / 'gen', out / 'classes'
gen.mkdir(); classes.mkdir()
run('aapt', 'package', '-f', '-m', '-J', gen, '-M', out / 'AndroidManifest.xml', '-S', res, '-I', jar, '-F', out / 'raw.apk')
run('javac', '-nowarn', '-Xlint:-options', '-source', '8', '-target', '8', '-bootclasspath', jar, '-d', classes, '-encoding', 'utf-8', *gen.rglob('*.java'), *(here / 'src').rglob('*.java'))
run('dalvik-exchange', '--dex', '--min-sdk-version=26', f'--output={out}/classes.dex', classes)
subprocess.run(['aapt', 'add', 'raw.apk', 'classes.dex'], cwd=out, check=True, stdout=subprocess.DEVNULL)
run('zipalign', '-f', '4', out / 'raw.apk', out / 'aligned.apk')
run('apksigner', 'sign', '--ks', sys.argv[1], '--ks-pass', 'file:' + sys.argv[2], '--out', out / 'dhikr.apk', out / 'aligned.apk')
print(len(names), 'icons,', os.path.getsize(out / 'dhikr.apk'), 'bytes:', out / 'dhikr.apk')
