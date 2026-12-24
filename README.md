# Frostpaw Roll v8 — Midtown NYC Đêm Giáng Sinh

Game 3D sinh tồn thế giới mở trên bản đồ **Midtown Manhattan (New York City)** (`480m × 520m`): chú chuột nhỏ giữ thăng bằng vật lý con lắc ngược trên đỉnh quả cầu tuyết giữa đêm Giáng sinh thoáng đẹp — **tăng trưởng theo thể tích lập phương chuẩn (*Tasty Planet*)**, khám phá & cuốn trọn **6 bức tượng biểu tượng đủ cỡ**, đón và hốt luôn cả **xe trượt Ông già Noel & 4 tuần lộc** khi đủ lớn!

## Điểm nổi bật v8
- **Tăng trưởng thể tích lập phương chuẩn (`r³`):** Lúc nhỏ ăn đồ Bậc 1 tăng nhanh; khi lớn (`ratio >= 3.0`), đồ quá nhỏ không còn tăng cỡ — buộc bạn săn đồ đúng tầm, người tuyết, cây thông, cột đèn, Taxi vàng và tượng lớn!
- **360 đồ Noel phân bố đồng đều thoáng mắt** khắp 8 khu phố Midtown + dải phân cách Park Ave gọn gàng + đảo tròn Columbus Circle.
- **6 Bức Tượng Khám Phá đủ cỡ (`Tượng: X/6`):** Chuột Đồng Nhỏ, Lính Chì Khổng Lồ, Thiên Thần Đêm Đông, Tuần Lộc Vàng, Nữ Thần Tự Do Mini (đuốc lửa ấm), và Atlas Quả Cầu Tuyết.
- **Ông già Noel & 4 tuần lộc tỏa sáng ấm áp:** Có đèn lồng chiếu sáng, vẫy tay chào khi đáp đất, quà kèm hào quang mềm (không tia laser dày), và **hấp thụ được luôn xe trượt Santa ở đường kính `≥ 8,4 m`**!
- **Mini-map tối giản sạch mắt (`184×184 px`):** Chỉ hiển thị đường phố, `▲ Bạn`, `◆ Khám phá`, và `● Xe` (nhấn `V` chuyển Toàn TP / Zoom gần, `Tab` ẩn-hiện).

## Điều khiển
- **WASD / Phím mũi tên:** Dồn trọng tâm & lăn theo góc camera 360°
- **Space / Shift:** Hạ trọng tâm & bám trụ chủ động
- **Kéo chuột / Q - E:** Xoay camera 360° tự do
- **Kéo chuột lên-xuống / Con lăn chuột:** Ngửa / cúi góc nhìn camera *(nhấp đúp đặt lại)*
- **B:** Bật / tắt **Chế độ Xem Bot tham quan**
- **V:** Chuyển chế độ Mini-map (**Toàn TP** / **Zoom gần**)
- **Tab / N:** Ẩn / hiện Mini-map · **R:** Chơi lại ngay · **M:** Bật / tắt âm thanh

## Cách chạy & Kiểm thử
```powershell
# Chạy ngay bằng Python 3 (mở http://127.0.0.1:5173/index.html)
python -m http.server 5173

# Vite & Kiểm thử (Node.js)
npm.cmd install
npm.cmd run dev
npm.cmd test
node tests/botBalance.mjs
npm.cmd run build
```
Trình duyệt kiểm thử mô phỏng: `http://127.0.0.1:5173/tests/runner.html`.
