# Handoff Técnico: Fase 1 (Física v1.0) → Fase 2 (Biología: *The Dormant Strain*)

- **Repositorio:** `andresfev-prog/escape-room` (rama `main`, baseline `697dc5e`: Física v1.0 estable + 21 `.jpg` de Biología recién subidos en `assets_staging/biology-outbreak/`)
- **Stack:** Vite 6 + Preact 10 + TypeScript 5.7 + Zustand 5 + WebGL2 (anaglifo Dubois) + Web Audio API 100 % offline + Capacitor 6 Android
- **Entregables verificados en v1.0:**
  - Web (GitHub Pages): `https://andresfev-prog.github.io/escape-room/` (`Deploy to GitHub Pages` en verde)
  - APK offline Android: `BlackoutProtocol-v1.0-offline.apk` (`9.74 MB`, `< 20 MB` budget, `0` peticiones externas, CI `build-android-apk.yml` en verde)
  - Validador RNG: `200/200` semillas (100 Junior + 100 Senior) aprobadas

---

## 1. Árbol Real del Proyecto y Arquitectura Modular

```text
escape-room/
├── .github/workflows/
│   ├── deploy-pages.yml                 # Build & deploy automático a GitHub Pages (push a main)
│   └── build-android-apk.yml            # Build APK offline (< 20 MB) vía workflow_dispatch / tags v*
├── android/                             # Proyecto nativo Capacitor 6 (sensorLandscape, inmersivo, íconos B4)
├── assets_staging/biology-outbreak/     # [TEMPORAL — 21 JPGs, 40 MB] Procesar a WebP+depth y ELIMINAR al terminar
├── capacitor.config.ts                  # appId, appName, webDir: 'dist', androidScheme: 'https'
├── public/assets/cases/
│   └── physics-blackout/                # 33 WebP (5.2 MB) + audio/ (13 MP3, 760 KB) = 6.0 MB total
├── src/
│   ├── App.tsx                          # Enrutador de pantallas ('lobby'|'intro'|'explore') + PortraitGuard + Back Android
│   ├── main.tsx                         # Importa fuentes offline @fontsource y theme.css
│   ├── cases/
│   │   ├── types.ts                     # Contratos TypeScript compartidos (CaseManifest, RoomDefinition, ClueDefinition, etc.)
│   │   ├── index.ts                     # CASE_REGISTRY (registra Fase 1, 2 y 3 en el selector del Lobby)
│   │   ├── physics-blackout/            # [CONGELADO — NO TOCAR] Módulo completo de Física
│   │   │   ├── manifest.json            # 4 cuartos, 3 close-ups, 7 notas, intro de 3 tomas, ending y threat
│   │   │   ├── rngGenerator.ts          # Generador determinista Mulberry32 + FNV-1a (Junior/Senior)
│   │   │   ├── clueContent.ts           # Copy dinámico sincronizado con PhysicsRunConfig
│   │   │   └── puzzles/
│   │   │       ├── BreakerPanelView.tsx
│   │   │       ├── FuseConsoleView.tsx
│   │   │       └── CounterweightLockView.tsx
│   │   ├── biology-dormant/
│   │   │   └── manifest.json            # Stub actual ("id": "biology-dormant", status: "planned")
│   │   └── chemistry-sealed/
│   │       └── manifest.json            # Stub futuro ("id": "chemistry-sealed", status: "planned")
│   ├── engine/                          # Motor compartido
│   │   ├── audio/OfflineAudioEngine.ts
│   │   ├── clues/{FieldNotesDrawer.tsx, ClueDiagrams.tsx}
│   │   ├── native/androidBridge.ts
│   │   ├── navigation/{SilverGlintHotspots.tsx, IdleDirectionalArrows.tsx, RoomCounterweightPickups.tsx}
│   │   ├── renderer/{WebGL2AnaglyphCanvas.tsx, shaders.ts, projection.ts, duboisColor.ts, proceduralScenes.ts}
│   │   ├── state/gameStore.ts
│   │   └── threat/{useThreatDirector.ts, ThreatOverlays.tsx, WindowStalkOverlay.tsx}
│   ├── styles/theme.css                 # Estética Bunker Industrial + responsive PC/Tablet/Móvil 844×390
│   └── ui/                              # Pantallas del shell (MonitorLobby, IntroCinematic, ExploreStage, MachineCloseupView,
│                                        # TopDiegeticBar, EndingEscapeOverlay, DefeatSequenceOverlay, StaffResetHold, PortraitGuard, useFullscreen)
└── tools/
    ├── generate_depth_maps.py           # Depth-Anything-V2-Small en CPU (modos: room, closeup, jumpscare)
    ├── process_physics_assets.py        # Pipeline JPG → WebP + depth + alpha edge-decontamination
    ├── process_physics_audio.py         # Pipeline ffmpeg → MP3 livianos normalizados
    └── validate_rng.ts                  # Suite Node 22 (--experimental-strip-types) de 200 semillas
```

