# Tiến độ SnowballShowdown

## 2026-12-23 — Khung dự án
Đã chuẩn bị tài liệu thiết kế, quy tắc Git, trình chạy Pylon và lệnh kiểm tra trên Windows. Bản công khai có lịch sử riêng để bảo vệ thông tin tác giả và phiên.

Chưa viết mã game. Bước tiếp theo là thống nhất luật tranh làn và cách ném. Dự kiến so sánh 3 và 5 làn với cùng seed, đảo phe và đo khả năng né đòn trước khi đầu tư vào đồ họa.

## 2026-12-23 — Rà soát bản clone SnowballShowdown-Dev

- Cập nhật README.md và PROGRESS.md để hướng dẫn mở đúng gốc bản clone trong Codex Local và kiểm tra liên kết sau commit.
- Gốc Git đúng là `D:\Codex\Projects\SnowballShowdown-Dev`. `origin` trỏ tới kho SnowballShowdown trên GitHub. `HEAD`, `main` và `origin/main` cục bộ cùng ở `a698f4d`. Email Git đang dùng là địa chỉ noreply của GitHub.
- Trước khi sửa, cây làm việc sạch. `.\check.cmd` trả mã 0 với Pylon 0.4.9, liệt kê hai phiên Codex, gồm chat hiện tại. Tiến trình thu phiên không chạy.
- Còn lại là đối chiếu yêu cầu sau khi lượt chat hoàn tất. Sau commit tiếp theo, kiểm tra mã commit và yêu cầu tương ứng trong **Commit attribution** của `.\pylon.cmd session diff`. Chưa xác nhận liên kết cho bản clone này.
