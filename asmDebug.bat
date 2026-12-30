call npx.cmd expo prebuild -p android
cd .\android
call .\gradlew.bat assembleDebug -PreactNativeArchitectures=arm64-v8a --no-daemon
cd ..
move .\android\app\build\outputs\apk\debug\app-debug.apk .