### Cómo se registran nuevas expediciones en el Lobby
- `src/cases/index.ts` exporta `CASE_REGISTRY: CaseManifest[]` y `getCaseById(id)`.
- `MonitorLobby.tsx` lee `CASE_REGISTRY` dentro del modal `⚙ 3D & SETUP` (`EXPEDITION ARCHIVE`): cualquier entrada con `status: "playable"` se vuelve seleccionable; las que tienen `status: "planned"` aparecen bloqueadas (`PHASE X · LOCKED`).
- **Nota de ID existente:** El stub actual en `src/cases/biology-dormant/manifest.json` usa `"id": "biology-dormant"`. Si en Fase 2 se prefiere usar `"biology-outbreak"`, renombrar de forma consistente el directorio, el import en `src/cases/index.ts`, el campo `"id"` en `manifest.json` y la carpeta de assets en `public/assets/cases/`.

### Archivos que NO se deben tocar (protección anti-regresión de Física)
- Toda la carpeta `src/cases/physics-blackout/` (`manifest.json`, `rngGenerator.ts`, `clueContent.ts`, `puzzles/*.tsx`).
- Toda la carpeta `public/assets/cases/physics-blackout/` (ni borrar ni renombrar sus WebP/MP3).
- `src/engine/renderer/{shaders.ts, projection.ts, duboisColor.ts, WebGL2AnaglyphCanvas.tsx}` (calibración WebGL2 Dubois ya verificada en gafas rojo–cian y 3 viewports).
- `src/engine/navigation/{SilverGlintHotspots.tsx, IdleDirectionalArrows.tsx, RoomCounterweightPickups.tsx}`.
- `src/engine/native/androidBridge.ts`, `capacitor.config.ts`, `android/app/src/main/java/.../MainActivity.java`, `.github/workflows/deploy-pages.yml`.

---

## 2. Sistemas Compartidos Reutilizables (APIs Exactas)

