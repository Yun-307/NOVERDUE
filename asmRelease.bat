call npx.cmd expo prebuild -p android
cd .\android
call .\gradlew.bat assembleRelease -PreactNativeArchitectures=arm64-v8a --no-daemon
cd ..
move .\android\app\build\outputs\apk\release\app-release.apk .