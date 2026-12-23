# SnowballShowdown
Dự án game đối kháng lăn tuyết tranh làn cho Winter GenJam 2026. Hiện có khung dự án, chưa có bản chơi.

## Mở bản clone trong Codex Local trên Windows
1. Trong Codex, nhấn Ctrl+O, chọn chính thư mục gốc của bản clone, ví dụ **D:\Codex\Projects\SnowballShowdown-Dev**, rồi nhấn **Open Folder**.
2. Tạo chat mới trong dự án vừa mở và chọn **Local**. Đổi thư mục trong PowerShell của chat cũ không thay đổi nơi phiên bắt đầu.
3. Chạy `git rev-parse --show-toplevel` trong terminal của dự án. Đường dẫn phải trỏ đến thư mục đã chọn. Chạy `.\check.cmd` để kiểm tra Git và Pylon.
4. Gửi yêu cầu thực và đợi Codex trả lời xong. Chạy `.\pylon.cmd session diff` tại gốc kho, tìm đúng yêu cầu đã hoàn tất và đối chiếu với thay đổi. Nếu thiếu yêu cầu, kiểm tra lại thư mục và trạng thái lượt chat. Giữ dữ liệu phiên ở máy cục bộ.

## Git và Pylon
- .\check.cmd kiểm tra cục bộ, không ghi commit. Dùng .\pylon.cmd login nếu chưa đăng nhập Hypolayer. Mở lại nếu lần trước hết hạn. Không gửi token qua chat.
- Git chính là main. Bản cài cục bộ dùng Pylon 0.4.9 cho Windows x64 trong private/bin và bị Git bỏ qua. Sau khi clone sang máy khác cần cài lại Pylon theo https://hypolayer.com và điều chỉnh launcher nếu cần.
- Trước khi commit, chạy lại `.\check.cmd` và `.\pylon.cmd session diff` để xác minh phiên và yêu cầu. Chọn từng tệp bằng `.\pylon.cmd add`, kiểm tra `git diff --cached --stat` rồi dùng `.\pylon.cmd commit -m "..."` cho bài jam.
- **Sau commit**, lấy mã commit bằng `git rev-parse HEAD` và xem các tệp đã đổi bằng `git show --stat HEAD`. Trong mục **Commit attribution** của `.\pylon.cmd session diff`, tìm mã commit đó (có thể viết tắt) và kiểm tra yêu cầu được gắn có đúng với lượt đã hoàn tất và nội dung thay đổi hay không. Nếu thiếu dòng hoặc không khớp, chưa thể xác nhận liên kết.
- recording.enabled là cấu hình của kho. Đây không phải xác nhận tiến trình nền đang chạy. Chưa cần bật daemon toàn máy để kiểm tra liên kết. Không dùng record để thử.
- Pending là đang chờ đồng bộ. Kiểm tra tài khoản Hypolayer, nguồn Git, đích công bố và ngữ cảnh trước khi push. Sau đồng bộ, kiểm tra cả commit lẫn phiên trên trang Sessions.
- Tệp thiết lập ban đầu được chuẩn bị từ chat ngoài kho, không tính là lịch sử Pylon đã được ghi. Nội dung phiên có thể được công khai khi đồng bộ. .gitignore chỉ kiểm soát tệp Git.
- Xem GAME_DESIGN.md, docs/JWAY5.md, PROGRESS.md. Thư mục src, assets, tests, tools và builds đang trống hoặc dành cho các bước tiếp theo. Git không lưu thư mục rỗng.

[Trang jam](https://itch.io/jam/wintergenjam2026) · [Hướng dẫn Codex](https://developers.openai.com/codex/app/commands/)