| Sistema | Archivo | API / Interfaz clave | Comportamiento vigente |
| :--- | :--- | :--- | :--- |
| **Motor WebGL2 3D Anaglifo** | `src/engine/renderer/WebGL2AnaglyphCanvas.tsx` | `WebGL2AnaglyphProps`: `scene: SceneAssetPair`, `fitMode: 'cover' \| 'contain'`, `anaglyphEnabled`, `stereoScale`, `stereoBoost`, `flashlightOn`, `ambientLevel`, `lightRadius`, `dustAmount`, `zoom`, `zoomFocus`, `shakeIntensity`, `flickerOverride`, `pannable`, `initialPan`, `panRequest`, `wasDragRef`, `onPanChange`, `onLightSceneMove`, `onInteraction` | Single-pass GLSL con matriz Dubois (rojo izquierdo / cian derecho), `DPR <= 2`, separación estricta drag (`>= 12px`) vs. tap, y `.scene-projected-layer` sincronizado subpíxel vía `computeSceneLayerBox()` (`projection.ts`). Close-ups en `fitMode="contain"` con plano de convergencia `C0 = 0.50`. |
| **Armonía de color 3D** | `src/engine/renderer/duboisColor.ts` | `DIEGETIC_PALETTE`, `toDuboisOverlayColor(hex, anaglyphEnabled)` | Proyecta cualquier color de SVG/Canvas interactivo al espacio Dubois cuando `3D: ON`, evitando rivalidad retiniana. |
| **Precarga de texturas** | `src/engine/renderer/proceduralScenes.ts` | `preloadSceneTexturePair(rgb, depth)`, `loadSceneTexturePair(rgb, depth)` | Cachea en memoria pares RGB+Depth. `ExploreStage` precarga silenciosamente los 3 close-ups al entrar al Cuarto 1 y cuartos vecinos al navegar. |
| **ThreatDirector** | `src/engine/threat/useThreatDirector.ts` | `useThreatDirector(activeCase, onReliefMessage)` → `{ flickerOverride, warningShake, threatStripMessage, passDirection, qaTriggerStalk, qaTriggerFlashlightWarning, qaTriggerCaught }` | **Horror:** acecho a escala humana en ventanas (`supportsStalking` + `stalkWindowRect` + `stalkWindowClipPath`), alerta previa de `3.8s` con crescendo de pasos/respiración, cruce `enemy_pass_shadow` (`3.05s`) si apaga linterna (`LIGHT` o tecla `F`), cooldown obligatorio de `115–135s` tras evasión, bloqueo total mientras `Field Notes` está abierto + `4s` de gracia al cerrar. Fallar dispara `triggerDefeat('caught')`. **Soft:** `0` apariciones, `0` jumpscares. |
| **Derrota / Escape unificados** | `src/ui/DefeatSequenceOverlay.tsx`, `src/ui/EndingEscapeOverlay.tsx` | `DefeatCause = 'timeout' \| 'caught'`, `triggerDefeat(cause)` | **Horror `00:00`:** apagón `~0.96s` (`spark_short` + respiración) → jumpscare 3D 2-frames (`10_jumpscare`) → `SIGNAL LOST — YOU DID NOT SURVIVE` (`TRY AGAIN →` / `RETURN TO LOBBY`). **Horror `caught`:** apagón `~0.35s` → mismo jumpscare → misma pantalla con `TIME LEFT`. **Soft `00:00`:** `spark_short` + `02_door_move` → `LOCKDOWN COMPLETE — POWER LOST` (sin jumpscare). |
| **Temporizador 10:00 y Estado** | `src/engine/state/gameStore.ts` | `useGameStore` (`screen`, `selectedCaseId`, `difficulty`, `intensity`, `remainingSec`, `tickSecond`, `startRun`, `finishIntro`, `staffReset`, `recordNoise`, `triggerDefeat`, `openCloseup`, `collectClue`, `openFieldNotes`, `debugCoords`, `debugQa`) | Cronómetro `durationSec: 600` pausado en Lobby, Intro, `PortraitGuard`, victoria y derrota. Soporta `?debug=coords` (calibración UV) y `?debug=qa` (barra `STALK / WARN / CAUGHT / WIN / 00:00`). |
| **HUD Móvil y Linterna** | `src/ui/TopDiegeticBar.tsx`, `src/ui/PortraitGuard.tsx`, `src/ui/StaffResetHold.tsx`, `src/ui/useFullscreen.ts` | `TopDiegeticBar`, `PortraitGuard`, `useFullscreen()` | Responsive `100dvh`, `env(safe-area-inset-*)`, compactación automática en `@media (max-height: 460px)` (`844×390`). `PortraitGuard` pausa la partida en vertical. `StaffResetHold` reinicia manteniendo presionado `3s`. `useFullscreen()` oculta el botón `FULLSCREEN` en Android nativo (`Capacitor.isNativePlatform()`). |
| **Hotspots y Navegación** | `src/engine/navigation/SilverGlintHotspots.tsx`, `IdleDirectionalArrows.tsx` | `RoomHotspot` (`kind: 'door' \| 'puzzle' \| 'clue' \| 'inspect'`, `rect`, `glintPoint`, `arrivalPan`, `difficultyOnly`) | Destellos plateados reactivos a la linterna (`coneRadius = 0.56` en pistas, `0.44` en puertas/máquinas) + flechas direccionales *idle-only* tras `3.5s` de inactividad. |
| **Visor `Field Notes`** | `src/engine/clues/FieldNotesDrawer.tsx`, `ClueDiagrams.tsx` | `CluePaperStyle = 'paper_torn' \| 'blueprint' \| 'logcard'`, `ClueDiagramKind`, `readableMode` (`IBM Plex Sans`) | Inicia vacío (`NOTES (0)`), renderiza texturas reales con `.fn-paper-safe-box` estrictamente recortado dentro de los bordes/clips y barra lateral con scroll independiente (`flex-shrink: 0`). |
| **Audio 100 % Offline** | `src/engine/audio/OfflineAudioEngine.ts` | `audioEngine.unlock()`, `play(soundId, panOrDir?)`, `setAudioBase(path)`, `setMuted(bool)`, `startIntroMusic()`, `swellIntroMusic()`, `stopIntroMusic(fadeSec)`, `startAmbient()`, `stopAmbient()`, `stopThreatCues()` | Web Audio API (`AudioBuffer`) con limitador maestro `DynamicsCompressorNode` (`threshold -12 dB`, `ratio 14`) seguro para audífonos escolares. Ambiente = *room tone* browniano grave filtrado + gotas aleatorias cada `4–7s` (`gain <= 0.13`). |

