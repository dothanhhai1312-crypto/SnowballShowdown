# GAME DESIGN DOCUMENT — Frostpaw Roll v5 (Magical Christmas Eve Midtown NYC)

## 1. Tầm nhìn & Bản sắc cốt lõi
- **Ý tưởng một câu:** Chú chuột nhỏ giữ thăng bằng trên đỉnh quả cầu tuyết xuyên qua **Midtown Manhattan (New York City)** lung linh đêm Giáng sinh — giữa những vòng hoa đèn phố, đồ trang trí Noel rực rỡ, **Ông già Noel cưỡi tuần lộc bay qua nóc nhà thả quà dù vàng**, gió bão ngẫu nhiên 360° điện ảnh và rìa đảo mờ ảo khoảng không tuyết vô tận!
- **6 trụ cột v5:**
  1. **Độ khó khám phá vừa phải — vẫn giữ chất trơn khi cầu lớn:** Nới nhẹ thông số thăng bằng (`gravityTopple = 4.1`, `dampingBase = 9.2`, `inertialKick = 0.105`, `rimMinControl = 0.54`, `windPushBase = 11.2`, `fallGraceTime = 0.12s`) để cả người chơi lẫn bot có thể thong thả khám phá sâu vào trung tâm Midtown mà vẫn giữ độ trơn tăng dần và yêu cầu lắc `WASD` khi bám trụ.
  2. **Trang trí Noel lung linh & phố xá thoáng đãng:** Giảm mật độ rác và cây chắn lối (`~390` vật thể chọn lọc, `~36` cây thông Central Park). Thay phần lớn rác tối màu bằng đồ trang trí Giáng sinh bắt mắt: **hộp quà nhỏ/lớn, kẹo gậy, quả châu, chuông vàng, bánh gừng, vòng hoa Noel, đèn lồng ấm, người tuyết nhỏ, cây thông mini có đèn nhấp nháy**, cùng **vòng hoa Noel gắn trên cột đèn phố**!
  3. **Ông già Noel bay qua nóc nhà thả quà dù (`santa` & `santaGifts`):** Cứ mỗi `18–28s` (lượt đầu ở `6,5s`), ông già Noel cưỡi xe trượt đỏ-vàng do 4 chú tuần lộc (Rudolph mũi đỏ rực) kéo bay cao `84–90 m` phía trên nóc nhà, rắc bụi sao vàng và thả `3–4` hộp quà buộc dù đáp xuống đường/công viên/quảng trường kèm **cột sáng vàng thẳng đứng**. Cuốn quà Noel tăng mạnh kích thước và hồi **`+35%` độ bền cầu**!
  4. **Chu kỳ gió ngẫu nhiên 360° & hoạt ảnh tuyết/gió kiểu *Ghost of Tsushima*:** Hướng gió chọn ngẫu nhiên trọn vòng `360°`, thời gian êm (`7,5–20s`), cảnh báo (`2,4–4,2s`), gió giật (`3,2–6,2s`) và cường độ đỉnh (`0,48–1,0`) đều biến thiên. Bông tuyết xoáy theo luồng xoáy *turbulent eddies*, kéo vệt xiên theo đúng vận tốc gió, kết hợp dải **lụa gió tuyết uốn cong mờ mềm** bay ngang phố và sương ống kính mềm bất đối xứng (không còn viền nứt Voronoi!).
  5. **Mini-map rõ nghĩa & Hành trình khám phá `X/8`:** Bổ sung **bảng chú giải gọn** ngay dưới mini-map (`● Xe`, `● Đèn`, `★ Địa danh`, `✦ Quà Santa`), bỏ hiệu ứng nhấp nháy rối mắt ở xi-nhan mini-map, chỉ nháy rõ khi có **xe hoảng loạn bỏ chạy** hoặc **quà Ông già Noel**, kèm bộ đếm **`Khám phá: X/8`** và thông báo chúc mừng khi đặt chân đến từng danh lam NYC!
  6. **Rìa bản đồ khoảng không tuyết vô tận:** Bên ngoài phạm vi đảo Manhattan (`|x| > 204`, `z ∉ [-234, 234]`) hoàn toàn trống trải — không có nhà, cây hay đèn — địa hình mờ dần vào biển sương mù bão tuyết vô tận kèm **luồng gió bão đẩy ngược nhẹ vào trong** (không gây vỡ cầu/ngã oan) và lời nhắn nhẹ *Bão tuyết dày đặc ngoài rìa đảo — hãy quay vào trung tâm thành phố!*.

