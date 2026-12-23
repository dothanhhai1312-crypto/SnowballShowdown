# SnowballShowdown
Dự án game đối kháng lăn tuyết tranh làn cho Winter GenJam 2026. Hiện có khung dự án, chưa có bản chơi.

## Mở trong Codex trên Windows
1. Nhấn Ctrl+O, chọn thư mục D:\Codex\Projects\SnowballShowdown rồi Open Folder.
2. Tạo chat mới trong SnowballShowdown, chọn Local nếu được hỏi. Giữ nguyên thư mục gốc. Chuyển ổ trong PowerShell của chat cũ không đổi thông tin phiên.
3. Gửi một yêu cầu thực, ví dụ “Đọc quy tắc và hồ sơ dự án, kiểm tra git rev-parse --show-toplevel và .\check.cmd rồi đề xuất cách thử 3 làn so với 5 làn. Chưa code, commit hoặc push.” Đợi trả lời xong.
4. Trong terminal ở gốc dự án chạy .\pylon.cmd session diff để xem phiên. Tìm đúng prompt và mã phiên. Nếu trống, kiểm tra lại thư mục, phiên và trạng thái hoàn tất. Không gửi toàn bộ đầu ra có ngữ cảnh riêng tư.

## Git và Pylon
- .\check.cmd kiểm tra cục bộ, không ghi commit. Dùng .\pylon.cmd login nếu chưa đăng nhập Hypolayer. Mở lại nếu lần trước hết hạn. Không gửi token qua chat.
- Git chính là main. Bản cài cục bộ dùng Pylon 0.4.9 cho Windows x64 trong private/bin và bị Git bỏ qua. Sau khi clone sang máy khác cần cài lại Pylon theo https://hypolayer.com và điều chỉnh launcher nếu cần.
- Đối với commit phát triển, sau khi xác minh phiên thật và nội dung thay đổi, chọn tệp cụ thể bằng .\pylon.cmd add, kiểm tra git diff --cached --stat, dùng .\pylon.cmd commit -m "..." rồi kiểm tra .\pylon.cmd session diff có dòng commit gắn đúng prompt. Không dùng git commit cho bài jam.
- recording.enabled là cấu hình của kho. Đây không phải xác nhận tiến trình nền đang chạy. Chưa cần bật daemon toàn máy để kiểm tra liên kết. Không dùng record để thử.
- Pending là đang chờ đồng bộ. Kiểm tra tài khoản Hypolayer, nguồn Git, đích công bố và ngữ cảnh trước khi push. Sau đồng bộ, kiểm tra cả commit lẫn phiên trên trang Sessions.
- Tệp thiết lập ban đầu được chuẩn bị từ chat ngoài kho, không tính là lịch sử Pylon đã được ghi. Nội dung phiên có thể được công khai khi đồng bộ. .gitignore chỉ kiểm soát tệp Git.
- Xem GAME_DESIGN.md, docs/JWAY5.md, PROGRESS.md. Thư mục src, assets, tests, tools và builds đang trống hoặc dành cho các bước tiếp theo. Git không lưu thư mục rỗng.

[Trang jam](https://itch.io/jam/wintergenjam2026) · [Hướng dẫn Codex](https://developers.openai.com/codex/app/commands/)