---

## 3. Flujo de Assets (Imágenes y Audio) y Reutilización para el APK

### Convenciones y rutas para Fase 2
- **Staging temporal ya presente en `main`:** `assets_staging/biology-outbreak/` contiene **21 archivos `.jpg` (`40 MB`)**: `01_*`, `2a_*`, `2b_*`, `03_*`..`08_*`, `9a_*`, `9b_*`, `10_*`..`15_*`, `16a_*`, `16b_*`, `16c_*`, `17_*`. Deben convertirse a WebP + `_depth.webp` (y transparencias alpha donde aplique) y **eliminarse por completo de `assets_staging/`** al finalizar para no inflar el repo ni duplicar fuentes.
- **Destino final versionado:** `public/assets/cases/biology-outbreak/` y (si se agregan SFX propios) `public/assets/cases/biology-outbreak/audio/`.
- **Pipeline de imágenes (`tools/process_physics_assets.py` + `tools/generate_depth_maps.py`, CPU `Depth-Anything-V2-Small`):**
  - Cuartos panorámicos `21:9`: `2560×1080` → `<nombre>_rgb.webp` (`q=84`) + `<nombre>_depth.webp` (`--mode room`, `q=88`).
  - Lobby / Intro / Ending `16:9`: `1920×1080` → `<nombre>_rgb.webp` + `<nombre>_depth.webp` (`--mode room`).
  - Close-ups interactivos `16:9`: `1920×1080` → `closeup_<id>_rgb.webp` + `closeup_<id>_depth.webp` (`--mode closeup`, plano frontal en `C0 = 0.50` para disparidad cero en la zona táctil).
  - Jumpscare (2 frames `16:9`): `1920×1080` → `enemy_jumpscare_01/02_rgb.webp` + `_depth.webp` (`--mode jumpscare`, manos/rostro en rango `0.85–1.0`).
  - Siluetas / pistas transparentes: fondo `#000000` extraído con *exterior flood-fill* + `decontaminate_edge_rgb()` (cero halos negros), `.webp` alpha `q=86`.
- **Pipeline de audio (`tools/process_physics_audio.py`, `ffmpeg`):**
  - `44.1 kHz`, MP3 `96 kbps` mono para SFX (`loudnorm I=-15..-17 LUFS`), `112 kbps` estéreo solo para `00_intro.mp3` y `09_pass_by.mp3`.
