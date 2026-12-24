# Tiến độ dự án — Frostpaw Roll

## 2026-12-24 — Dọn kho & Chốt Game Design
- Đã xóa toàn bộ mã nguồn và tài liệu của game cũ (`index.html`, `src/`, `tests/`, `docs/`, `GAME_DESIGN.md`, `README.md`), giữ lại khung hạ tầng kho (`AGENTS.md`, `pylon.cmd`, `check.cmd`, `.gitignore`, `.gitattributes`, `private/`). Bổ sung `dist/` vào `.gitignore`.
- Hoàn tất phỏng vấn thiết kế (`/grill-me`) và viết đầy đủ tài liệu [GAME_DESIGN.md](file:///d:/Codex/Projects/SnowballShowdown-Dev/GAME_DESIGN.md) cho game 3D **Frostpaw Roll**.
- Lưu ý môi trường: kiểm tra cho thấy máy hiện chưa có `node`/`npm` trên `PATH` (có Python 3.13.17); chưa đọc được `D:\Codex\AGENTS.md` do hạn chế truy cập ngoài kho (`Access is denied`).

## 2026-12-24 — Triển khai Vertical Slice 3D hoàn chỉnh (Swarm Gemini Helium High)
- Điều phối song song 5 agent Gemini Helium (High) (`sim-dev`, `shader-dev`, `render-dev`, `app-dev`, `verifier`) cùng `monitor`.
- **Tầng mô phỏng tách biệt (`src/sim/*`) & kiểm thử (`tests/*`):**
  - Tạo [config.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/sim/config.js), [rng.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/sim/rng.js), [world.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/sim/world.js), [simulation.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/sim/simulation.js) — 100% JS thuần, không phụ thuộc Three.js/DOM.
  - Đầy đủ cơ chế dồn trọng tâm trực tiếp (WASD), độ bền/nứt vỡ/vá tuyết, Katamari-lite cuốn dính 8 loại vật thể, thành phố vô tận 4 khu phố (*Ngõ Tuyết Cổ → Phố Đèn Vàng → Đại Lộ Bão Đêm → Quảng Trường Tuyết Trắng*), đủ 5 mối nguy (gió giật có cảnh báo, băng đen, muối/nắp cống ấm, lề đường & dốc nghiêng, xe cộ/xe ủi tuyết, ống xả hơi nước).
  - Tạo [sim.test.mjs](file:///d:/Codex/Projects/SnowballShowdown-Dev/tests/sim.test.mjs) (11 bài kiểm thử) và [runner.html](file:///d:/Codex/Projects/SnowballShowdown-Dev/tests/runner.html).
- **5 hệ GLSL Shader tùy biến (`src/shaders/*`):**
  - [volumetricLight.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/shaders/volumetricLight.js) — nón ánh sáng thể tích Fresnel + nhiễu gió động.
  - [snowGround.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/shaders/snowGround.js) — tuyết mặt đất lấp lánh (micro-glitter pinpoint) + lún vệt lăn thời gian thực + tối đa 8 đèn vàng + sương mù bão.
  - [snowball.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/shaders/snowball.js) — shader cầu tuyết đa lớp (tản sáng rìa, hạt tuyết 3D, mạng vết nứt Voronoi phát sáng theo độ hư hại, độ bóng ướt/ấm khi chạm muối/hơi nước).
  - [blizzardParticles.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/shaders/blizzardParticles.js) — 4.200 hạt bão tuyết GPU uốn theo gió giật & ánh đèn + shader cột hơi nước bốc lên.
  - [postProcess.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/shaders/postProcess.js) — pipeline hậu kỳ tự viết (HDR/LDR fallback): Bloom ngưỡng chọn lọc cho đèn/neon/vết nứt + viền băng giá Voronoi + radial speed blur + ACES tone mapping.
- **Tầng hiển thị 3D (`src/render/*`):**
  - [trailMap.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/render/trailMap.js), [mouseRig.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/render/mouseRig.js) (chuột 3D thủ tục + vòng thăng bằng phát sáng dưới chân), [worldRenderer.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/render/worldRenderer.js) (chunk động, 6 texture mặt tiền, neon, đèn phố, 6 PointLight pool, xe & đèn pha thể tích), [sceneManager.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/render/sceneManager.js).
- **Vỏ ứng dụng, HUD & âm thanh:**
  - [package.json](file:///d:/Codex/Projects/SnowballShowdown-Dev/package.json), [vite.config.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/vite.config.js), [index.html](file:///d:/Codex/Projects/SnowballShowdown-Dev/index.html) (có `importmap` Three.js r174 để chạy ngay qua Python HTTP server mà chưa cần Node), [styles.css](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/styles.css), [audio.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/audio.js) (Web Audio tự tạo), [main.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/main.js), [README.md](file:///d:/Codex/Projects/SnowballShowdown-Dev/README.md).
- **Lỗi đã phát hiện và sửa khi kiểm thử:**
  - Khắc phục vòng lặp sinh chunk vô hạn ở khung hình đầu tiên (`getSurfaceInfo` trước đây gọi `getChunkAtZ` gây thêm phần tử vào `Map` khi `WorldRenderer` đang duyệt trực tiếp).
  - Tinh chỉnh ánh sáng & shader sau vòng xem ảnh đầu tiên: giảm độ chói đường tuyết và `PointLight` mặt tiền, đổi micro-glitter từ ô vuông sang chấm sáng mịn tần số cao, nâng ngưỡng Bloom để hết phủ mờ midtone, và làm rõ vòng thăng bằng dưới chân chuột.
- **Kết quả kiểm thử (Chrome headless qua `python -m http.server 5173`):**
  - `tests/runner.html`: **11/11 đạt**, 0 lỗi console, 0 ngoại lệ.
  - `index.html`: **0 lỗi/cảnh báo console, 0 lỗi WebGL/GLSL**; đã kiểm tra vòng lặp đầy đủ: màn hình mở đầu → nhấn *Bắt đầu lăn* → điều khiển WASD (15,43 m trong 4,3 giây, bán kính tăng `0,42 → 0,58 m`, cuốn 2 vật thể, độ ẩm 27,3% trên mảng muối, độ bền 89,6% hiện vết nứt) → vỡ cầu (`Quả cầu tuyết đã vỡ tan!`, lưu kỷ lục `1,58 m` vào `localStorage`) → nhấn `R` chơi lại sạch.
- **Việc còn lại / Gợi ý đánh bóng tiếp:**
  - Chưa commit/push. Khi commit cần dùng `.\pylon.cmd` và kiểm tra `.\check.cmd`, `.\pylon.cmd session diff`, `git diff --cached --stat`.
  - Có thể thêm texture hạt muối/bùn ướt cho mảng muối thay vì mảng màu nâu trơn, và thu hẹp vùng viền băng giá màn hình (frost vignette) ở màn hình kết thúc để lộ rõ trung tâm cảnh 3D hơn.
  - Chơi thử trực tiếp với người thật để tinh chỉnh cảm giác giữ thăng bằng, độ khó gió giật và âm thanh Web Audio bằng tai.

## 2026-12-24 — Cài đặt Node.js LTS & npm
- Đã cài **Node.js `v26.15.1`** kèm **`npm 11.21.3`** qua `winget` (`OpenJS.NodeJS.LTS`). Do PowerShell Execution Policy chặn `npm.ps1`, dùng `npm.cmd` trong PowerShell (sau đó đã bật `RemoteSigned` cho CurrentUser nên gõ thẳng `npm` được).
- Chạy `npm.cmd install`: cài 15 gói (`three`, `vite`, ...), 0 lỗ hổng bảo mật.
- Chạy `npm.cmd test` (`node --test tests/sim.test.mjs`): **11/11 đạt**, 0 lỗi (147,5 ms).
- Chạy `npm.cmd run build` (`vite build`): thành công trong 960 ms (`dist/index.html`, `dist/assets/index-DnjDxjfy.css`, `dist/assets/index-BIVXVuPJ.js`). `dist/` và `node_modules/` đã nằm trong `.gitignore`.
- Ghi chú nhỏ: `npm install` có cảnh báo `allowScripts` cho `esbuild@0.25.12` (không ảnh hưởng build). Vite cảnh báo chunk JS > 500 kB (bình thường do gói kèm Three.js).

## 2026-12-24 — Nâng cấp v2: Vật lý con lắc ngược bậc 2 & Open-World Midtown Manhattan NYC (Swarm Helium High)
- **Vật lý & điều khiển tốt hơn (`src/sim/config.js`, `src/sim/simulation.js`):**
  - Thay lò xo bậc 1 bằng động lực học **con lắc ngược bậc 2 ghép cầu lăn** (`bx, bz, vbx, vbz, crouch, leanX, leanZ`), làm mượt đầu vào số `WASD` (`11,5/s`), trọng lực lật khỏi đỉnh cầu (`gravityTopple`), phản lực quán tính (`inertialKick`), đánh lái ngược cứu trượt sâu (`rimMinControl`), và bám rãnh trên tuyết so với trượt ngang trên băng đen.
  - Bổ sung phím **`Space / Shift` (`brace`)** hạ trọng tâm, tăng giảm chấn `1,85×`, giảm lực lật gió `0,45×` và tạo lực phanh cào tuyết mượt mà.
  - Lưu `prevBall` / `prevMouse` và xuất `sim.getInterpolatedState(alpha)` (nội suy quaternion slerp + góc quay ngắn nhất) để render mượt mà ở 120/144 Hz.
- **Bản đồ Open-World Midtown Manhattan NYC (`src/sim/nycMap.js`, `src/sim/world.js`):**
  - Thay hoàn toàn hành lang sinh ngẫu nhiên bằng bản đồ mở **`480m × 520m`** theo bố cục Manhattan thực tế: 15 đoạn đường (đại lộ 8th/7th/6th/5th/Park Ave, đường chéo **Broadway**, phố ngang 59th/50th/46th/42nd/34th/23rd St), 8 khu vực & danh lam (**Central Park South** & đồi tuyết + **Wollman Rink**, **Columbus Circle**, **Times Square** & dốc **TKTS Red Steps**, **Rockefeller Center** & sân băng + cây thông 18m, **Bryant Park** & NYPL, **Herald Square**, **Empire State Building** 118m, **Flatiron** hình nêm tam giác).
  - Spatial Hash Grid `O(1)` (`cellSize = 24`) cho 224 đèn phố, 480 vật thể Katamari 5 bậc (thêm `mailbox`, `hotdogcart`), 46 mảng băng/muối, 30 hố hơi nước ConEd, 63 cây thông và 14 xe Taxi vàng / xe ủi tuyết DSNY chạy khép kín.
  - Kiểm tra va chạm chính xác vòng tròn vs OBB (nhà thường) và vòng tròn vs tam giác (Flatiron wedge).
- **Shader & Đồ họa v2 (`src/shaders/*`, `src/render/*`):**
  - [snowGround.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/shaders/snowGround.js): hỗ trợ `vertexColors` theo từng `zone`/`surface`, muối bùn loang lổ có hạt muối trắng lấp lánh, vết trượt khắc trên sân băng, tầm nhìn sương mù mở `fogDensity = 0.0092`.
  - [nycBillboard.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/shaders/nycBillboard.js) (mới): shader biển quảng cáo LED Times Square hoạt hình HDR (`1.2–1.9`) với lưới subpixel cho Bloom.
  - [postProcess.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/shaders/postProcess.js): thu gọn viền băng giá Voronoi chỉ ôm sát mép màn hình (`smoothstep(0.56, 1.04, ...)`), giữ trung tâm trong trẻo ngay cả lúc Game Over.
  - [worldRenderer.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/render/worldRenderer.js): 16 tile địa hình tĩnh (`4×4`), `THREE.InstancedMesh` cho đèn phố/cây thông, pool 8 `PointLight` + 14 nón ánh sáng thể tích gần nhất, các công trình biểu tượng & Taxi vàng/DSNY xoay theo `v.yaw`.
  - [mouseRig.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/render/mouseRig.js): hoạt ảnh cúi bám trụ (`crouch`), nghiêng đối trọng và mũi tên chỉ hướng đà lệch tâm `(vbx, vbz)` trên vòng thăng bằng.
  - [sceneManager.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/render/sceneManager.js): tiêu thụ `getInterpolatedState(alpha)`, camera mở 360° far clip `500`, FOV động (`54..62`).
- **Điều khiển 360°, Mini-map NYC & Âm thanh (`index.html`, `src/styles.css`, `src/main.js`, `src/audio.js`, `README.md`):**
  - Gỡ giới hạn góc camera, khởi tạo `camYaw = Math.PI` từ Central Park South nhìn về Nam xuống đường chân trời Midtown; camera tự bám mềm theo hướng lăn sau cooldown `0,9s`.
  - Thêm bản đồ nhỏ **Midtown NYC** thời gian thực góc dưới phải (phím `Tab` / `N`) hiển thị đường phố, Broadway, công viên, sân băng, 8 ký hiệu danh lam, taxi/xe ủi di chuyển và góc nhìn người chơi.
  - Thêm huy hiệu `#brace-badge` (`Đang bám trụ`) và 3 lớp âm thanh Web Audio mới (cào tuyết khi phanh, lướt băng sân trượt, nền gió đêm NYC).
- **Kiểm thử & Nghiệm thu v2:**
  - `npm test` (`node --test tests/sim.test.mjs`): **12/12 đạt**, 0 lỗi (395,8 ms).
  - `npm run build` (`vite build`): thành công trong **1,60 s**.
  - Chrome headless (`127.0.0.1:5173`): `tests/runner.html` **12/12 đạt**; `index.html` **0 lỗi/cảnh báo console, 0 lỗi WebGL/GLSL**; đã xác nhận xuất phát Central Park South, lăn xuống dốc, bám trụ `Space`, xoay camera 360° vượt `±1.3 rad`, cuốn vật thể, bản đồ nhỏ NYC sống động, Times Square LED, ConEd steam, mảng bùn muối hạt, sân băng Rockefeller + Taxi vàng, Game Over viền băng gọn và nhấn `R` chơi lại sạch.
- **Việc còn lại:**
  - Chưa commit/push. Khi commit cần dùng `.\pylon.cmd` và kiểm tra `.\check.cmd`, `.\pylon.cmd session diff`, `git diff --cached --stat`.
  - Có thể bổ sung `favicon.ico` để hết 404 nhỏ trên console trình duyệt, và chơi thử trực tiếp để tinh chỉnh thêm cảm giác quán tính bậc 2, tốc độ taxi và góc nhìn ngắm trọn cây thông Rockefeller / tháp Empire State từ đường phố.

## 2026-12-24 — Tối ưu hiệu năng, La bàn gió 360° & Cân bằng bằng bot (v2.1)
- **Giảm lag CPU & GPU:**
  - `src/sim/world.js` & `src/sim/nycMap.js`: đổi key chuỗi sang số nguyên đóng gói `((cx + 1024) << 12) | (cz + 1024)` trong `SpatialGrid`, dùng stamp khử trùng lặp thay `Set`, thêm lọc AABB trong `getSurfaceInfo`, và cache bản mẫu bản đồ NYC tĩnh theo seed (chỉ clone mảng `props`).
  - `src/shaders/postProcess.js` & `src/shaders/snowGround.js`: hạ Bloom từ `0.5x` xuống **`0.25x`** (1 pass tách H+V, ~8× ít fill-rate hơn), thoát sớm hoàn toàn Voronoi `frostCrystal` ở vùng giữa và khi trời êm (`frost <= 0.04 || radialEdge < 0.48`), giảm `fbm` mặt tuyết & viền băng từ 4 → 2 octave.
  - `src/render/worldRenderer.js` & `src/render/sceneManager.js`: culling 480 vật thể theo bucket `32m` (`PROP_CULL_RADIUS = 56m`), gộp vạch kẻ đường/vạch qua đường thành 2 `InstancedMesh`, giảm lưới địa hình `48×52 → 32×34`, chọn top-14 đèn bằng partial scan thay `sort()`, culling xe/hố hơi nước xa, giới hạn `pixelRatio ≤ 1.5`, giảm hạt tuyết `4.200 → 2.200`, đặt `frostIntensity = 0` khi lăn êm.
  - Draw calls trên Chrome giảm còn **`365`** (từ `606` trước đó), `npm test` nhanh ~2,6× (**154,4 ms** so với 395,8 ms), `vite build` **822 ms**.
- **Chỉ hướng gió 360° chi tiết:**
  - HUD (`index.html`, `src/styles.css`, `src/main.js`): thay mũi tên `←/→` bằng **La bàn gió 360°** xoay SVG theo góc camera + **nhãn 8 hướng tiếng Việt** (*Gió chéo trước-trái ↖*, góc `-45°`, ...) + gợi ý *Nghiêng ngược chiều gió · Giữ Space bám trụ*.
  - Bản đồ nhỏ NYC: thêm huy hiệu vector gió thế giới **`GIÓ`** góc trên phải (giới hạn tần suất vẽ lại minimap ~27 Hz).
  - Không gian 3D (`src/render/mouseRig.js`, `src/render/sceneManager.js`): thêm **chevron gió phát sáng 3D** xoay quanh vòng thăng bằng và **28 dải gió 3D mờ (additive wispy ribbons)** bay ngang khung theo đúng hướng gió.
- **Bot chạy thử thật & giảm nhẹ độ khó giữ thăng bằng (`tests/botBalance.mjs`):**
  - Bot tuân thủ tuyệt đối đầu vào người chơi (`{ forward, right, cameraYaw, brace }`), chạy **8 seed × 60 giây × 3 hồ sơ** (`beginner`, `average`, `aggressive`, tổng 86.400 tick trong 368 ms).
  - Tinh chỉnh `src/sim/config.js` & `src/sim/simulation.js`: `gravityTopple 5.4→3.7`, `inertialKick 0.14→0.095`, `windPushBase 14.5→10.8`, `windPushPerRadius 3.6→2.3`, `windPushMax 24→16.5`, `rimMinControl 0.42→0.60`, `dampingBase 8.4→9.5`, `slopeTilt 2.4→1.7`, `curbKick 1.25→0.16`, và thêm `fallGraceTime = 0.16s` (tự reset khi cứu về `< 0.98`).
  - Kết quả bot **trước → sau**:
    - `beginner`: sống sót `25% → 75%`, ngã `5 → 0`, đường kính TB `5,57 m → 6,72 m`.
    - `average`: sống sót `62,5% → 87,5%`, ngã `0 → 0`, đường kính TB `6,38 m → 7,27 m`.
    - `aggressive`: sống sót `12,5% → 75%`, ngã `6 → 1`, đường kính TB `4,44 m → 6,15 m`.
- **Kiểm thử v2.1:**
  - `npm test`: **13/13 đạt** trong **154,4 ms** (thêm bài kiểm thử `fallGraceTime`).
  - `npm run build`: thành công trong **822 ms**.
  - Chrome headless: `tests/runner.html` **13/13 đạt**, `index.html` **0 lỗi console/WebGL/GLSL**; đã xác nhận trực quan ảnh `nyc_wind_compass_v21.png` (la bàn gió `-45°`, vector `GIÓ` trên minimap, chevron gió 3D và dải gió mảnh mượt quanh cầu tuyết).
- **Việc còn lại:**
  - Chưa commit/push. Có thể thêm `favicon.ico` để bỏ 404 nhỏ và chơi thử trực tiếp để cảm nhận mức độ khó mới.

## 2026-12-24 — Nâng cấp v3: Chỉ lớn khi nhặt đồ (12m), Càng to càng khó & Giao thông ngã tư NYC thực tế
- **Luật mới (`src/sim/config.js`, `src/sim/simulation.js`):**
  - Đặt `growthPerMeter = 0`: lăn trên tuyết sạch **không** làm tăng bán kính mà chỉ giúp vá vết nứt và làm khô độ ẩm. Mọi tăng trưởng đều đến từ nhặt/cuốn vật thể (`dr = bonus / max(0.5, r / absorbRadius)^0.35`, trần **`12,0 m` / `maxRadius = 6,0 m`**).
  - Khôi phục độ khó sắc nét v2 (`gravityTopple = 5.4`, `inertialKick = 0.14`, `dampingBase = 8.4`, `rimMinControl = 0.42`, `windPushBase = 14.5 → 28.0`, `fallGraceTime = 0.06s`) **và tăng dần độ khó theo kích thước cầu** (`sizeToppleScale +65%`, `sizeInertialScale +45%`, `sizeFootworkPenalty -28%`).
- **Hệ sinh thái nhặt đồ NYC 5 bậc (`src/sim/nycMap.js`, `src/sim/world.js`, `src/render/worldRenderer.js`):**
  - 670 vật thể trải đều 5 bậc: **Bậc 1 Rác phố** (`can`, `coffee`, `newspaper`, `pizzabox`, `brick`), **Bậc 2 Đồ phố nhỏ** (`cone`, `crate`, `trashbin`, `bollard`, `hydrant`, `mailbox`), **Bậc 3 Tiện ích phố, Cây & Đèn** (`bench`, `hotdogcart`, `newsstand`, nhổ `tree` từ `r ≥ 2,0m` và nhổ `lamp` từ `r ≥ 2,35m` — ẩn `InstancedMesh` và ngắt `PointLight`/nón sáng khi bị nhổ), **Bậc 4 Xe cộ NYC** (`parkedcar` từ `2,75m`, `taxi` đang chạy từ `3,1m`, `plow` từ `3,9m` — tự hồi sinh xe sau 12s), **Bậc 5 Quảng trường lớn** (`kiosk` từ `4,3m`, `ornament` từ `4,6m`).
  - Mở rộng các đại lộ chính (`10,5–12,5 m`) để cầu lớn 10–12 m vẫn có lộ trình chiến thuật qua đại lộ & quảng trường.
- **Giao thông 4 hướng thực tế (`src/sim/nycMap.js`, `src/sim/world.js`, `src/render/worldRenderer.js`):**
  - `buildFilletedRoute()` vát cung tròn mượt tại mọi góc cua (`R = 8 m`, hết bẻ lái 90° gắt), giới hạn tốc độ góc quay (`2,4 rad/s`), giảm tốc khi vào cua (`0,45×`) và **bật xi-nhan vàng nhấp nháy trước `22 m`**.
  - 14 **đèn giao thông 3D 4 hướng** luân phiên Bắc–Nam / Đông–Tây (`8,5s Xanh / 2,2s Vàng / 1,0s Đỏ toàn phần`); xe chủ động phanh (`braking = true`, đèn phanh đỏ sáng) dừng trước vạch và xếp hàng sau xe trước.
- **HUD, Mini-map & Âm thanh (`index.html`, `src/styles.css`, `src/main.js`, `src/audio.js`, `README.md`):**
  - Thêm thẻ bậc cuốn `#pickup-tier-box` góc trên trái (`Cuốn: Rác phố` → `Kế tiếp: Đồ phố nhỏ (1.12 m)`, tự ẩn dòng kế tiếp ở bậc 5).
  - Mini-map NYC vẽ chấm **đèn giao thông live**, vòng tròn **xi-nhan nhấp nháy** trên xe sắp rẽ và ẩn xe đã bị cuốn.
  - Âm thanh cuốn đồ phân tầng độ nặng & cao độ theo từng bậc vật thể.
- **Kiểm thử & Bot playtest v3:**
  - `npm test` (`node --test tests/sim.test.mjs`): **16/16 đạt** trong **215,7 ms**.
  - `npm run build`: **thành công trong 902 ms**.
  - `node tests/botBalance.mjs` (bot tự tìm đồ nhặt theo đúng đầu vào người chơi, 8 seed × 60 giây × 3 hồ sơ, 681 ms):
    - `beginner`: sống sót `12,5%`, TG TB `44,8s`, ngã `7`, nhặt TB `25,1`, ĐK TB `3,16 m`, `peakSmall 0,514 → peakLarge 1,046`.
    - `average`: sống sót `100%`, TG TB `60,0s`, ngã `0`, nhặt TB `27,3`, ĐK TB `3,39 m`, `peakSmall 0,423 → peakLarge 0,512`.
    - `aggressive`: sống sót `0%`, TG TB `27,7s`, ngã `7` / vỡ `1`, nhặt TB `19,0`, ĐK TB `2,50 m`, `peakSmall 0,470 → peakLarge 1,023`.
  - Chrome headless (`127.0.0.1:5173`): `tests/runner.html` **16/16 đạt**, `index.html` **0 lỗi console/WebGL/GLSL**; đã xác nhận lăn tuyết sạch không tăng bán kính (`0,4200 → 0,4200 m`) nhưng vẫn vá nứt (`0,72 → 0,775`), cuốn `can/pizzabox`, nhổ `lamp/tree/taxi` ở cầu `8,69 m` (Bậc 5), đèn giao thông 3D + chấm đèn mini-map live (`nyc_v3_intersection_traffic.png`, `nyc_v3_giant_ball.png`).
- **Việc còn lại:**
  - Chưa commit/push. Có thể thêm `favicon.ico` để bỏ 404 nhỏ và chơi thử thực tế ở bậc 4–5 (khi nhổ đèn, cây & Taxi vàng) để tinh chỉnh thêm cảm giác camera & nhịp đèn giao thông.

## 2026-12-24 — Nâng cấp v3.1: Hấp thụ tuyết nhẹ, Làm sạch bản đồ & Rác kiểu *Tasty Planet Lite*
- **Hấp thụ tuyết nhẹ (`src/sim/config.js`, `src/sim/simulation.js`):**
  - Bật lại `growthPerMeter = 0.0028` (giảm dần theo `1 / (1 + rDelta * 0.45)`) để lăn trên tuyết sạch vẫn tích thêm lớp mỏng và vá nứt; ăn đồ NYC vẫn là nguồn tăng trưởng chính tới `12,0 m`.
- **Sửa triệt để lỗi chồng lấn bản đồ & xe đậu (`src/sim/nycMap.js`, `src/sim/world.js`, `src/render/worldRenderer.js`):**
  - Di dời các tòa nhà lấn lòng đường/Broadway (`bld_ts_west_2`, `bld_ts_south`, `bld_ts_east_1`, `bld_flatiron`, `bld_nypl`, `ramp_bryant_marble`) và kiểm tra 9 điểm (tâm, 4 góc, trung điểm 4 cạnh) cho toàn bộ 77 tòa nhà → **`badBld = 0`**.
  - `_buildRoadMarkings` cắt bỏ toàn bộ vạch vàng/trắng nằm trong `isInsideBuilding(x, z, 2.2)`, ngoài vùng `road`, hoặc trong bán kính `13,5 m` của lõi ngã tư → hết hoàn toàn vạch kẻ đâm xuyên tòa nhà.
  - 16 xe `parkedcar` chỉ đặt **song song sát lề ngoài đại lộ**, cách xa ngã tư (`> 20 m`), Broadway (`> 18 m`), quảng trường và tâm tuyến xe chạy (`> 3,8 m`) → **`badCar = 0`**; có phủ tuyết nóc & đèn đỗ xe vàng ấm để phân biệt rõ với xe hỏng. Taxi vàng đang chạy vẫn hốt được ở Bậc 4 (`r ≥ 3,1 m`).
- **Rác & phản hồi kiểu *Tasty Planet Lite* (`src/sim/config.js`, `src/render/worldRenderer.js`, `src/render/sceneManager.js`, `src/audio.js`):**
  - Thêm 4 loại rác mới (`bottle`, `plasticbottle`, `trashbag`, `cardboard`) và dựng lại sắc nét `can`, `coffee`, `pizzabox`, `newspaper`; bố trí thành cụm dọc lối Central Park, vỉa hè, rìa quảng trường (giữ trống làn xe chạy).
  - Thêm `InstancedMesh` (≤ 48 vòng = 1 draw call) vẽ **vòng sáng xanh-vàng mờ (*edible ground rings*)** dưới các vật thể & xe Taxi/DSNY đang đủ cỡ cuốn trong tầm `24 m`.
  - Thêm hiệu ứng **cầu phồng nhẹ đàn hồi (*pop-swell* ~0,18s)** và **âm thanh combo nâng cao độ** (`× 1.06^combo` trong cửa sổ `1,6s`, âm thanh riêng cho chai thủy tinh, chai nhựa, túi rác, hộp các-tông).
- **Kiểm thử & Bot Playtest v3.1:**
  - `npm test` (`node --test tests/sim.test.mjs`): **19/19 đạt** trong **202,5 ms** (gồm bài test Map Integrity `badBld: 0`, Parked Car Placement `badCar: 0`, hấp thụ tuyết nhẹ & rác mới).
  - `npm run build`: thành công trong **886 ms**.
  - `node tests/botBalance.mjs` (8 seed × 60s × 3 hồ sơ, 727 ms):
    - `beginner`: sống sót `0%`, TG TB `36,1s`, nhặt TB `34,1`, ĐK TB `3,14 m`, `peakSmall 0,351 → peakLarge 1,052`.
    - `average`: sống sót `100%`, TG TB `60,0s`, nhặt TB `49,8`, ĐK TB `4,11 m`, `peakSmall 0,410 → peakLarge 0,474`.
    - `aggressive`: sống sót `0%`, TG TB `22,0s`, nhặt TB `32,0`, ĐK TB `2,97 m`, `peakSmall 0,474 → peakLarge 1,042`.
  - Chrome headless (`127.0.0.1:5173`): `tests/runner.html` **19/19 đạt**, `index.html` **0 lỗi console/WebGL/GLSL**; đã xác nhận hấp thụ tuyết nhẹ (`0,4200 → 0,4363 m`, vá nứt `0,72 → 0,83`), hốt `taxi` ở `r = 3,35 m`, cụm rác *Tasty Planet* rõ nét kèm vòng sáng ăn được (`nyc_v31_trash_clusters.png`), và đường phố sạch không vạch kẻ đâm nhà / xe đậu sát lề (`nyc_v31_clean_streets.png`).
- **Việc còn lại:**
  - Chưa commit/push. Có thể thêm `favicon.ico` để bỏ 404 nhỏ và chơi thử trực tiếp để cảm nhận nhịp combo & cụm rác mới.

## 2026-12-24 — Nâng cấp v3.2: Giao thông NYC đông đúc (36 xe), Tỷ lệ thực 1:1, Hút tuyết sống động & Bám trụ trơn hơn khi cầu lớn
- **Giao thông NYC nhộn nhịp (`src/sim/config.js`, `src/sim/nycMap.js`, `src/render/worldRenderer.js`, `src/main.js`):**
  - Mở rộng từ 4 tuyến (14 xe) lên **7 tuyến khép kín với 36 xe** (**24 Taxi vàng, 6 Black Cab/Sedan tối màu `sedan` và 6 xe ủi tuyết DSNY**) kèm **22 xe đậu sát lề** (`badBld = 0`, `badCar = 0`).
  - Hỗ trợ đầy đủ xe `sedan` tối màu (đèn pha thể tích, xi-nhan vàng, đèn phanh đỏ, hốt được ở Bậc 4, hiện chấm xám viền sáng trên mini-map cùng vòng xi-nhan).
- **Căn chỉnh tỷ lệ chuẩn thực tế 1:1 (`src/sim/config.js`, `src/render/worldRenderer.js`):**
  - Đồng bộ mesh 3D & hitbox mô phỏng theo mét thực khớp với Taxi vàng (`1,92 × 4,44 × 1,52 m`): ghế công viên (`2,0 × 0,68 × 0,90 m`), xe bán hotdog (`1,85 × 1,05 × 2,55 m`), sạp báo (`3,4 × 2,0 × 2,75 m`), ki-ốt mùa đông (`4,4 × 3,4 × 3,45 m`), xe đậu sát lề (`1,92 × 4,44 × 1,52 m`), thùng rác, hộp thư, trụ cứu hỏa, nón giao thông, thùng gỗ, túi rác.
- **Cảm nhận rõ rệt việc hấp thụ tuyết (`src/sim/config.js`, `src/sim/simulation.js`, `src/render/sceneManager.js`, `src/render/trailMap.js`, `src/audio.js`, `index.html`, `src/main.js`):**
  - Nâng `growthPerMeter = 0.0068` (`snowGrowthTaper = 0.32`), xuất `ball.snowAbsorbRate` trong state, snapshot và nội suy.
  - Thêm huy hiệu xanh băng **`+ Tuyết`** cạnh `#hud-diameter` (đổi sang cam **`Đang tan!`** trên muối/hơi nước), luồng **hạt tuyết xốp cuộn lên cầu** từ mặt đất, rãnh lún `TrailMap` sâu nét hơn, và lớp **âm thanh nén tuyết giòn** trong Web Audio.
- **Cầu càng lớn càng trơn — vẫn bám nhưng phải di chuyển (`src/sim/config.js`, `src/sim/simulation.js`, `src/main.js`):**
  - Thêm `sizeDampPenalty = 0.48`, thu hẹp `braceDampingMult` theo kích thước (`1,55 → 1,05`), thêm **lực trượt vỏ cầu lăn (`slipShearScale = 0.18`)**, và phân biệt **bám thụ động vs chủ động**: giữ `Space/Shift` mà đứng yên làm yếu lực giữ tâm (`0,72 → 0,36`), còn **vừa bám vừa lắc `WASD`** tăng độ bám chủ động (`× 1,28`).
  - Khi giữ `Space/Shift` trên cầu lớn (`r ≥ 1,6 m`), `#brace-badge` hiển thị nhắc nhở **`Đang bám trụ · Lắc WASD giữ thăng bằng!`**.
- **Kiểm thử & Bot Playtest v3.2:**
  - `npm test` (`node --test tests/sim.test.mjs`): **21/21 đạt** trong **227,9 ms**.
  - `npm run build`: thành công trong **883 ms**.
  - `node tests/botBalance.mjs` (8 seed × 60s × 3 hồ sơ, 1017 ms):
    - `beginner`: sống sót `0%`, TG TB `36,4s`, nhặt TB `37,0`, ĐK TB `4,26 m`, `peakSmall 0,348 → peakLarge 1,080`.
    - `average`: sống sót `100%`, TG TB `60,0s`, nhặt TB `39,5`, ĐK TB `4,50 m`, `peakSmall 0,411 → peakLarge 0,493`.
    - `aggressive`: sống sót `0%`, TG TB `20,1s`, nhặt TB `27,0`, ĐK TB `3,13 m`, `peakSmall 0,474 → peakLarge 1,051`.
  - Chrome headless (`127.0.0.1:5173`): `tests/runner.html` **21/21 đạt**, `index.html` **0 lỗi console/WebGL/GLSL**, **`293 draw calls`** ngay cả khi có **36 xe chạy + 22 xe đậu**; đã xác nhận huy hiệu **`+ Tuyết`**, hạt tuyết cuộn lên, xe hotdog/xe đậu 1:1, mini-map nhộn nhịp (`nyc_v32_snow_pack_scale.png`, `nyc_v32_bustling_traffic.png`) và bám trụ chủ động trơn hơn khi cầu lớn.
- **Việc còn lại:**
  - Chưa commit/push. Có thể thêm `favicon.ico` để bỏ 404 nhỏ và chơi thử trực tiếp để tinh chỉnh cảm giác lăn/bám ở cầu lớn 6–12 m.

## 2026-12-24 — Nâng cấp v4: Gió tự nhiên điện ảnh, Hấp thụ 100% phố NYC, Xe bỏ chạy & Chế độ Xem Bot chơi (`B`)
- **Gió hoàn toàn tự nhiên & điện ảnh (`src/shaders/postProcess.js`, `src/shaders/blizzardParticles.js`, `src/shaders/volumetricLight.js`, `src/render/mouseRig.js`, `src/render/sceneManager.js`, `index.html`, `src/main.js`):**
  - Gỡ bỏ hoàn toàn la bàn `#wind-banner`, vector `GIÓ` trên mini-map và mũi tên chevron 3D nhân tạo.
  - Báo hiệu ngay từ gió nhẹ (`warning`): bông tuyết nghiêng sớm theo hướng gió, dải **tuyết bay là mặt đất (*ground spindrift*)** trắng mờ lướt qua phố, **khăn quàng đỏ của chú chuột** bay thẳng xuôi gió như chong chóng gió sống (+ tai cụp nhẹ), sương nón đèn phố & khói hơi nước ConEd uốn theo gió, tiếng gió rít nổi lên sớm.
  - Khi gió giật (`gust`): **camera nghiêng nhẹ (*Dutch-tilt* `±0,042 rad`)**, hơi mở rộng góc nhìn (`FOV +3,5°`), **sương băng mờ bất đối xứng** quất mạnh hơn vào cạnh màn hình đón gió trong khi cạnh xuôi gió thoáng hơn, sắc lạnh bão tuyết dịu hơn.
- **100% vật thể đường phố đều hấp thụ được (`src/sim/nycMap.js`, `src/sim/simulation.js`, `src/render/worldRenderer.js`):**
  - Mọi rác/đồ phố, cây thông (`2,0 m`), cột đèn (`2,35 m`), **14 cột đèn giao thông 3D** (`2,55 m`, ẩn cột & gắn mini `trafficlight` lên cầu khi nhổ!), xe đậu (`2,75 m`), Taxi/Sedan đang chạy (`3,1 m`), xe ủi DSNY (`3,9 m`), ki-ốt (`4,3 m`) và quả châu khổng lồ (`4,6 m`) đều có `absorbRadius ≤ maxRadius (6,0 m)`.
- **Xe ô tô hoảng loạn bỏ chạy khi cầu quá lớn (`src/sim/world.js`, `src/render/worldRenderer.js`, `src/main.js`, `src/audio.js`):**
  - Khi cầu đủ cỡ ăn xe tiến gần `< 36 m`, xe bật `fleeing = true`, **bấm còi kép NYC (`carHorn`, `beep-beep!`)**, nháy nhanh **cả 4 đèn hazard (~8 Hz)**, tung bụi tuyết bánh xe, vượt đèn đỏ, đạp ga **`1,55×`** (hoặc **lùi gấp `-1,15×`** nếu cầu chắn ngay trước mặt để không bao giờ đâm xuyên nhà!) và nháy vòng cảnh báo đỏ-vàng trên mini-map.
- **Chế độ Xem Bot chơi trực tiếp (`src/sim/botPlayer.js`, `index.html`, `src/main.js`, `tests/botBalance.mjs`):**
  - Tách module bot dùng chung `src/sim/botPlayer.js` (chỉ dùng đầu vào người chơi hợp lệ `{ forward, right, brace }`, không gian lận).
  - Thêm nút **`Xem Bot chơi (B)`** trên màn hình mở đầu, phím tắt **`B`** bật/tắt bất cứ lúc nào, thanh `#bot-hud` hiển thị ý định tiếng Việt (`Đang gom rác`, `Đuổi bắt Taxi!`, `Bám trụ chống gió`...) và **các phím `W A S D / SPACE` sáng live** theo thao tác bot; tự chơi lại sau `2,4s` khi kết thúc lượt.
- **Kiểm thử & Bot Playtest v4:**
  - `npm test` (`node --test tests/sim.test.mjs`): **24/24 đạt** trong **234,3 ms** (thêm test hấp thụ 100% + nhổ đèn giao thông, xe hoảng loạn bỏ chạy/lùi gấp + `carHorn`, và `createBotController` hợp lệ).
  - `npm run build`: thành công trong **883 ms**.
  - `node tests/botBalance.mjs` (1062 ms): `beginner` `0%` (`34,5s`, `4,02 m`), `average` `100%` (`60,0s`, `4,47 m`, `38,6` món), `aggressive` `0%` (`20,1s`, `3,14 m`).
  - Chrome headless (`127.0.0.1:5173`): `tests/runner.html` **24/24 đạt**, `index.html` **0 lỗi console/WebGL/GLSL**, **`319 draw calls`**; đã kiểm chứng ảnh chụp **Xem Bot chơi live** (`nyc_v4_bot_live.png` — phím `W A` sáng, cuốn 6 món lên `1,35 m` trong `2,28s`) và **Gió tự nhiên + xe bỏ chạy** (`nyc_v4_fleeing_wind.png` — không còn la bàn/chevron, tuyết bay mặt đất, sương bất đối xứng, nghiêng camera, đèn hazard & vòng cảnh báo mini-map ở cầu `7,51 m`).
- **Việc còn lại:**
  - Chưa commit/push. Có thể thêm `favicon.ico` để bỏ 404 nhỏ.
  - Lưu ý quota: `gemini-helium-high` và `gemini-4-neon-high` còn ~3–14% trong chu kỳ hiện tại; nếu chạy đợt sửa tiếp theo có thể cân nhắc đổi model khi cần.

## 2026-12-24 — Tinh chỉnh v4.1: Sương gió mềm tự nhiên (bỏ viền nứt) & Bot chỉ bám trụ khi có gió
- **Bỏ hoàn toàn viền nứt Voronoi (`src/shaders/postProcess.js`):**
  - Xóa hàm `frostCrystal` tạo đường nứt góc cạnh.
  - Thay bằng 2 lớp **sương tuyết mờ mềm trôi theo gió** (*soft organic lens mist & blowing snow haze*) ôm sát mép ngoài màn hình và dày hơn ở cạnh đón gió, giữ trung tâm sắc nét và tự nhiên.
- **Bot chỉ dùng bám trụ (`brace` / đè `Space`) khi có gió giật (`src/sim/botPlayer.js`):**
  - Khi trời êm (`windState !== 'gust'`), `brace` luôn `false` — bot tự cân bằng hoàn toàn bằng đánh lái mượt `WASD` (ngay cả khi cầu lớn).
  - Chỉ trong đợt gió giật (`gust`), bot mới nhấn `Space` khi `(windStrength > 0.35 || balMag > 0.40)` với cờ quyết định một lần cho mỗi đợt gió (hết nhấp nháy từng tick).
- **Kiểm thử & Bot Playtest v4.1:**
  - `tests/sim.test.mjs`: thêm khẳng định `inp.brace === false` khi `wind.state === 'calm'`.
  - `npm test`: **24/24 đạt** trong **244,78 ms**.
  - `npm run build`: thành công trong **875 ms**.
  - `node tests/botBalance.mjs` (8 seed × 60s × 3 hồ sơ, `1.147 ms`):
    - `beginner`: sống sót `12,5%`, TG TB `36,0s`, ngã `7`, nhặt TB `32,4`, ĐK TB `4,49 m`, `peakSmall 0,348 → peakLarge 1,008`.
    - `average`: sống sót `62,5%`, TG TB `57,3s`, ngã `3`, nhặt TB `49,6`, ĐK TB `6,48 m`, `peakSmall 0,411 → peakLarge 0,764`.
    - `aggressive`: sống sót `0%`, TG TB `29,7s`, ngã `8`, nhặt TB `34,8`, ĐK TB `4,48 m`, `peakSmall 0,474 → peakLarge 1,074`.
- **Việc còn lại:**
  - Chưa commit/push. Có thể thêm `favicon.ico` để bỏ 404 nhỏ và xem lại trực tiếp màn gió giật + chế độ `Xem Bot chơi (B)`.

## 2026-12-24 — Nâng cấp v5: Đêm Giáng Sinh Midtown NYC (Ông già Noel thả quà, Đồ Noel, Gió xoáy kiểu *Ghost of Tsushima* & Rìa đảo vô tận)
- *(Không gọi Codex CLI ở đợt này để tránh xung đột ghi tệp song song với swarm và tránh làm rối lịch sử phiên Pylon; cả 5 agent Helium đã hồi 93% quota và đảm nhiệm toàn bộ.)*
- **Giảm nhẹ độ khó để khám phá sâu vào trung tâm (`src/sim/config.js`, `src/sim/simulation.js`, `src/sim/botPlayer.js`):**
  - Nới thông số thăng bằng (`gravityTopple = 4.1`, `dampingBase = 9.2`, `inertialKick = 0.105`, `rimMinControl = 0.54`, `windPushBase = 11.2`, `fallGraceTime = 0.12s`), vẫn giữ độ trơn tăng theo kích thước cầu (`0.52/0.36/0.24/0.40`).
  - Bot tham quan Midtown chủ động hướng về địa danh chưa khám phá và quà Ông già Noel, tuyệt đối không bấm `Space` lúc trời êm.
- **Đường phố thoáng & trang trí Noel lung linh (`src/sim/nycMap.js`, `src/render/worldRenderer.js`):**
  - Giảm từ ~670 → **390 vật thể Noel chọn lọc** và ~64 → **36 cây thông cảnh quan**; dọn sạch rìa đảo ngoài `|x| <= 204, |z| <= 234` (`badBld = 0`, `badCar = 0`).
  - Thêm 10 mẫu 3D Giáng sinh: `gift`, `biggift`, `candycane`, `bauble`, `bell`, `gingerbread`, `wreath`, `lantern`, `snowman`, `xmas_tree`, cùng **vòng hoa Noel + nơ đỏ gắn trên cột đèn phố** (`InstancedMesh`).
- **Ông già Noel bay qua nóc nhà thả quà dù (`src/sim/simulation.js`, `src/render/santaRenderer.js`, `src/audio.js`):**
  - Cứ `18–28s` (lượt đầu ở `6,5s`), Ông già Noel cưỡi xe trượt đỏ-vàng do **4 tuần lộc kéo (Rudolph mũi đỏ rực)** bay cao `84–90 m` rắc bụi sao vàng và thả `3–4` hộp quà buộc dù.
  - Quà đáp đất dựng **cột sáng vàng cao 16 m**, hấp thụ được ở mọi kích thước cầu (+`0,12` bán kính & hồi **`+35%` độ bền**), kèm **chuông xe trượt** & **chuông Noel**!
- **Gió ngẫu nhiên 360° & hoạt ảnh tuyết/gió kiểu *Ghost of Tsushima* (`src/sim/simulation.js`, `src/shaders/blizzardParticles.js`, `src/render/sceneManager.js`):**
  - Ngẫu nhiên trọn vòng `360°`, thời gian êm (`7,5–20s`), cảnh báo (`2,4–4,2s`), gió giật (`3,2–6,2s`), cường độ đỉnh (`0,48–1,0`).
  - Bông tuyết cuộn theo **xoáy nhiễu *turbulent eddies*** & kéo vệt xiên đúng vận tốc gió (`vStreakAngle`, `vStreakAmount`), kết hợp **dải lụa gió tuyết uốn cong mờ mềm** bay ngang phố (không còn viền nứt Voronoi).
- **Chú giải mini-map, Khám phá `X/8` & Rìa đảo vô tận (`index.html`, `src/styles.css`, `src/main.js`, `src/shaders/snowGround.js`, `src/shaders/postProcess.js`):**
  - Thêm bảng chú giải rõ ràng dưới mini-map (**`● Xe`**, **`● Đèn`**, **`★ Địa danh`**, **`✦ Quà Santa`**), bỏ nhấp nháy rối mắt ở xe thường (chỉ nháy cho xe hoảng loạn bỏ chạy & quà Santa + biểu tượng xe trượt).
  - Thêm bộ đếm **`Khám phá: X/8`**, toast tự mờ (`#discovery-toast`) khi gặp địa danh/Ông già Noel/nhặt quà, lời nhắn rìa đảo (`#edge-whisper`), mặt đất mờ dần vào khoảng không tuyết vô tận (`|x|>206, |z|>236`) và **gió bão đẩy ngược nhẹ vào trung tâm** (không vỡ cầu oan).
- **Lỗi đã bắt & sửa ngay trong v5:**
  - `@verifier` phát hiện `Object.assign(mesh, { position: ... })` trong `case 'gift'/'biggift'` của `worldRenderer.js` gây lỗi `TypeError` (thuộc tính `position` chỉ đọc trên Three.js r174); `@render-dev` đã sửa thành `.position.y = h * 0.5`.
- **Kiểm thử & Bot Playtest v5:**
  - `npm test` (`node --test tests/sim.test.mjs`): **26/26 đạt** trong **240,7 ms**.
  - `npm run build`: thành công (`index-f4AjQ9NT.js`).
  - `node tests/botBalance.mjs` (8 seed × 60s × 3 hồ sơ, `1.571 ms`):
    - `beginner`: sống sót **`100%`**, nhặt TB `12,6`, khám phá **`1,1/8`**, ĐK TB `3,22 m`, `peakSmall 0,339 → peakLarge 0,434`.
    - `average`: sống sót **`100%`**, nhặt TB `11,6`, khám phá **`1,3/8`**, ĐK TB `3,27 m`, `peakSmall 0,398 → peakLarge 0,457`.
    - `aggressive`: sống sót **`100%`**, nhặt TB `32,5`, khám phá **`1,8/8`**, ĐK TB **`7,56 m`**, `peakSmall 0,458 → peakLarge 0,569`.
  - Chrome headless (`127.0.0.1:5173`): `tests/runner.html` **26/26 đạt**, `index.html` **0 lỗi console/WebGL/GLSL**; đã xem ảnh chụp xác nhận phố Noel + vòng hoa cột đèn + chú giải mini-map (`nyc_v5_christmas_street.png`), cột sáng vàng quà Santa + xe trượt trên cao (`nyc_v5_santa_sleigh_gifts.png`, hồi độ bền `0,45 → 0,801`), rìa đảo vô tận (`edgeWarning: 0,645`, đẩy ngược mềm), và gió xoáy lụa cong *Ghost of Tsushima* + quà thả dù + bot bám trụ (`nyc_v5_swirling_wind_bot.png`).
- **Việc còn lại:**
  - Chưa commit/push. Draw calls hiện ở mức `497` ngay giữa cụm đồ Noel dày đặc (vẫn mượt; có thể gộp thêm nếu muốn ép xuống `< 350`). Có thể thêm `favicon.ico` để bỏ 404 nhỏ.

## 2026-12-24 — Tinh chỉnh v5.1: Khôi phục bão tuyết dày tự nhiên (bỏ dải trắng) & Đi quá đà ngược gió sẽ ngã
- **Bão tuyết dày tự nhiên hơn & bỏ hoàn toàn dải/đốm trắng (`src/shaders/blizzardParticles.js`, `src/render/sceneManager.js`):**
  - **Xóa hẳn** `_initWindStreaks` / `_updateWindStreaks` (`windStreaks` ribbon trắng uốn sóng).
  - Nâng `createBlizzardPoints(2200, 52)` lên **`5.200` bông tuyết (`boxSize = 40`)**, tăng cỡ hạt (`42 → 68`), độ rõ (`0,28 → 0,48`) và tầm nhìn giữa phố để tuyết rơi dày và ấm cúng dưới đèn vàng.
  - Thêm lớp hạt GPU **`createGroundDriftPoints(1800, 36)`** (1 draw call): bụi tuyết mịn bay sát mặt đường (`0,05–3,2 m`), gần như tàng hình lúc trời êm (`0,04`) và bùng lên tự nhiên khi cảnh báo (`warning`) / gió giật (`gust`).
  - Làm dày sương mù động theo gió (`stormFog = 0,0092 + windStr * 0,0045 + windWarn * 0,0012`) để không khí bão tuyết trầm sâu tự nhiên.
- **Tự do đi lại trên đỉnh bóng khi gió mạnh — lỡ tay quá sẽ ngã về phía ngược gió (`src/sim/config.js`, `src/sim/simulation.js`, `src/sim/botPlayer.js`):**
  - Thêm `windCounterWalkTarget = 1.48` và `windWalkAuthorityBoost = 1.45`: khi có gió, chuột có toàn quyền bước đi trên đỉnh cầu; nếu giữ ngược gió quá tay ("lỡ tay quá"), chuột sẽ bước vượt đỉnh và **rớt hẳn về phía ngược hướng gió (`bx < -1.0`)**.
  - Cập nhật `src/sim/botPlayer.js` đánh lái ngược gió **tỷ lệ** theo độ lệch thực tế (tránh đè mù quáng rơi ngược gió), vẫn giữ `brace === false` khi trời êm.
- **Kiểm thử & Bot Playtest v5.1:**
  - `npm test` (`node --test tests/sim.test.mjs`): **27/27 đạt** trong **310,5 ms** (gồm bài test mới xác nhận giữ ngược gió mạnh làm chuột rớt về phía ngược hướng gió).
  - `npm run build`: thành công trong **918 ms**.
  - `node tests/botBalance.mjs` (8 seed × 60s × 3 hồ sơ, `1.282 ms`):
    - `beginner`: sống sót **`62,5%`**, ngã `3`, nhặt TB `13,1`, khám phá `1,1/8`, ĐK TB `3,20 m`, `peakSmall 0,339 → peakLarge 0,915`.
    - `average`: sống sót **`87,5%`**, ngã `1`, nhặt TB `11,5`, khám phá `1,4/8`, ĐK TB `3,20 m`, `peakSmall 0,398 → peakLarge 0,884`.
    - `aggressive`: sống sót **`25%`**, ngã `6`, nhặt TB `24,4`, khám phá `1,5/8`, ĐK TB `5,33 m`, `peakSmall 0,458 → peakLarge 1,039`.
- **Việc còn lại:**
  - Chưa commit/push. Chơi thử trực tiếp màn bão tuyết mới & cảm giác đi lại/ngã ngược gió trên trình duyệt; có thể thêm `favicon.ico` để bỏ 404 nhỏ.

## 2026-12-24 — Nâng cấp v6: Kiểm định toàn diện bản đồ (`map-reviewer`), Ông già Noel đáp đất, Thể tích 3D, Camera pitch & Bão tuyết mượt
- **Bổ sung nhân viên mới `map-reviewer` (`gemini-helium-high`) kiểm toán toàn bộ bản đồ:**
  - **Vòng 1 (`#105`):** Phát hiện 7 nhóm lỗi cụ thể gồm: tuyến xe chạy ngược chiều/cắt qua `bld_columbus_monument` & `ramp_tkts` & `ave_park_median`, 8/14 cột đèn giao thông cắm vào lòng đường, 3 ki-ốt cứng Bryant Park lấn `ave_6` `3,0 m`, 52 prop rác & 27 prop / 10 cây / 2 đèn sau lưng spawn `(0,-214)`, 38 prop lấn lòng đường, chồng lấn `bld_nypl`/`park_bryant` + `prop_161`/cây thông Rockefeller + 2 hố hơi nước trên `ramp_tkts` + 2 prop trên `ramp_bryant_marble`, thiếu vạch qua đường 3 phía & thiếu đèn ở nút giao lớn.
  - **Sửa sạch toàn bộ & Vòng 2 (`#109`–`#111`):** Bắt thêm đúng 1 lỗi nhỏ 1 dòng trong `src/render/worldRenderer.js:1589` (quên xoay `_tmpQuat.setFromAxisAngle(_yAxis, w.yaw || 0)` cho vạch qua đường Đông/Tây); `@render-dev` đã sửa và `@map-reviewer` xác nhận lại bằng ảnh thực tế: **`0` lỗi chặn, `0` rác, `0` vật thể sau lưng spawn, `19/19` đèn giao thông nằm trên vỉa hè (`clear = 1,80 m`), `0` va chạm tuyến xe trong mô phỏng 60s cả 36 xe**.
- **9 cải tiến v6 từ playtest:**
  1. **Xe bỏ chạy sớm & lùi nhanh hơn (`src/sim/world.js`):** Phát hiện ở `64 + r*3,5` m (thoát `86 + r*3,5` m), chạy tiến **`1,85x`**, lùi nhanh **`-1,75x`**, gia tốc chuyển số `32,0`.
  2. **Hết khựng `Space` (`src/sim/config.js`, `src/sim/simulation.js`, `src/main.js`):** Giảm `braceBrakeDrag` `3,1 → 1,15`, chỉ phanh mạnh khi thả `WASD` (`1 - activeSteer * 0,88`), `braceRampRate = 6,8`, gọi `blur()` trên nút HUD khi bắt đầu/click/chạm canvas để `Space` không kích hoạt nhầm nút (`retainedRatio: 1,08`, `activeFocusTag: "BODY"`).
  3. **Chuyển đổi bão tuyết siêu mượt (`src/sim/simulation.js`, `src/shaders/blizzardParticles.js`, `src/shaders/postProcess.js`, `src/render/sceneManager.js`):** Sửa lỗi gốc `baseVel * uTime` bằng **tích phân cộng dồn `uSnowScroll` / `uDriftScroll`**, đường cong `smoothstep` C¹ (`gustRampIn = 2,0s`, `gustRampOut = 2,8s`), lọc mượt liên tục sương gió/fog; đảo gió 180° đột ngột chỉ lệch **`0,0003`** (0 tua ngược/giật tuyết, không vết nứt Voronoi).
  4. **Góc ngửa/cúi camera `camPitch` (`src/main.js`, `src/render/sceneManager.js`, `index.html`):** Kéo chuột dọc / con lăn trong khoảng **`[-0,20, +1,12] rad`** (double-click đặt lại `0,46`), nhìn được từ bầu trời & Ông già Noel tới góc cao thấy trọn vẹn **100% vòng tròn giữ thăng bằng của chuột**.
  5. **Ông già Noel đáp đất thả quà (`src/sim/simulation.js`, `src/render/santaRenderer.js`, `src/audio.js`, `src/main.js`):** Chu kỳ 3 pha `approach` (`22–28 m`) → `landed` (đáp xuống mặt đường/công viên cách người chơi `32–52 m`, dừng `3,8–4,5s`, tỷ lệ `1,02`, vòng hào quang vàng dưới gầm, tung `3–4` hộp quà parabol không dù kèm `santaLanding`/`santaGiftDrop` toast & tiếng chuông) → `takeoff` bay lên trời.
  6. **Tăng trưởng thể tích 3D thật (`src/sim/config.js`, `src/sim/simulation.js`):** Dùng `cbrt(r³ + bonus * max(0,28, absorbR)^2,15 * 3,8)` — ở `r = 2,0 m`, đồ nhỏ Bậc 1 tăng `< 0,0025 m` trong khi người tuyết/cây/đèn tăng **`+0,10–0,17 m`**, và Taxi ở `r = 3,2 m` tăng **`+0,26 m`**.
  7. **Xóa 100% rác & thêm đồ Noel mới (`src/sim/nycMap.js`, `src/render/worldRenderer.js`):** `trashPropsRemaining: 0` trên toàn bộ `390` prop; thêm `star_orn`, `nutcracker`, `present_stack`; làm đẹp quầy ca cao nóng Noel (`hotdogcart`), gian hàng bưu thiếp Noel (`newsstand`), cọc kẹo sọc đỏ-trắng (`bollard`), xe đỗ gắn nơ/cây thông mini (`parkedcar`).
  8. **Dọn sạch sau lưng điểm xuất phát (`src/sim/nycMap.js`):** `behindProps/Trees/Lamps/Patches/Vents = 0` ở `z < -215` và `z < -211 && |x| < 48`; mở dải đồ Noel dẫn lối thẳng hướng Nam (`+Z`) vào Midtown.
  9. **Kiểm định bản đồ & giao lộ (`src/sim/nycMap.js`, `src/render/worldRenderer.js`):** Tách làn tuyến xe (`headOnCount = 0`), mở rộng lên **`19` đèn giao thông 3D** nằm chuẩn trên vỉa hè, vẽ đủ **vạch qua đường 4 phía** song song sắc nét, xóa 3 ki-ốt đè `ave_6`.
- **Kiểm thử & Bot Playtest v6:**
  - `npm.cmd test` (`node --test tests/sim.test.mjs`): **29/29 đạt** trong **280,1 ms**.
  - `npm.cmd run build`: **dist/ sạch trong 963 ms** (`index-BmK4zdfB.js`, `index-CCjkN6jY.css`, `index.html`).
  - `node tests/botBalance.mjs` (8 seed × 60s × 3 hồ sơ, `1.618 ms`):
    - `beginner`: sống sót **`62,5%`**, nhặt TB `24,3`, khám phá `1,1/8`, ĐK TB `3,66 m`, `peakSmall 0,354 → peakLarge 0,985`.
    - `average`: sống sót **`100%`**, nhặt TB `23,9`, khám phá `1,0/8`, ĐK TB `3,95 m`, `peakSmall 0,419 → peakLarge 0,904`.
    - `aggressive`: sống sót **`50%`**, nhặt TB `19,0`, khám phá `1,3/8`, ĐK TB `3,07 m`, `peakSmall 0,493 → peakLarge 1,003`.
  - Chrome headless (`127.0.0.1:5173`): `tests/runner.html` **29/29 đạt**, `index.html` **0 lỗi/cảnh báo console, 0 lỗi WebGL/GLSL**; đã kiểm tra trực tiếp các ảnh `v6_start_clean.png`, `v6_high_pitch.png`, `v6_santa_landed.png`, `v6_smooth_storm.png`, `v6_flee_and_space.png` và `v6_audit_herald_cw_fixed.png`.
- **Việc còn lại / Ghi chú nhỏ không chặn:**
  - Chưa commit/push. Khi commit cần dùng `.\pylon.cmd` và kiểm tra `.\check.cmd`, `.\pylon.cmd session diff`, `git diff --cached --stat`.
  - `D:\Codex\AGENTS.md` vẫn trả về `Access is denied` trong sandbox.
  - Có thể thêm `favicon.ico` để bỏ 404 nhỏ; ghi chú nhẹ từ `map-reviewer`: `tree_cp_11/26` gần prop `1,26–1,30 m` và `route_east_loop` chạm nhẹ đầu mút visual `ave_park_median` ở `(139, 201)` (không va chạm).

## 2026-12-24 — Nâng cấp v7: *Tasty Planet* Cutoff, Midtown Sôi Động (680 prop), 5 Báu Vật, Dốc Trượt Tăng Tốc, Mini-map Kép & Đường Phố Sạch
- **Ông già Noel xuất hiện ít hơn (`src/sim/config.js`):** `initialTimer = 45,0s`, `minInterval = 75,0s`, `maxInterval = 115,0s`.
- **Luật tăng trưởng *Tasty Planet* (`src/sim/config.js`, `src/sim/simulation.js`, `src/render/worldRenderer.js`):**
  - Ngưỡng cứng **`tinyNoGrowthRatio = 2,5`**: ăn đồ nhỏ quá `2,5×` bán kính vẫn cuốn vào cầu vui mắt nhưng tăng đúng **`0`** (`drTiny: 0, outgrown: true, grew: false`), tắt hẳn vòng sáng ăn được dưới đồ quá nhỏ (`_updateEdibleRings`), và hiện toast gợi ý + âm gõ nhẹ khi ăn liên tiếp 3 món quá nhỏ.
  - Tuyết dưới chân giảm mượt về **`0`** khi `r >= 0,78 m` (`snowGrowthMaxRadius`, vẫn vá độ bền & làm khô).
  - Nâng `volumeGrowthScale = 5,6` kèm `smoothstep(2,5, 1,15, ratio)` để ăn đồ lớn đúng tầm tăng vọt đã tay.
- **Trung tâm Midtown sôi động (`src/sim/nycMap.js`):** Tăng từ `390 → 680` prop Noel (**`530`** nằm ngay ở khu trung tâm `z ∈ [-165, 220]`), tạo các bãi săn đồng cỡ tại Times Square, Rockefeller, Bryant Park, Herald Square, Empire State & Flatiron. Vẫn giữ **`0` rác, `0` lấn đường, `0` sau lưng spawn `(0,-214)`**.
- **5 Báu vật Cầu Tuyết Vàng (`src/sim/nycMap.js`, `src/sim/simulation.js`, `src/render/worldRenderer.js`, `src/main.js`, `src/audio.js`):** Đặt tại đỉnh bậc TKTS, bậc đá NYPL Bryant Park, bờ sân băng Rockefeller, Herald Square và mũi tàu Flatiron (`Báu vật: 0/5`). Chạm vào ở mọi kích thước hồi **`+45%` độ bền**, thưởng tăng cỡ bỏ qua cutoff, phát burst vàng & tiếng hộp nhạc Giáng sinh.
- **Dốc Trượt Tăng Tốc (`Sled Boost Ramps`, `src/sim/world.js`, `src/sim/simulation.js`, `src/render/worldRenderer.js`, `src/render/sceneManager.js`):** Gắn mũi tên chevron phát sáng chạy sóng + cọc kẹo sọc đỏ-trắng hai bên cho 4 dốc (`TKTS`, `NYPL`, `Rockefeller W/E`). Lăn qua kích hoạt **`rampBoostTimer = 2,6s`** (`+38%` tốc độ tối đa, lực đẩy dốc `+14 m/s²`, ổn định thăng bằng **`0,55×`**, tăng nhẹ FOV & tiếng vút trượt tuyết).
- **Mini-map kép siêu rõ (`index.html`, `src/styles.css`, `src/main.js`):** Nâng lên `216×216 px`, kèm tên khu hiện tại & nút/phím **`V`** đổi 2 chế độ:
  - **Toàn TP (`city`)**: hiện tên địa danh dễ đọc (`Central Park`, `Columbus`, `Times Sq`, `Rockefeller`, `Bryant Park`, `Herald Sq`, `Empire St`, `Flatiron`), `★` chưa khám phá / `✓` đã khám phá, đường dẫn hướng mờ, `◆` báu vật, `▲` dốc trượt, ẩn chấm đèn giao thông li ti.
  - **Zoom gần (`radar`, bán kính `95 m`)**: căn giữa theo bóng, hiện chấm xanh ngọc cho đồ lớn *còn tăng cỡ được*, tòa nhà, đèn giao thông 4 hướng và xe bỏ chạy.
- **Sửa triệt để đường phố (`src/sim/nycMap.js`, `src/render/worldRenderer.js`):**
  - Tách `ave_park_median` thành **5 đoạn phân cách gọn từng ô phố** (`[-172..-118]`, `[-92..-67]`, `[-43..-14]`, `[14..106]`, `[134..192]`): `medianCrossings = 0`, `medianRouteHits = 0`.
  - Nâng độ mịn lưới địa hình `32×34 → 48×52` (giữ 16 draw calls) cho mép đường/Broadway sắc nét hơn.
  - Dựng **đảo tròn bó vỉa bùng binh Columbus Circle** (`r = 7,5 m`) với 8 đèn viền ấm.
- **Bot khám phá sâu vào trung tâm Midtown (`src/sim/botPlayer.js`):** Né khối nhà OBB, lần theo trục đại lộ qua 8 địa danh, bỏ qua đồ đã quá nhỏ, ưu tiên Báu vật & Quà Santa.
- **Kiểm định `map-reviewer` & `verifier` v7:**
  - `map-reviewer` ký duyệt `#122`: **`0` lỗi chặn**, `680` prop (`0` rác / `0` lấn đường / `0` sau lưng spawn), `5` median sạch, `5` Báu vật đúng độ cao, `vehOverlaps60s = 0`.
  - `npm.cmd test`: **30/30 đạt** (`403,5 ms`) · `tests/runner.html`: **30/30 đạt**.
  - `node tests/botBalance.mjs` (8 seed × 60s × 3 hồ sơ): `beginner` `12,5%` (`1,9/8` địa danh), **`average` `87,5%` (`2,9/8` địa danh, `7/8` ván đạt `3/8`!)**, `aggressive` `37,5%` (`2,0/8` địa danh).
  - `npm.cmd run build`: **dist/ sạch trong `2,46 s`**.
  - Chrome headless: **0 lỗi console / WebGL / GLSL**, **`sceneCalls: 248`** (`121.634` tris) dù có 680 prop + lưới `48×52`; Bot Mode chụp thực tế đạt **`4/8` địa danh, `1/5` Báu vật** (`v7_bot_midtown.png`).
- **Việc còn lại / Ghi chú nhỏ:**
  - Chưa commit/push. `D:\Codex\AGENTS.md` vẫn trả về `Access is denied` trong sandbox.
  - Ghi chú nhẹ không chặn: `average` bot đạt `2,9/8` (sát mốc `3,0/8`); UV tường nêm Flatiron hơi lặp dọc nhẹ; `favicon.ico` 404.

## 2026-12-24 — Nâng cấp v8: *Tasty Planet* Tinh Gọn (360 prop đồng đều), Thể Tích Lập Phương, Cuốn Ông Già Noel, 6 Bức Tượng Khám Phá & Mini-map Tối Giản
- **Giảm mật độ & phân bố đồng đều (`src/sim/nycMap.js`):** Cắt từ `680 → 360` prop chọn lọc (`minGap = 2,16 m`), chia đều khắp 8 khu phố (`CPS: 52`, `Midtown: 187`, `Bryant: 38`, `Rockefeller: 24`, `Empire State: 16`, `Herald: 13`, `Times Sq: 11`, `Columbus: 11`, `Flatiron: 8`). Giữ `0` rác, `0` lấn đường, `0` sau lưng spawn `(0,-214)`, `0` đâm tán cây thông Rockefeller hay tượng.
- **Bảo toàn thể tích lập phương chuẩn *Tasty Planet* (`src/sim/config.js`, `src/sim/simulation.js`):**
  - `r_new = cbrt(r³ + max(0,28, absorbR)³ × 0,44 × bonusMult)` với ngưỡng cứng `tinyNoGrowthRatio = 3,0`.
  - Số đo thực tế: đồ Bậc 1 (`0,34 m`) ở `r = 0,42 m` tăng **`+0,027 m`**, ở `r = 0,90 m` chỉ tăng **`+0,0018 m`**, ở `r = 1,50 m` tăng **`0`**; trong khi người tuyết (`1,30 m`) ở `r = 1,50 m` tăng **`+0,1374 m`** và Taxi (`3,10 m`) ở `r = 3,20 m` tăng **`+0,4034 m`**.
- **Nâng cấp tạo hình & Hấp thụ Ông già Noel (`src/render/santaRenderer.js`, `src/sim/simulation.js`, `src/audio.js`):**
  - Gắn `PointLight(0xffd080, 1.9, 18)` ấm áp lên đèn lồng xe trượt (chỉ bật khi `santa.active`); xe đỏ tươi viền lông trắng, đèn chấm vàng, túi quà nhô 4 hộp màu; Ông già Noel mặt hồng hào, râu trắng xù & **vẫy tay chào** khi đáp đất; **4 tuần lộc nâu hạt dẻ sáng ấm + bụng kem + vòng cổ chuông vàng + gạc phân nhánh + Rudolph mũi đỏ phát sáng**. Bỏ cột vàng dày trên quà, thay bằng hạt lấp lánh mềm.
  - Khi đạt **`r >= 4,2 m` (`8,4 m` đường kính)** có thể **cuốn luôn cả Ông già Noel & xe trượt** (`santaAbsorbed: true`, `integrity = 1.0`, gắn mảnh `sleigh` vào cầu, bắn ra 2 hộp quà thưởng).
- **6 Bức Tượng Khám Phá đủ cỡ nhỏ → lớn (`src/sim/nycMap.js`, `src/sim/simulation.js`, `src/render/worldRenderer.js`, `src/sim/botPlayer.js`):**
  - Thay 5 quả cầu cột laser vàng bằng 6 bức tượng tạo hình riêng có bệ đá chạm khắc + quầng sáng chân tượng ấm dịu: **Chuột Đồng Nhỏ** (`1,9 m`), **Lính Chì Khổng Lồ** (`3,5 m`), **Thiên Thần Đêm Đông** (`4,6 m`), **Tuần Lộc Vàng** (`5,9 m`), **Nữ Thần Tự Do Mini** đuốc lửa vàng (`7,2 m`) và **Atlas Quả Cầu Tuyết** khung kinh vĩ tuyến (`8,2 m`).
  - Lại gần để mở khóa (`Tượng: X/6`, `statueDiscovered`), đủ to thì cuốn luôn tượng (`statueAbsorbed`, hồi `+0,45` độ bền).
- **Mini-map tối giản sạch mắt (`index.html`, `src/styles.css`, `src/main.js`):**
  - Thu gọn về **`184×184 px`**, bỏ chữ địa danh, đường dẫn hướng, dốc trượt, chấm đèn giao thông li ti và chấm prop; chỉ giữ nền đường dịu, **`▲ Bạn`**, **`◆ Khám phá`** (kích thước nhỏ/vừa/lớn khẽ khác nhau, mờ đi khi đã khám phá, ẩn khi đã cuốn) và **`● Xe`** / Santa. Chú giải 1 dòng: `▲ Bạn · ◆ Khám phá · ● Xe`.
- **Kiểm định `map-reviewer` & `verifier` v8:**
  - `map-reviewer` ký duyệt `#133`: **`0` lỗi chặn**, `360` prop (`minGap = 2,16 m`), `0` rác / `0` lấn đường / `0` sau lưng spawn, `5` median sạch, `vehOverlaps60s = 0`, 6 tượng đúng cao độ.
  - `npm.cmd test`: **30/30 đạt** (`290,8 ms`) · `tests/runner.html`: **30/30 đạt**.
  - `node tests/botBalance.mjs` (`1.156 ms`): `beginner` `25%` (`2,1/8` lm, `1,9` tượng), **`average` `100%` (`60,0s`, `2,5/8` lm, `2,0` tượng)**, `aggressive` `0%` (`7,5s` do `dodgeGain: 0.85` đâm `hotdogcart`).
  - `npm.cmd run build`: **dist/ sạch trong `977 ms`** (`index-BMSGaBih.js`, `index-DAC-UjO7.css`).
  - Chrome headless: **0 lỗi console / WebGL / GLSL**; xác nhận `gTinyAt150: 0`, `gSnowmanAt150: +0,1374 m`, `santaAbsorbed: true`, `bonusGifts: 2`, ảnh `v8_midtown_even.png`, `v8_santa_redesigned.png`, `v8_santa_verify.png`, `v8_statue_liberty.png`, `v8_statue_atlas.png`, `v8_statue_angel.png`, `v8_statue_nutcracker.png`.
- **Việc còn lại / Ghi chú nhỏ:**
  - Chưa commit/push. `D:\Codex\AGENTS.md` vẫn trả về `Access is denied` trong sandbox.
  - Có thể tăng nhẹ `dodgeGain` của hồ sơ `aggressive` trong `botPlayer.js` nếu muốn bot liều sống lâu hơn qua `hotdogcart`; thêm `favicon.ico` để bỏ 404 nhỏ.

## 2026-12-24 — Tinh chỉnh v8.1: Tăng tốc lớn lên đã tay hơn kiểu *Tasty Planet*
- **Điều chỉnh tham số (`src/sim/config.js`, `src/sim/simulation.js`):**
  - Nâng `volumeCubicScale` từ **`0,44 → 1,05`** (`~2,4×` nhanh hơn) và dời ngưỡng `smoothstep` trong `_applyPickupGrowth` từ `(3.0, 1.0)` → **`(3.0, 1.35)`** để vật đúng tầm hưởng trọn `100%` cú tăng thể tích, trong khi vật quá nhỏ (`ratio >= 3,0`) vẫn tăng **`0`**.
  - Nâng nhẹ hấp thụ tuyết đầu game (`growthPerMeter: 0,0068 → 0,011`, `snowGrowthMaxRadius: 0,78 → 0,95 m`, mờ dần từ `0,68 → 0,95 m`, vẫn ngừng hẳn khi cầu đã lớn).
- **Kiểm thử (`tests/sim.test.mjs`, `tests/botBalance.mjs`, `vite build`):**
  - `npm.cmd test`: **30/30 đạt** (`289,7 ms`).
  - `node tests/botBalance.mjs` (`1.289 ms`, 8 seed × 60s × 3 hồ sơ):
    - `average`: sống sót **`100%`** (`60s`, `0` ngã), nhặt TB `4,5 → 7,0`, **ĐK TB `1,61 m → 2,64 m`**, bắt đầu cuốn luôn cả tượng khám phá (`0,5`/ván).
    - `aggressive`: sống sót `0% → 37,5%` (`38,9s`), **ĐK TB `1,40 m → 2,22 m`**.
    - `beginner`: **ĐK TB `1,66 m → 2,01 m`** (`0%` sống sót, `8` ngã do lớn nhanh hơn & độ trơn cầu lớn tăng).
  - `npm.cmd run build`: **dist/ sạch trong `966 ms`** (`index-DSVZTyiH.js`).
- **Việc còn lại:** Chưa commit/push. Chơi thử để cảm nhận nhịp lớn lên mới; nếu muốn dễ giữ thăng bằng hơn khi cầu phình nhanh thì có thể nới nhẹ `sizeToppleScale` hoặc `volumeCubicScale` về `0,9`.

## 2026-12-24 — Nâng cấp v8.2: Quà Ông Già Noel Tăng Mạnh, 3 Tượng Khổng Lồ Rõ Cỡ Trên Mini-map & Dọn Ống Khói Giữa Đường
- **Quà Ông già Noel tăng kích thước rất nhiều (`src/sim/simulation.js`):** Thay `0.32 / giftBonus` cố định bằng `giftEffR = max(0.54, b.radius * 0.84)` kèm `bonus = 0.30` (`bypassCutoff: true`), giúp ăn quà Santa tăng mạnh ở mọi cỡ cầu (ở `r = 1,50 m` tăng **`>= +0,22 m`**, vẫn giữ hồi `+35%` độ bền).
- **Khám phá to đùng & hiển thị rõ độ to trên mini-map (`src/sim/nycMap.js`, `src/render/worldRenderer.js`, `src/main.js`, `index.html`):**
  - Phóng lớn **`statue_liberty`** (`h ~ 11,2 m`, `scale 1,85`, `colossal`) và **`statue_atlas`** (`h ~ 12,6 m`, `scale 1,88`, `colossal`).
  - Bổ sung tượng thứ 7 cực khổng lồ: **`statue_snowman_king`** (*Vua Người Tuyết Khổng Lồ*, `h ~ 14,5 m`, `absorbRadius = 5,0 m`, đặt tại bãi thoáng Central Park South `(-96, -202)` — `0` cây / `0` prop lấn gần), đội vương miện vàng, áo choàng đỏ, khăn vàng & quyền trượng ngôi sao phát sáng.
  - Mini-map tối giản phân tầng rõ rệt kích thước kim cương (`small: 2,4`, `medium: 3,9`, `large: 5,4`, `grand: 6,4`, **`colossal: 7,8`**), riêng **`colossal`** có **kim cương đôi + vòng hào quang vàng** để nhìn một phát biết ngay khám phá nhỏ vs to đùng. Đổi bộ đếm HUD thành **`Tượng: 0/7`**.
- **Dọn sạch ống khói giữa đường (`src/sim/nycMap.js`, `src/render/worldRenderer.js`):**
  - Xóa hết `30` hố khói rải giữa lòng đường/ngã tư; chỉ giữ **`8` vỉ thoát hơi chữ nhật sắt tối màu nằm gọn sát mép vỉa hè** (`badVents: 0`), hạ thấp & làm mờ nhẹ làn hơi (`scale 0.55, 0.42, 0.55`) để đường phố tự nhiên hẳn.
- **Kiểm thử v8.2 (`tests/sim.test.mjs`, `tests/botBalance.mjs`, `vite build`):**
  - `npm.cmd test`: **30/30 đạt** (bổ sung kiểm chứng quà Santa tăng mạnh ở `r = 1,50 m`, `7` tượng và **`0` vỉ hơi nằm trên lòng đường**).
  - `node tests/botBalance.mjs`: `average` sống sót **`100%`** (`60s`, `0` ngã), **ĐK TB nhảy lên `3,89 m`** (`2,64 → 3,89 m` nhờ quà Santa tăng mạnh!), `aggressive` `25%` (`2,66 m`), `beginner` `2,25 m`.
  - `npm.cmd run build`: **dist/ sạch**.
- **Việc còn lại:** Chơi thử trực tiếp để cảm nhận 3 tượng khổng lồ, vỉ hơi vỉa hè gọn mắt và tốc độ lớn lên khi nhặt quà Ông già Noel. *(Lưu ý commit/push: `pylon.exe` bị Windows Device Guard chặn thực thi; theo xác nhận của người dùng, đã commit và push trực tiếp bằng `git` lên `origin/main`.)*

## 2026-12-24 — Hoàn thiện bản phát hành (Release Polish) & đóng gói itch.io HTML5 `.zip`
- **Gỡ bỏ hoàn toàn tính năng dev/test khỏi giao diện chơi (`index.html`, `src/main.js`, `src/styles.css`, `README.md`):**
  - Xóa sạch chế độ Bot trên UI (`#bot-hud`, `#btn-bot-demo`, phím `B`, `botController`, các CSS `.bot-*` không dùng); giữ nguyên `src/sim/botPlayer.js` và `tests/botBalance.mjs` cho kiểm thử tự động offline.
  - Chỉ gắn `window.__GAME__` khi chạy `import.meta.env.DEV` (bundle phát hành sạch hoàn toàn debug handle).
  - Thêm biểu tượng SVG favicon nhúng sẵn (hết 404 `favicon.ico`).
  - Sửa chữ mặc định HUD cũ (`Rác phố → Quà & Đồ Noel nhỏ`, `Đồ phố nhỏ (1.12 m) → Đồ trang trí phố (1.04 m)`, `6 → 7 bức tượng biểu tượng`).
  - Bổ sung màn hình **Tạm dừng (`P` / `Esc`)** (`#pause-overlay`) và ô thống kê **`Khám phá` (`X/8 khu · Y/7 tượng`)** trên thẻ kết thúc lượt.
- **Đóng gói chuẩn itch.io HTML5 (`vite.config.js`, `builds/frostpaw-roll-itch.zip`):**
  - Cấu hình `base: './'` (đường dẫn tương đối) và plugin `stripImportmapOnBuild()` tự gỡ `<script type="importmap">` CDN khi build (chạy 100% offline).
  - `node --check src/main.js`: đạt.
  - `npm.cmd test`: **30/30 đạt** (`309,1 ms`).
  - `npm.cmd run build`: **dist/ sạch** (`981 ms`, 23 modules — đã tách `botPlayer.js` khỏi bundle production).
  - Đã tạo [frostpaw-roll-itch.zip](file:///d:/Codex/Projects/SnowballShowdown-Dev/builds/frostpaw-roll-itch.zip) (`~226 KB`, `index.html` ở thư mục gốc của file `.zip`, nằm trong `builds/` đã được `.gitignore`).
- **Xuất bản itch.io & kiểm tra Pylon (Winter GenJam 2026):**
  - Đã xuất bản công khai tại `https://dothanhhai1312-crypto.itch.io/frostpaw-roll` (`game id = 5734456`, commit nguồn `a8e4349`), gắn **Header Banner `960×240`**, bảng màu đêm đông (`#081122` / `#0f1d36` / `#eef4ff` / `#ffb347`), **Viewport `960×540`** (bật `Fullscreen button`), mô tả HTML sạch đẹp, `AI disclosure = Yes (Code)`, `Genre: Action`, 10 tags.
  - `@verifier` (`#137`) xác nhận `.git/pylon.json` cấu hình `{ "default_agent": "codex", "recording": { "enabled": true } }`; `private/bin/pylon-windows-amd64/pylon.exe` (`14.417.408 B`) có chữ ký số **`NotSigned`** nên bị Windows Device Guard chặn thực thi.
  - Thể lệ **Winter GenJam 2026** (hạn `24/12/2026 10:00 PM`, chủ đề `snowball`, giải `$250`): chỉ cần **Pylon** khi xét tiền thưởng (*"To win prize money you must make your commits with pylon"*); form nộp itch.io đã đạt đủ 2 điều kiện (`Free projects only`, `Files for Browser`).
- **Việc còn lại:** Người dùng hoàn tất xác minh người thật & bấm **`Submit`** tại `https://itch.io/jam/423026/add-game?selected_game_id=5734456` (và liên hệ Discord/gỡ chặn `pylon.exe` nếu muốn xét giải thưởng Pylon).

## 2026-12-24 — Chuyển toàn bộ giao diện & văn bản game sang Tiếng Anh cho Winter GenJam 2026
- Chuyển 100% văn bản hiển thị trong game sang tiếng Anh tự nhiên trên `index.html` (`lang="en"`), `src/main.js`, `src/sim/config.js` (`getPickupTier`), `src/sim/nycMap.js` (tên 7 bức tượng khám phá), `src/sim/simulation.js` (`Snow Ramp`), và cập nhật `tests/sim.test.mjs`.
- Đóng gói lại `builds/frostpaw-roll-itch.zip` (tiếng Anh, offline), cập nhật lên itch.io `https://dothanhhai1312-crypto.itch.io/frostpaw-roll` và đẩy commit + phiên qua `.\pylon.cmd`.


## 2026-12-24 — Kiểm tra Pylon cho Frostpaw Roll từ Antigravity

- Đã xác minh trang Winter GenJam trên Hypolayer có Frostpaw Roll của balbliblu với đúng liên kết Play, Code và Sessions. GitHub main là a8e4349. Mirror còn ở 2c71c9c khi kiểm tra. Trang Sessions chỉ có hai phiên Codex cũ.
- Tìm thấy đúng workspace trong Antigravity với 1 phiên chính, 11 phiên con. Transcript chính có nhắc c3a1742 và a8e4349. Chỉ mục cục bộ và thư nháp hỗ trợ đã lưu ngoài kho, chưa gửi.
- check.cmd và pylon.cmd session diff bị Windows chặn (Code Integrity 3077). SHA-256 của tệp thực thi trùng bản Windows amd64 trong ZIP v0.4.9 chính thức đã đối chiếu checksum. Không đổi chính sách Windows hay sửa lịch sử Git/phiên. Chưa đồng bộ phiên Antigravity hoặc xác nhận điều kiện giải.
- Cần Hypolayer hướng dẫn cách xét hai commit đã dùng Git, cung cấp bản Windows được tin cậy và kiểm tra trạng thái nộp riêng trên itch.io. Không tạo bài Hypolayer trùng.

## 2026-12-24 — Nâng cấp v9: 54 xe cộ NYC + 2 loại xe tải & Chuyển động bật nhảy / chạy nước rút (Kinetic Hamster-Wheel)
- **Mở rộng giao thông Midtown lên 54 xe không chồng lấn (`src/sim/config.js`, `src/sim/nycMap.js`, `src/sim/world.js`, `src/render/worldRenderer.js`):**
  - Thêm 2 lớp xe tải biểu tượng NYC: **`truck`** (Xe tải giao hàng lễ hội, Bậc 4, `absorbRadius: 3.65m`, thùng hộp + sọc lễ hội + đèn nóc cam + cửa cuốn sau) và **`holiday_truck`** (Xe đầu kéo Giáng sinh đèn LED khổng lồ, Bậc 5, `absorbRadius: 4.45m`, đầu kéo đỏ rực có vòng nguyệt quế/ống xả mạ crom + thùng dài viền đèn LED vàng/đỏ/xanh lấp lánh).
  - Rải đều **54 xe** trên 7 vòng đường không giao cắt (`22 taxi`, `10 sedan`, `6 plow`, `11 truck`, `5 holiday_truck`). Xác minh **0 va chạm chồng lấn cùng tuyến trong 60 giây mô phỏng (3.600 tick)**.
  - Cập nhật `buildPropMesh` để xe tải khi bị cuốn dính hiện thu nhỏ đẹp trên cầu tuyết, và cập nhật khoảng cách phanh an toàn + dấu vuông rõ nét cho xe tải trên mini-map (`#f8fafc/#dc2626` và `#ef4444/#fde047`).
- **Chuyển động thú vị kiểu chuột chạy trên bánh xe (`src/sim/simulation.js`, `src/render/mouseRig.js`, `src/render/sceneManager.js`, `src/audio.js`, `src/main.js`, `index.html`, `README.md`):**
  - **Scurry Sprint (`Shift`):** Chuột chồm người chạy gấp kiểu hamster trên bánh xe (`+32%` tốc độ, `+48%` gia tốc, `+18%` độ thử thách giữ thăng bằng, vệt tuyết tung mù phía sau, FOV mở rộng động + khăn quàng bay ngược). Tách biệt hoàn toàn khỏi **`Space` (Brace)**.
  - **Snowball Hop (`F` / Chuột phải):** Vật lý bật nhảy thẳng đứng thực thụ (`vy`, trọng lực `26 m/s²`, coyote time `0.10s`, input buffer `0.12s`), bật nhảy vượt vũng muối/ống hơi/gờ vỉa hè khi đang trên không, **phóng cao hơn `1.32×` khi nhảy trên dốc tuyết**, kèm squash-and-stretch đàn hồi khi bật/chạm đất.
  - **Carving Drift & Âm thanh:** Phun bụi tuyết ngang khi cua gắt ở tốc độ cao, thêm hiệu ứng Web Audio `_playHop`, `_playLand`, `_playDrift` và còi hơi kép trầm (`164–233 Hz`) riêng cho xe tải / đầu kéo Giáng sinh.
  - Sửa nốt chuỗi tiếng Việt cuối cùng còn sót trong bundle JS (`'Dốc tuyết' → 'Snow Ramp'` ở `src/sim/world.js`) → **0 ký tự tiếng Việt trong `dist/assets/*.js`**.
- **Kiểm thử & Đóng gói v9:**
  - `node --check` toàn bộ tệp JS chỉnh sửa: đạt.
  - `npm.cmd test`: **32/32 đạt** (thêm test 54 xe 0 overlap 60s + hấp thụ `truck`/`holiday_truck`, test `hop` né muối & ramp boost, test `sprint` tách biệt `brace`).
  - `node tests/botBalance.mjs`: chạy sạch (bot vẫn tuân thủ đầu vào hợp pháp).
  - `npm.cmd run build` & đóng gói lại `builds/frostpaw-roll-itch.zip` (100% tiếng Anh, offline, chuẩn POSIX `/`).
- **Việc còn lại:** Tải `builds/frostpaw-roll-itch.zip` mới nhất lên `https://itch.io/game/edit/5734456` để thay bản `.zip` cũ trước hạn chót **22:00**!

## 2026-12-24 — Nâng cấp v10: Ultra Shader Showcase (Swarm Gemini Helium High)
- Phối hợp song song `@shader-dev`, `@render-dev`, `@verifier` bổ sung **5 custom GLSL shader mới** và nâng cấp **4 shader hiện có** (+ vòng thăng bằng GLSL trên `mouseRig.js`):
  - **Mới — [winterSky.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/shaders/winterSky.js):** Vòm trời đêm Manhattan có **Aurora Borealis** xanh ngọc/cyan/tím nhạt uốn lượn, sao lấp lánh 2 lớp, mây trôi ánh trăng và mặt trăng mùa đông có quầng băng đa vòng.
  - **Mới — [edibleRing.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/shaders/edibleRing.js):** Vòng tinh thể xoay đứt nét tương thích `InstancedMesh` (`#ifdef USE_INSTANCING`) chuyển sắc bạc hà ↔ vàng kim quanh đồ hấp thụ được.
  - **Mới — [festiveGlow.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/shaders/festiveGlow.js):** Hào quang **6 tia anamorphic starburst** hướng camera cho đèn phố pooled & vòng gợn ánh sáng cực quang dưới chân 7 bức tượng khám phá.
  - **Mới — [buildingGlass.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/shaders/buildingGlass.js):** Shader mặt tiền tòa nhà `glass` & `artdeco` theo tọa độ thế giới (`vWorldPos`) — ô cửa sổ sắc nét bất kể chiều cao, lấp lánh ánh vàng/màn hình xanh, phản xạ Fresnel cực quang & viền tuyết phủ.
  - **Mới — [santaMagic.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/shaders/santaMagic.js):** Hào quang bụi sao 4/8 tia xoay ngược cho đỉnh sao cây thông Rockefeller, xe trượt Ông già Noel & quà đã đáp đất.
  - **Nâng cấp — [snowball.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/shaders/snowball.js), [snowGround.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/shaders/snowGround.js), [volumetricLight.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/shaders/volumetricLight.js), [postProcess.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/shaders/postProcess.js) & [mouseRig.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/render/mouseRig.js):**
    - Tán sắc băng ánh ngọc Fresnel, viền năng lượng khi `Shift` Scurry Sprint & sóng băng lan lên cầu tuyết khi tiếp đất.
    - Bóng đổ mềm tiếp xúc/bay trên không ngay dưới cầu tuyết, phản xạ đèn đường kéo dài trên mặt nhựa ướt, vân băng xanh dưới sân trượt & sóng ánh sáng trên dốc tuyết tăng tốc.
    - Bokeh hạt tuyết vàng lấp lánh trong nón đèn thể tích & đèn pha xe; dual-stride Gaussian bloom (`1.25 / 2.85`) + quang sai màu nhẹ chỉ khi chạy nước rút/boost dốc (**0** đường nứt Voronoi).
    - Vòng thăng bằng dưới chân chuột nâng cấp sang GLSL tùy biến (xung frost xoay, chuyển sắc cyan → amber → red).
- **Kiểm thử & Đóng gói v10 (`@verifier`):**
  - `node --check`: **16/16 đạt** toàn bộ `src/shaders/*.js` và `src/render/*.js`.
  - `npm.cmd test`: **32/32 đạt** (`507 ms`).
  - `npm.cmd run build`: **dist/ sạch** (`2.22 s`, **`0` ký tự tiếng Việt** trong `dist/assets/*.js`).
  - Headless Chrome trên `dist/` (`1280×720`): **0 console error/warning, 0 page error, 0 lỗi WebGL/GLSL**; đã xác nhận ảnh thực tế `v10_nyc_aurora_vista.png` & `v10_gameplay_action.png`.
  - Đóng gói lại [frostpaw-roll-itch.zip](file:///d:/Codex/Projects/SnowballShowdown-Dev/builds/frostpaw-roll-itch.zip) (`237,561` bytes, chuẩn POSIX `/`).
- **Việc còn lại:** Tải `builds/frostpaw-roll-itch.zip` mới nhất lên `https://itch.io/game/edit/5734456` trước hạn chót **22:00**!

## 2026-12-24 — Nâng cấp v11: Gỡ bỏ Nhảy & Space Brace, xe NYC chạy nhanh hơn + 3 shader GLSL mới
- **Tối giản điều khiển (`src/main.js`, `src/sim/simulation.js`, `index.html`, `README.md`):**
  - Gỡ bỏ hoàn toàn nút **Nhảy (`F` / Chuột phải)** và vô hiệu hóa cơ chế nhảy trong `sim.step` (cầu tuyết luôn lăn mượt bám tuyết & dốc).
  - Gỡ bỏ nút **`Space` (Brace)** khỏi điều khiển người chơi (chỉ giữ `Space` để bắt đầu ở màn hình Title/Game Over); giữ **`Shift` (Scurry Sprint)** để bứt tốc kiểu chuột chạy bánh xe.
  - Tinh chỉnh `windPushBase: 9.6 / PerRadius: 2.1 / Max: 16.5` để người chơi hoàn toàn tự giữ thăng bằng bằng `WASD` trong bão tuyết.
- **Xe cộ Midtown chạy nhanh & đáng gờm khi qua đường (`src/sim/config.js`, `src/sim/world.js`, `src/audio.js`, `src/render/sceneManager.js`, `src/shaders/postProcess.js`):**
  - Tăng tốc độ toàn bộ 5 loại xe (~+42%): `taxi` `9.2–13.4 m/s`, `sedan` `9.8–14.2 m/s`, `plow` `6.4–9.2 m/s`, `truck` `7.5–10.6 m/s`, `holiday_truck` `6.5–9.0 m/s`; tăng `maxYawRate: 3.1`, phanh sớm hơn (`7.2m` gap) → **0 va chạm cùng tuyến trong 60 giây**.
  - Thêm sự kiện **`nearMiss` (`Close call!!`)** khi xe chạy nhanh (`≥ 7.5 m/s`) sượt sát cầu tuyết nhỏ: rung camera nhẹ, phun xoáy tuyết, âm gió Doppler + còi xe giật mình và **viền cam-đỏ adrenaline** (`uNearMissPulse`) trong `postProcess.js`.
  - Kéo dài & tăng sáng nón đèn pha xe (`15.5m`, opacity `0.34`) để luồng xe lao tới tạo cảm giác hồi hộp khi qua đường.
- **Thêm 3 Custom GLSL Shader mới (tổng cộng 11 shader file!):**
  - **[pineSnow.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/shaders/pineSnow.js):** Cây thông instanced đung đưa theo gió, phủ tuyết dày mặt trên, viền cực quang & **đèn nháy Giáng sinh nhiều màu** gắn trực tiếp trên tán cây.
  - **[neonSign.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/shaders/neonSign.js):** Biển neon ống thủy tinh sáng lõi trắng plasma, rung/nhấp nháy điện nhẹ & vệt sáng quét qua bề mặt.
  - **[roadMarking.js](file:///d:/Codex/Projects/SnowballShowdown-Dev/src/shaders/roadMarking.js):** Vạch kẻ đường & vạch qua đường 4 hướng phủ bụi tuyết, lấp lánh sương giá và **nhịp sáng cảnh báo dịu** trên crosswalk.
- **Kiểm thử & Đóng gói v11:**
  - `node --check` 12 tệp chỉnh sửa/tạo mới: **đạt**.
  - `npm.cmd test`: **32/32 đạt** (`436 ms`, thêm test `v11` kiểm tra tốc độ xe nhanh, tắt `hop`, và phát `nearMiss`).
  - `npm.cmd run build`: sạch (`1.94 s`, `31 modules`, **`0` ký tự tiếng Việt** sót).
  - Đóng gói lại [frostpaw-roll-itch.zip](file:///d:/Codex/Projects/SnowballShowdown-Dev/builds/frostpaw-roll-itch.zip) (`239,849` bytes, chuẩn POSIX `/`).

## 2026-12-24 — Nâng cấp v11.1: Tăng gấp đôi mật độ giao thông Midtown (54 → 114 xe nhanh)
- Mở rộng 7 tuyến đường không chồng lấn từ `54` → **`114` xe** (`49 taxi`, `25 sedan`, `10 plow`, `21 truck`, `9 holiday_truck`), riêng tuyến `route_upper_midtown` trước Central Park South tăng lên `19` xe.
- Bổ sung phanh khẩn cấp (`stopForCar === 2`, rate `85.0`) và nâng tầm nhìn xe (`175 m` trên 3D, `200 m` trên mini-map) để **0 va chạm chồng lấn cùng tuyến trong 60 giây** ở tốc độ cao.
