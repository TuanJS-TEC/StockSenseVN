# Bảo vệ publication.json — cấu hình đề xuất, CHƯA áp dụng

Content hash chỉ chứng minh nội dung không đổi; nó không chứng minh ai đã duyệt. Repo không có `.github/` và agent không có quyền
quản trị repo, nên phần dưới chỉ là đề xuất. Người có quyền quản trị repo phải tự áp dụng.

1. Bảo vệ nhánh `main` (GitHub → Settings → Branches): bắt buộc pull request, bắt buộc 1 review từ code owner, bắt buộc Jenkins xanh,
   không cho push thẳng hay bỏ qua quy tắc.
2. `.github/CODEOWNERS` (điền tài khoản GitHub thật của chủ dự án; agent không biết và không đoán):

   ```
   apps/api/src/knowledge/content/publication.json  @<chủ-dự-án>
   db/roles/                                         @<chủ-dự-án>
   ```

3. Jenkins (đã thêm vào candidate): stage "Kho tri thức" chạy `npm run kb:validate`, build đỏ nếu một bản ghi duyệt/công bố không
   khớp hash, thiếu bằng chứng, hoặc dùng sai `basis`.
4. Quy tắc làm việc: agent không sửa `approvals`, `approval_claims` hay `published`. Một PR thay các mục đó phải ghi trong mô tả
   nơi chủ dự án đã duyệt (link tin nhắn, biên bản…).