- **Presupuesto de peso APK:** El APK v1.0 pesa **`9.74 MB`** (`public/assets/cases/physics-blackout/` = `6.0 MB`). El límite actual en CI (`build-android-apk.yml`) es `< 20 MB` (`20971520 bytes`). Si Fase 2 suma ~`4.5–5.5 MB` de imágenes propias y reutiliza texturas de papel + base de audio, el APK combinado con Física + Biología quedará en **~`15 MB`** sin exceder el presupuesto.

### Assets de Física que Biología puede reutilizar directamente (0 KB extra en el APK)

**1. Texturas de papel de `Field Notes` (`public/assets/cases/physics-blackout/`, ahorra `567 KB`):**
- `./assets/cases/physics-blackout/clue_paper_torn_01.webp` (`115 KB`, `paperStyle: "paper_torn"`)
- `./assets/cases/physics-blackout/clue_blueprint_02.webp` (`296 KB`, `paperStyle: "blueprint"`)
- `./assets/cases/physics-blackout/clue_logcard_03.webp` (`155 KB`, `paperStyle: "logcard"`)

**2. Audios offline (`public/assets/cases/physics-blackout/audio/`, ahorra `760 KB`):**
- **Reutilizables 100 % directo:** `01_ambience.mp3` (`192K`), `02_door_move.mp3` (`17K`), `03_switch_click.mp3` (`5.9K`), `04_paper.mp3` (`12K`), `05_spark_long.mp3` (`12K`), `05_spark_short.mp3` (`5.0K`), `06_metal_lock.mp3` (`16K`), `07_gas_mask_breath.mp3` (`90K`), `08_heavy_steps.mp3` (`47K`), `08_steps_pair.mp3` (`15K`), `09_pass_by.mp3` (`43K`), `10_jumpscare.mp3` (`34K`), y opcionalmente `00_intro.mp3` (`254K`).
- **Recomendación para Fase 2:** Mantener `DEFAULT_AUDIO_BASE` apuntando a los clips compartidos y solo agregar 2–3 clips biológicos específicos (p. ej. pipeta/vidrio, centrífuga/ventilación bio o rugido propio) mediante un mapa de *overrides* por `caseId` o clips adicionales, en vez de duplicar los 13 MP3.

---

## 4. Arquitectura de Acertijos y Validación RNG

- **Patrón de `rngGenerator.ts` (`src/cases/physics-blackout/rngGenerator.ts`):**
  - PRNG determinista puro **FNV-1a (`hashSeed`) + Mulberry32 (`createPrng`)** sin `Math.random()`, alimentado por `(seed: string, difficulty: Difficulty)`.
  - Produce una configuración autocontenida (`PhysicsRunConfig`) que alimenta simultáneamente **las máquinas interactivas** y **el contenido de `Field Notes` (`clueContent.ts` + `ClueDiagrams.tsx`)**, garantizando coherencia 1:1 y cero *spoilers* entre las 10 tablets.
- **Reglas pedagógicas Junior (6–9) vs. Senior (10–12):**
  - Enfoque **"Problema primero → Explorar y recoger pistas que enseñan desde cero → Resolver"** (100 % en inglés, sin requerir memorización previa ni distinguir colores por las gafas rojo–cian).
  - **Junior:** valores directos, menos pasos y menor fricción para completar en `< 10:00`.
  - **Senior:** exige cruzar notas entre cuartos distintos, decodificar tablas/códigos, filtrar distractores y evitar soluciones espejo triviales (p. ej. `canMirrorLeftWeights` y `canSingleWeightSolve` en Física).
  - **Doble interacción obligatoria en toda máquina:** Drag & Drop + Tap-to-Select / Tap-to-Place (y tap para retirar).
- **Suite de validación automática (`tools/validate_rng.ts`):**
  - Ejecutar con:
    ```bash
    npm run validate:rng
    ```
    (corre `node --experimental-strip-types tools/validate_rng.ts` en Node 22; **los imports relativos en scripts `.ts` de `tools/` deben conservar extensión `.ts`**).
  - Valida **100 semillas Junior (`JR000X..JR099X`) + 100 semillas Senior (`SR000X..SR099X`) = 200/200**, verificando existencia de solución exacta, ausencia de colisiones/duplicados, reglas anti-espejo/anti-trampa y consistencia de objetos recolectables.
  - Para Biología: crear `src/cases/biology-outbreak/rngGenerator.ts` con el mismo PRNG determinista y agregar su suite de 200 semillas en `tools/validate_rng.ts` (o `tools/validate_biology_rng.ts` encadenado en `npm run validate:rng`).

