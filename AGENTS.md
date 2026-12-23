# SnowballShowdown
- Trước mỗi nhiệm vụ đọc quy tắc hiện hành bằng rg -n "^" -- "D:\Codex\AGENTS.md". Báo người dùng nếu không đọc được.
- Trao đổi bằng tiếng Việt. Đọc PROGRESS.md trước, sau đó xem phần liên quan trong GAME_DESIGN.md và docs/JWAY5.md. Các phương án đang so sánh chưa phải luật đã chốt.
- Dùng tài nguyên nguyên bản. Tách mô phỏng khỏi hiển thị. Bot phải tuân theo đầu vào và quy tắc của người chơi.
- Dùng .\pylon.cmd cho add, commit và push. Trước commit kiểm tra .\check.cmd, .\pylon.cmd session diff và git diff --cached --stat. Phiên đúng phải xuất phát trong kho này, có prompt thật đã hoàn tất, đối chiếu với nội dung thay đổi. Không tạo phiên giả, không sửa lịch sử phiên. Không chạy record như lệnh kiểm tra vì có thể tạo commit.
- Trước khi công bố cần kiểm tra dữ liệu phiên, kho đích và được người dùng cho phép. Không đưa private/, tệp bí mật hoặc bản dựng vào Git. Ghi thay đổi, quyết định, kiểm thử, việc còn lại trong PROGRESS.md.