---

## 2. Điều khiển
- `WASD` / Phím mũi tên: Dồn trọng tâm & lăn theo góc camera 360°.
- `Space` / `Shift`: Hạ trọng tâm & bám trụ chủ động (bot chỉ dùng khi có gió giật).
- Kéo chuột / `Q-E`: Xoay camera 360° tự do.
- `B`: Bật/tắt **Chế độ Xem Bot tham quan Midtown**.
- `Tab` / `N`: Bật/tắt bản đồ nhỏ **Midtown NYC**.
- `R`: Chơi lại tức thì · `M`: Bật/tắt âm thanh.

---

## 3. Lộ trình hấp thụ 100% NYC 5 bậc (`0,84m → 12,0m`)
- **Bậc 1 — Quà & Đồ Noel nhỏ (`0,30–0,38m`):** `gift`, `candycane`, `bauble`, `bell`, `gingerbread` (+ vài món NYC quen thuộc: `coffee`, `pizzabox`, `can`).
- **Bậc 2 — Đồ trang trí phố (`0,52–1,10m`):** `biggift`, `wreath`, `lantern`, `cone`, `hydrant`, `mailbox`, `trashbin`.
- **Bậc 3 — Người tuyết, Cây & Đèn (`1,30–2,55m`):** `snowman`, `xmas_tree`, `bench`, `hotdogcart`, `newsstand`, nhổ `tree` (`2,0m`), nhổ `lamp` (`2,35m`), nhổ `trafficlight` (`2,55m`).
- **Bậc 4 — Xe cộ NYC (`2,75–3,90m`):** `parkedcar` (`2,75m`), xe `taxi`/`sedan` đang chạy & hoảng loạn bỏ chạy (`3,1m`), xe ủi `plow` (`3,9m`).
- **Bậc 5 — Ki-ốt & Quảng trường (`4,30–4,60m`):** `kiosk`, `ornament`.
- **Quà thả dù của Ông già Noel:** Hấp thụ được ở **mọi kích thước cầu** (`+0,12` bán kính, hồi `+35%` độ bền)!

---