---

## 5. Lecciones Aprendidas y Errores Ya Resueltos en Física v1.0

1. **Cero dependencias de red externa en APK:** Todas las fuentes (`Barlow Condensed`, `IBM Plex Mono`, `IBM Plex Sans`, `Special Elite`) están empaquetadas vía `@fontsource/*` en `src/main.tsx`. El CI falla si aparece cualquier `http(s)://` en `dist/index.html` o `dist/assets/*.css`.
2. **Android WebView `file://` bloquea `fetch()` y WebGL:** Resuelto con `server: { androidScheme: 'https' }` en `capacitor.config.ts` y `base: './'` en `vite.config.ts`.
3. **Desbordamientos y truncamiento en móvil horizontal (`844×390`):**
   - `MonitorLobby` debe caber en `100dvh` sin scroll vertical; usar `@media (max-height: 460px)` y `env(safe-area-inset-*)`.
   - `BottomContextStrip`: mantener `ambientHint` de cuartos en `<= ~52` caracteres para evitar `...` a `844px`.
   - `Field Notes`: usar `.fn-paper-safe-box` dentro de cada textura (clip superior `top >= 22.5%`, rasgado izquierdo `left >= 16%`, doble marco azul `inset 9.5%/13.5%`) y en `.fn-tabs` usar `min-height: 0; overflow-y: auto` + `.fn-tab { flex: 0 0 auto; height: auto }` para `7/7` notas.
4. **Anaglifo rojo–cian en close-ups:** Todo close-up debe tener `convergencePlane: 0.50` (`--mode closeup`), `fitMode="contain"`, colores pasados por `toDuboisOverlayColor()`, y **ningún acertijo puede depender del color** (siempre símbolos, formas, patrones, letras o números).
5. **Audio ambiental fugándose a Lobby/Victoria/Derrota:** `ExploreStage` debe depender de `[escaped, defeatCause]` en su `useEffect` de audio ambiental, y tanto `MonitorLobby`, `EndingEscapeOverlay` como `DefeatSequenceOverlay` llaman explícitamente `stopAmbient()`, `stopIntroMusic()` y `stopThreatCues()`. Además, reservar `03_switch_click` solo para palancas pesadas y `04_paper` exclusivamente para `Field Notes`.
6. **Flash negro al abrir close-ups por primera vez:** Precargar en `ExploreStage` todos los `activeCase.closeups` (RGB+depth) al iniciar la exploración.
7. **Ritmo justo de `ThreatDirector`:** Mantener cooldown `115–135s` tras evasión, alerta real de `3.8s`, nunca disparar ataques con `Field Notes` abierto (+ `4s` de gracia al cerrar), y oscurecer los close-ups (`.closeup-blackout-veil` + `.is-darkened`) cuando se apaga la linterna.
8. **Enemigo a escala humana y movimiento real:** En ventanas (`WindowStalkOverlay`), mantener altura ~`52%` del vidrio con `clip-path` exacto y retirada animada (`3–5s` o al enfocar con linterna). Nunca usar `.webm` para jumpscare (usar secuencia 2-frames WebGL2 + `shakeIntensity`).
9. **Glifos Unicode inconsistentes en Android/Linux:** Preferir íconos SVG inline (como `.hud-weights-icon`) en lugar de emojis/símbolos Unicode (`⚖`) que se ven distintos según la fuente del sistema.
10. **CI Android SDK en `ubuntu-latest`:** No usar `android-actions/setup-android@v3` (falla buscando el paquete obsoleto `tools`); usar el `sdkmanager` preinstalado en `${ANDROID_HOME}/cmdline-tools` para instalar `platforms;android-34`, `build-tools;34.0.0` y `platform-tools`.
11. **QA visual dentro del VM:** Servir `dist/` con `ThreadingTCPServer` en `127.0.0.1` y usar MCP `chrome-devtools-plugin` (`new_page`, `resize_page`, `evaluate_script`, `take_screenshot` sin `filePath`) en `1280×720` y `844×390`.

