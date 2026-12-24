# Frostpaw Roll — Midtown NYC Đêm Giáng Sinh

Game 3D sinh tồn thế giới mở trên bản đồ **Midtown Manhattan (New York City)** (`480m × 520m`): chú chuột nhỏ giữ thăng bằng vật lý con lắc ngược trên đỉnh quả cầu tuyết giữa đêm Giáng sinh thoáng đẹp — **tăng trưởng theo thể tích lập phương chuẩn (*Tasty Planet*)**, khám phá & cuốn trọn **7 bức tượng biểu tượng đủ cỡ**, đón và hốt luôn cả **xe trượt Ông già Noel & 4 tuần lộc** khi đủ lớn!

## Điểm nổi bật
- **Tăng trưởng thể tích lập phương chuẩn (`r³`):** Lúc nhỏ ăn đồ Bậc 1 tăng nhanh; khi lớn (`ratio >= 3.0`), đồ quá nhỏ không còn tăng cỡ — buộc bạn săn đồ đúng tầm, người tuyết, cây thông, cột đèn, Taxi vàng và tượng lớn!
- **360 đồ Noel phân bố đồng đều thoáng mắt** khắp 8 khu phố Midtown + dải phân cách Park Ave gọn gàng + đảo tròn Columbus Circle + 8 vỉ thoát hơi vỉa hè tinh tế.
- **7 Bức Tượng Khám Phá đủ cỡ (`Tượng: X/7`):** Chuột Đồng Nhỏ, Lính Chì Khổng Lồ, Thiên Thần Đêm Đông, Tuần Lộc Vàng, **Nữ Thần Tự Do Khổng Lồ** (`11,2 m`), **Atlas Quả Cầu Tuyết Khổng Lồ** (`12,6 m`), và **Vua Người Tuyết Khổng Lồ** (`14,5 m`).
- **Ông già Noel & 4 tuần lộc tỏa sáng ấm áp:** Có đèn lồng chiếu sáng, vẫy tay chào khi đáp đất, quà tăng mạnh kích thước & hồi độ bền, và **hấp thụ được luôn xe trượt Santa ở đường kính `≥ 8,4 m`**!
- **Mini-map tối giản sạch mắt (`184×184 px`):** Chỉ hiển thị đường phố, `▲ Bạn`, `◆ Khám phá` (phân tầng rõ độ to cho 3 tượng khổng lồ), và `● Xe` (nhấn `V` chuyển Toàn TP / Zoom gần, `Tab` ẩn-hiện).

## Điều khiển
- **WASD / Phím mũi tên:** Dồn trọng tâm & lăn theo góc camera 360°
- **Shift:** Chạy nước rút kiểu chuột trên bánh xe (*Scurry Sprint*, +32% tốc độ, nghiêng người đầy kịch tính)
- **F / Chuột phải:** Bật nhảy quả cầu tuyết (*Snowball Hop* — né vũng muối, bật gờ vỉa hè & phóng cao từ dốc tuyết!)
- **Space:** Hạ trọng tâm & bám trụ chủ động (*Brace*)
- **Kéo chuột / Q - E:** Xoay camera 360° tự do
- **Kéo chuột lên-xuống / Con lăn chuột:** Ngửa / cúi góc nhìn camera *(nhấp đúp đặt lại)*
- **V:** Chuyển chế độ Mini-map (**Toàn TP** / **Zoom gần**)
- **Tab / N:** Ẩn / hiện Mini-map · **P / Esc:** Tạm dừng · **R:** Chơi lại ngay · **M:** Bật / tắt âm thanh

## Phương tiện Midtown (54 xe chạy không chồng lấn)
- Taxi vàng, Sedan đen, Xe ủi tuyết DSNY
- **Xe tải giao hàng lễ hội (`truck`)** & **Xe đầu kéo Giáng sinh đèn LED khổng lồ (`holiday_truck`)** — có thể cuốn trọn khi cầu tuyết đủ lớn!

## Cách chạy & Đóng gói itch.io
```powershell
# Chạy phát triển & kiểm thử
npm.cmd install
npm.cmd run dev
npm.cmd test
node tests/botBalance.mjs

# Build HTML5 offline (tự động gỡ CDN importmap, dùng đường dẫn tương đối './')
npm.cmd run build
# Nén nội dung trong dist/ (index.html nằm ở thư mục gốc của file .zip) để tải lên itch.io
```
Trình duyệt kiểm thử mô phỏng: `http://127.0.0.1:5173/tests/runner.html`.