## 4. Cập nhật Frostpaw Roll v6 (9 cải tiến từ playtest thực tế)
1. **Xe bỏ chạy sớm & lùi nhanh hơn:** Phát hiện bóng đủ lớn ở `64 + ball.radius * 3.5` m (thoát ở `86 + r*3.5` m), phóng tiến **`1.85x`**, lùi nhanh **`-1.75x`**, chuyển số hoảng loạn `rate = 32.0`.
2. **Mượt hóa `Space` khi vừa đi vừa bám:** Giảm `braceBrakeDrag` từ `3.1` xuống `1.15`, chỉ phanh mạnh khi thả `WASD` (`1 - activeSteer * 0.88`), làm mượt `braceRampRate = 6.8`, đồng thời `blur()` mọi nút HUD để `Space` không bao giờ gây khựng input.
3. **Chuyển đổi bão tuyết êm ái (0% giật hạt tuyết):** `gustRampIn = 2.0s`, `gustRampOut = 2.8s` theo đường cong `smoothstep` liền mạch; shader tuyết/bụi mặt đất dùng tích phân cộng dồn `uSnowScroll` / `uDriftScroll` thay vì `vel * uTime`; lọc mượt sương gió/fog ở `sceneManager` và `postProcess`.
4. **Góc ngửa/cúi camera (`camPitch`):** Kéo chuột lên/xuống (`dy`) hoặc con lăn chuột để xoay `camPitch` từ `-0.20 rad` (ngửa nhìn trời & ông già Noel) tới `+1.12 rad` (nhìn từ trên xuống thấy trọn vòng tròn thăng bằng của chú chuột!).
5. **Ông già Noel đáp đất thả quà:** Chu kỳ 3 pha `approach` (`y = 22–28m`) → `landed` (đáp xuống mặt đường/công viên/quảng trường cách người chơi `32–52m` phía trước, dừng `~3.8–4.5s` tung `3–4` hộp quà parabol kèm đèn lồng vàng & vòng sáng tuyết) → `takeoff` bay vút lên trời.
6. **Tăng trưởng theo thể tích 3D thật:** Dùng công thức `r_new = cbrt(r³ + itemVolume)` để đồ nhỏ Bậc 1 chỉ tăng rõ lúc cầu nhỏ nhưng gần như không nhích khi cầu lớn, buộc người chơi săn đồ Bậc 2–5 & xe hơi.
7. **Loại bỏ 100% rác trên bản đồ:** Xóa sạch `can`, `coffee`, `newspaper`, `pizzabox`, `trashbag`, `brick`, `cardboard`, `bottle`, `plasticbottle`, `trashbin` khỏi bản đồ; thay hoàn toàn bằng đồ trang trí Giáng sinh (`star_orn`, `nutcracker`, `present_stack`, quầy ca cao nóng Noel, gian hàng bưu thiếp Noel, cọc kẹo sọc đỏ-trắng, xe đỗ gắn nơ/cây thông mini...).
8. **Dọn sạch phía sau lưng điểm xuất phát:** Toàn bộ `z < -215` (và `z < -211 && |x| < 48`) không còn đồ trang trí; mở dải quà/kẹo gậy dẫn lối hướng Nam (`+Z`) vào thẳng trung tâm Midtown.
9. **Kiểm định toàn bộ bản đồ (`map-reviewer`):** Bổ sung nhân viên chuyên review tọa độ tòa nhà/vạch đường/tuyến xe/props/8 landmark và xác nhận bằng headless Chrome trước khi nghiệm thu.

---

## 5. Cập nhật Frostpaw Roll v7 (Tasty Planet Progression, Midtown Sôi Động & Mini-map Rõ Nghĩa)
1. **Ông già Noel xuất hiện hiếm hơn:** `initialTimer = 45.0s`, `minInterval = 75.0s`, `maxInterval = 115.0s` để mỗi lần ghé thăm là một bất ngờ đáng giá.
2. **Luật *Tasty Planet* — ăn đồ nhỏ không còn tăng cỡ:** Ngưỡng cứng `tinyNoGrowthRatio = 2.5` (tuyết dưới chân cũng giảm dần về `0` khi `r >= 0.78 m`). Đồ nhỏ hơn quá `2,5×` bán kính vẫn cuốn vào cầu vui mắt nhưng tăng đúng **`0`**, tắt vòng sáng ăn được (`_updateEdibleRings`), và gợi ý săn đồ lớn hơn; ăn đồ lớn đúng tầm nhận cú nhảy thể tích 3D rõ rệt (`volumeGrowthScale` tăng mạnh).
3. **Trung tâm Midtown sôi động (~680 đồ Noel):** Tập trung các bãi săn đồng cỡ (*feeding clusters*) dày đặc ở Times Square, Rockefeller Promenade, Bryant Park Winter Village, Herald Square, Empire State & Flatiron (`0` rác, `0` lấn đường, `0` sau lưng spawn).
4. **5 Báu vật Cầu Tuyết Vàng (`snowGlobes`):** Đặt tại đỉnh bậc TKTS, đỉnh bậc đá cẩm thạch NYPL Bryant Park, bờ sân băng Rockefeller, Herald Square và Flatiron Plaza (`Báu vật: X/5`). Chạm vào hồi `+45%` độ bền và thưởng tăng cỡ bỏ qua giới hạn.
5. **Dốc Trượt Tăng Tốc (`Sled Boost Ramps`):** 4 con dốc biểu tượng (`TKTS`, `NYPL`, `Rockefeller W/E`) gắn mũi tên chevron phát sáng & cọc kẹo sọc hai bên. Lăn qua kích hoạt `rampBoostTimer = 2.6s` (**+38% tốc độ tối đa**, lực đẩy dốc `+14 m/s²`, ổn định thăng bằng `0.55×`).
6. **Bot khám phá sâu vào trung tâm Midtown:** Né khối nhà OBB, lần theo trục đại lộ qua lần lượt 8 địa danh, bỏ qua đồ đã quá nhỏ, săn đồ lớn/Báu vật/Quà Santa (`average` đạt `>= 3/8` địa danh trong 60s).
7. **Mini-map kép siêu rõ (`216×216 px`, phím `V` đổi chế độ):** **Toàn TP** (tên địa danh rõ ràng, `★` chưa khám phá / `✓` đã khám phá, đường dẫn hướng, `◆` báu vật, `▲` dốc trượt) và **Zoom gần (`95 m`)** (chấm xanh ngọc cho đồ lớn *còn tăng cỡ được*, đèn giao thông, xe bỏ chạy).
8. **Đường phố hoàn chỉnh hơn:** Tách `ave_park_median` thành 5 đoạn gọn từng ô phố không đâm xuyên ngã tư; nâng độ mịn địa hình `48×52`; dựng đảo tròn bó vỉa bùng binh Columbus Circle.

