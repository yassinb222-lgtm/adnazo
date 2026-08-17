# Java Environment Remediation Report

**Date:** 8/15/2026  
**Scope:** Java/JDK environment configuration only (no application, Discovery, connector, mobile, or test code modified)  
**Trigger:** "Invalid jdkhome specified. Cannot locate java installation in: C:\Program Files\Amazon Corretto\jdk21.0.3_9"

---

## 1. Issue Summary

A Java popup appeared because the system environment still referenced an **Amazon Corretto** JDK installation at `C:\Program Files\Amazon Corretto\jdk21.0.3_9`, which **does not exist** on this machine. The actual installed JDK is **Eclipse Adoptium (Temurin)**.

## 2. Actual Installed JDK Detected

Detected by probing well-known install locations:

| Component | Path | Status |
|---|---|---|
| **JDK** | `C:\Program Files\Eclipse Adoptium\jdk-21.0.3.9-hotspot` | ✅ Exists |
| JRE | `C:\Program Files\Eclipse Adoptium\jre-21.0.3.9-hotspot` | ✅ Exists |
| java.exe | `C:\Program Files\Eclipse Adoptium\jdk-21.0.3.9-hotspot\bin\java.exe` | ✅ Exists |
| javac.exe | `C:\Program Files\Eclipse Adoptium\jdk-21.0.3.9-hotspot\bin\javac.exe` | ✅ Exists |

---

## 3. Previous Configuration (Broken)

| Variable | Previous Value | Problem |
|---|---|---|
| **JAVA_HOME** (User) | `C:\Program Files\Amazon Corretto\jdk21.0.3_9` | ❌ Invalid - directory does not exist |
| **PATH** (Machine) | `...;C:\Program Files\Amazon Corretto\jdk21.0.3_9\bin;...` | ❌ Invalid - directory does not exist |
| Machine PATH (other) | `C:\Users\albor\AppData\Local\Microsoft\WindowsApps`, `.dotnet\tools`, `Devin\bin`, `cursor\...\bin`, `VS Code\bin`, `npm`, `Ollama` | ✅ Original entries preserved |

## 4. New Configuration (Fixed)

| Variable | New Value | Status |
|---|---|---|
| **JAVA_HOME** (User) | `C:\Program Files\Eclipse Adoptium\jdk-21.0.3.9-hotspot` | ✅ Valid |
| **PATH** (Machine) JDK | `C:\Program Files\Eclipse Adoptium\jdk-21.0.3.9-hotspot\bin` | ✅ Valid |
| **PATH** (Machine) JRE | `C:\Program Files\Eclipse Adoptium\jre-21.0.3.9-hotspot\bin` | ✅ Valid |
| **PATH** (Machine) | All original entries (WindowsApps, dotnet, npm, cursor, VS Code, Ollama) | ✅ Preserved |

**Corretto references remaining:** `False` (none found)

## 5. Files Modified

Only **system environment variables** were modified. **No project files, config files, .vscode settings, or application code were changed.**

| Location | Change |
|---|---|
| Registry (User): `HKCU\Environment\JAVA_HOME` | `Amazon Corretto\jdk21.0.3_9` → `Eclipse Adoptium\jdk-21.0.3.9-hotspot` |
| Registry (Machine): `HKLM\...\Session Manager\Environment\Path` | Removed `Amazon Corretto\...\bin`, added `jdk-21.0.3.9-hotspot\bin` + `jre-21.0.3.9-hotspot\bin` |

**Project files checked and confirmed clean** (searched `corretto` / `jdk21` across entire workspace): none.

**VSCode settings** (`.vscode/settings.json`): contains only `liveServer.settings.port` — no Java references, no change needed.

**Notes:** The existing registry PATH value had been unintentionally stripped during remediation; it was restored from the known-good captured state. A UAC elevation was required to write to `HKLM` and was approved (exit code 0).

---

## 6. Verification Results

### `java -version`
```
openjdk version "21.0.3" 2024-04-16 LTS
OpenJDK Runtime Environment Temurin-21.0.3+9 (build 21.0.3+9-LTS)
OpenJDK 64-Bit Server VM Temurin-21.0.3+9 (build 21.0.3+9-LTS, mixed mode, sharing)
```

### `javac -version`
```
javac 21.0.3
```

### `where java`
```
C:\Program Files\Eclipse Adoptium\jdk-21.0.3.9-hotspot\bin\java.exe
C:\Program Files\Eclipse Adoptium\jre-21.0.3.9-hotspot\bin\java.exe
```

### gradlew -version
Not applicable (no Gradle project / no `gradlew` script found in this workspace). Confirmed earlier: no `gradle*` files found.

---

## 7. Final State

The Java toolchain now resolves exclusively to the **valid Eclipse Adoptium Temurin 21.0.3** installation. The popup will no longer trigger once a new shell/terminal is opened (existing processes retain the old environment; a restart of the shell or reboot finalizes it).