---

## 6. Pipeline de Compilación Web y Android APK

### Comandos locales de verificación (orden exacto)
```bash
# 1. Validar 200 semillas RNG (Junior + Senior)
npm run validate:rng

# 2. Typecheck + build de producción offline (base: './')
npm run build

# 3. Verificar cero URLs externas en dist/
grep -rnE "https?://" dist/index.html dist/assets/*.css | grep -v "www.w3.org/2000/svg" || echo "OK: 100% offline"

# 4. Sincronizar bundle dist/ hacia el proyecto nativo Capacitor 6 Android
npx cap sync android
```

### Despliegue Web y Compilación APK en GitHub Actions
- **GitHub Pages (automático en cada push a `main`):** `.github/workflows/deploy-pages.yml` ejecuta `npm ci && npm run build` y publica `dist/`.
- **Android APK (manual o por tag `v*`):** `.github/workflows/build-android-apk.yml` ejecuta Node 22 + Java 17 (Temurin) + Android SDK API 34 → `npm ci` → `npm run validate:rng` → `npm run build` → check offline → `npx cap sync android` → `./gradlew assembleDebug --no-daemon` → verifica `< 20 MB` → publica el artifact `BlackoutProtocol-v1.0-offline-apk` (`BlackoutProtocol-v1.0-offline.apk`).
- Disparar desde CLI:
  ```bash
  gh workflow run build-android-apk.yml --ref main
  ```

---

## 7. Checklist de Integración para Fase 2 (Biología: *The Dormant Strain* / `biology-outbreak`)

> **Alineación inicial de ID:** El stub vacío previo en el repo se llamaba `src/cases/biology-dormant/manifest.json`, mientras que los assets recién subidos están en `assets_staging/biology-outbreak/`. Reemplazar el stub `biology-dormant` por **`src/cases/biology-outbreak/`** con `"id": "biology-outbreak"` y actualizar el import en `src/cases/index.ts`.

### A. Archivos nuevos a crear (aislados por expedición)
- [ ] `public/assets/cases/biology-outbreak/` — Procesar los 21 `.jpg` de `assets_staging/biology-outbreak/` a WebP + `_depth.webp` (cuartos `21:9`, 3 close-ups `16:9` con `C0=0.50`, lobby/intro/ending `16:9`, siluetas/jumpscare) y eliminar `assets_staging/biology-outbreak/`.
- [ ] `tools/process_biology_assets.py` (o generalizar `process_physics_assets.py` por CLI `--case`) para convertir staging → WebP + depth.
- [ ] `src/cases/biology-outbreak/manifest.json` — `"id": "biology-outbreak"`, `"status": "playable"`, `intro`, `endingScene`, `endingCaption`, `threat`, `rooms` (grafo en anillo de 3–4 cuartos), `closeups` (3 máquinas biológicas) y `clues` (Junior/Senior, reutilizando texturas de papel de Física).
- [ ] `src/cases/biology-outbreak/rngGenerator.ts` — Generador determinista con semilla `(seed, difficulty)` para los 3 acertijos de Biología (Junior vs. Senior, 0 dependencia de color).
- [ ] `src/cases/biology-outbreak/clueContent.ts` — `resolveBiologyClueCopy(clue, biologyRun)` sincronizado 1:1 con la semilla.
- [ ] `src/cases/biology-outbreak/puzzles/*.tsx` — Los 3 componentes SVG/Canvas diegéticos con Drag & Drop + Tap-to-Place y colores vía `toDuboisOverlayColor()`.
- [ ] `src/cases/biology-outbreak/BioClueDiagrams.tsx` (o extensión modular de diagramas) — Esquemas técnicos de Biología en tinta de laboratorio.
- [ ] Suite RNG de Biología (200 semillas: 100 Junior + 100 Senior) invocada desde `tools/validate_rng.ts`.