---

## 6. Cập nhật Frostpaw Roll v8 (*Tasty Planet* Cân Bằng, Hấp Thụ Ông Già Noel, 6 Bức Tượng Khám Phá & Mini-map Tối Giản)
1. **Giảm mật độ & phân bố đồng đều (`~360` prop chọn lọc):** Cắt từ `680 → ~360` vật thể thoáng mắt (`minGap >= 2.0m`), chia đều trên khắp 8 khu phố với nhịp Bậc 1→5 hài hòa (`0` rác, `0` lấn đường, `0` sau lưng điểm spawn).
2. **Bảo toàn thể tích lập phương chuẩn (*Tasty Planet*):** `r_new = cbrt(r³ + k · absorbR³)` với ngưỡng cứng `tinyNoGrowthRatio = 3.0`: ăn đồ nhỏ khi còn nhỏ tăng rất nhanh, nhưng khi cầu lớn lên thì cùng món nhỏ đó hầu như không tăng nữa (`< 0.003m` ở `r=1.5m`, bằng `0` ở `r >= 3.0 × absorbR`), buộc người chơi săn vật lớn hơn!
3. **Nâng cấp tạo hình & Hấp thụ Ông già Noel (`absorbRadius = 4.2m / 8.4m`):** Gắn đèn lồng `PointLight` ấm lên xe trượt, xe đỏ tươi viền lông trắng, Ông già Noel vẫy tay, **4 chú tuần lộc nâu hạt dẻ sáng ấm + vòng cổ chuông vàng + Rudolph mũi đỏ rực**; bỏ cột sáng dày cứng trên quà. Khi đạt đường kính `8,4 m`, có thể **cuốn luôn cả Ông già Noel & xe trượt**!
4. **6 Bức Tượng Khám Phá đủ cỡ nhỏ → lớn (`statues`, thay 5 Snow Globes):** Tượng Chuột Đồng Nhỏ (`1.9m`), Lính Chì Khổng Lồ (`3.5m`), Thiên Thần Đêm Đông (`4.6m`), Tuần Lộc Vàng (`5.9m`), Nữ Thần Tự Do Mini đuốc sáng (`7.2m`), và Atlas Quả Cầu Tuyết (`8.2m`). Không dùng cột tia laser vàng dày; lại gần để khám phá (`Tượng: X/6`), đủ to thì cuốn luôn tượng!
5. **Mini-map tối giản sạch mắt (`184×184 px`):** Bỏ chữ địa danh rối mắt, đường nét đứt, chấm đèn li ti, dốc trượt và chấm prop; chỉ giữ **nền đường phố dịu, mũi tên người chơi, chấm tượng khám phá (`◆` nhỏ/vừa/lớn mờ đi sau khi khám phá) và xe cộ/Santa**. Chú giải 1 dòng: `▲ Bạn · ◆ Khám phá · ● Xe`.
