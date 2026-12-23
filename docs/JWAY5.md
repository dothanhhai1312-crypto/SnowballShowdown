# Bài học từ Jway5 cho SnowballShowdown
1. Thử cơ chế tranh làn và né trước khi dành thời gian tạo nhiều tướng. Tác giả Pack & Roll đã đổi phần hiển thị sau khi gameplay chạy được.
2. Giữ luật, vị trí và va chạm trong mô phỏng 2D chạy bước cố định. Three.js chỉ hiển thị kết quả. Nhờ đó có thể đo cân bằng không cần GPU.
3. Bot gửi cùng loại lệnh như người. So trận giữa bot chuyên bóng lớn, bóng nhỏ, phá bóng và quấy rối, đổi phe với cùng seed để loại lợi thế sân.
4. Dựng một nhân vật nguyên bản, đổi màu khăn hoặc áo theo đội. Tách bóng khỏi bàn tay. Trộn tư thế chạy, lăn, ném, né theo trạng thái trận.
5. Nếu dựng từ ảnh, ưu tiên dáng A chính diện, chi tách rời. Jway5 dùng MOSS-Image, BiRefNet, Pixal3D với bộ giải mã TRELLIS.2, giảm lưới rồi gắn xương bằng Python và nén GLB. Không cần tái tạo cả quy trình cho bản đầu.
6. Máy hiện tại có RTX 3050 Laptop 4 GB, RAM 16 GB. Ưu tiên khối hình có khớp. Chỉ thử dựng AI sau khi xác nhận tài nguyên và giấy phép.
7. Kiểm tra tư thế nhiều góc, độ rõ trên khung itch.io nhỏ, hiệu năng, âm thanh và chính ZIP cuối. Tránh làm online trước khi trận đấu bot đủ hấp dẫn.
8. Bản vá Pylon #133 liên quan thư mục Claude Code. Với Codex, ưu tiên kiểm tra cwd, đúng gốc Git, lượt hoàn tất, session diff và liên kết commit trước khi nghĩ đến sửa Pylon.

[Kho tham khảo](https://github.com/Jway5/wintergenjam) · [Issue #133](https://git.hypolayer.com/hypolayer/pylon/issues/133)