### B. Puntos mínimos del motor compartido a desacoplar/extender (sin romper Física)
1. **`src/cases/types.ts`:**
   - Ampliar `ClueDiagramKind` (o abrirlo a `string` / unión por caso) y hacer `PuzzleCalibration` opcional o genérico por disciplina (`Record<string, unknown>` o unión discriminada) para que Biología no herede campos de Breaker/Fuse/Counterweight.
   - Agregar campo opcional `sectorTag?: string` (p. ej. `"BIO-CONTAINMENT C2"`) y `finalPuzzleId: string` + `pilotLamps` opcional en `CaseManifest` para eliminar textos `"SUB-LEVEL B4"` fijos.
2. **`src/cases/index.ts`:**
   - Verificar que `biologyManifest` importado corresponda al ID elegido (`biology-dormant` o `biology-outbreak`).
3. **`src/engine/state/gameStore.ts`:**
   - Generalizar `PuzzleId` a `string` y `solvedPuzzles` a `Record<string, boolean>` inicializado dinámicamente desde `manifest.closeups`.
   - Agregar estado por caso (`biologyRun` + estado de máquinas/recolectables de Biología) generado en `startRun`, `setDifficulty`, `setSelectedCase` y `staffReset` según `selectedCaseId`.
   - En `markPuzzleSolved`, detectar victoria vía `puzzleId === manifest.finalPuzzleId` (con fallback `'counterweight_lock'` para Física) en lugar de hardcodear `'counterweight_lock'`.
4. **`src/ui/MachineCloseupView.tsx`:**
   - Despachar el componente de máquina según `selectedCaseId` + `closeup.id` (manteniendo intacto el bloque actual de `physics-blackout` y agregando el bloque de Biología).
   - Mostrar `.hud-weights-chip` únicamente en Física (`selectedCaseId === 'physics-blackout'`) o convertirlo en un chip genérico de ítem recolectable del caso activo.
5. **`src/ui/ExploreStage.tsx` & `src/ui/TopDiegeticBar.tsx`:**
   - Condicionar `AIRLOCK_PILOT_LAMPS`, `RoomCounterweightPickups` y el chip `⚖ X/4` a `selectedCaseId === 'physics-blackout'` (o a datos declarativos del manifest) y conectar equivalentes de Biología si aplica.
   - Generalizar el botón QA `WIN` para resolver todos los `activeCase.closeups`.
6. **`src/engine/clues/FieldNotesDrawer.tsx` & `src/engine/clues/ClueDiagrams.tsx`:**
   - Enrutar `resolveClueCopy` y `ClueDiagram` según `selectedCaseId` para que Física y Biología coexistan sin mezclar tipos.
7. **`src/ui/MonitorLobby.tsx`, `src/ui/IntroCinematic.tsx`, `src/ui/EndingEscapeOverlay.tsx`, `src/ui/DefeatSequenceOverlay.tsx`:**
   - Reemplazar etiquetas fijas `"SUB-LEVEL B4"` / `"UNIT-B4"` por `activeCase.code` / `sectorTag` del manifest.
   - En `IntroCinematic.tsx`, derivar los timestamps de SFX desde los `beats` del manifest (o por `beat.id`) en vez de tiempos fijos de Física si la Intro de Biología tiene otra duración.
   - En `DefeatSequenceOverlay.tsx`, contar `solvedCount` desde `Object.values(solvedPuzzles).filter(Boolean).length` sobre `activeCase.closeups.length`.
8. **Verificación final antes de cerrar Fase 2:**
   - Regresión obligatoria en Física (`physics-blackout` sigue 100 % jugable de inicio a fin) + QA completo de Biología en `1280×720` y `844×390` + `npm run validate:rng` + `npm run build` + `npx cap sync android` + `build-android-apk.yml` verificando `< 20 MB` (o ajustar umbral si fuera necesario).
