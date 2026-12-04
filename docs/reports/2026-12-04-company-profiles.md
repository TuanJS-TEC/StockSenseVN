# Hồ sơ doanh nghiệp VN30 trong hệ thống — 2026-12-04

Yêu cầu: soạn hồ sơ cho 23 mã VN30 hệ thống đang theo dõi, dùng báo cáo thường niên và HOSE. Phạm vi nội dung (quyết định của agent theo
`docs/knowledge/company-intake.md`): tên pháp lý, mốc thành lập, sàn và thời điểm niêm yết, lĩnh vực kinh doanh. Không có số liệu tài
chính, ban lãnh đạo hay cổ đông.

## Kết quả

- **17/23 hồ sơ nháp**, mỗi dữ kiện có nguồn riêng: URL của PDF, số trang PDF và câu trích nguyên văn (trường `sources[].section`).
  Mục nào sơ đồ trình bày mơ hồ thì đã đối chiếu bằng ảnh trang. GAS và VIC dùng OCR vì PDF không có lớp văn bản dùng được.
- **6/23 chưa có nguồn**: ACB, HDB, HPG, SAB, VCB, VJC. Không soạn từ trí nhớ.
- **HOSE chưa dùng được**: trang hsx.vn dựng bằng JavaScript; API nội bộ của HOSE không công khai và việc gọi thử đã bị chặn vì
  không được phép. Không có dữ kiện nào lấy từ HOSE. Sàn niêm yết lấy từ chính báo cáo thường niên. Riêng BIDV, báo cáo chỉ ghi
  "sàn chứng khoán", nên hồ sơ ghi đúng như vậy.
- 15/17 PDF là bản do Vietstock lưu (`static2.vietstock.vn/data/HOSE/2025/BCTN/VN/<MÃ>_Baocaothuongnien_2025.pdf`), không phải từ
  trang của công ty; FPT và SSI tải từ trang của công ty. Cần chủ dự án quyết định có chấp nhận bản lưu của Vietstock không.
- Mốc thành lập ghi kèm tên pháp nhân lúc thành lập khi báo cáo nêu (ví dụ VHM: tiền thân Công ty CP Đô thị BIDV – PP).

| Mã | Entry | Trạng thái | Nguồn và ghi chú |
|---|---|---|---|
| ACB | — | chưa có nguồn | Không tìm được bản PDF báo cáo thường niên 2025 tải được (trang IR dựng bằng JavaScript; không có bản trên Vietstock theo đường dẫn chuẩn) |
| BID | `company-bid@1` | nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/BID_Baocaothuongnien_2025.pdf — PDF do Vietstock lưu; báo cáo không nêu tên sàn |
| CTG | `company-ctg@1` | nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/CTG_Baocaothuongnien_2025.pdf — PDF do Vietstock lưu; có mốc chỉ ghi năm/tháng |
| FPT | `company-fpt@1` | nháp | https://bctn2025.fpt.com/wp-content/uploads/2026/04/BCTN-2025.pdf — PDF trên trang công ty |
| GAS | `company-gas@1` | nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/GAS_Baocaothuongnien_2025.pdf — PDF do Vietstock lưu; OCR, đối chiếu ảnh; có mốc chỉ ghi năm/tháng |
| GVR | `company-gvr@1` | nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/GVR_Baocaothuongnien_2025.pdf — PDF do Vietstock lưu |
| HDB | — | chưa có nguồn | Không tìm được bản PDF báo cáo thường niên 2025 tải được (trang IR dựng bằng JavaScript; không có bản trên Vietstock theo đường dẫn chuẩn) |
| HPG | — | chưa có nguồn | Không tìm được bản PDF báo cáo thường niên 2025 tải được (trang IR dựng bằng JavaScript; không có bản trên Vietstock theo đường dẫn chuẩn) |
| MBB | `company-mbb@1` | nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/MBB_Baocaothuongnien_2025.pdf — PDF do Vietstock lưu; có mốc chỉ ghi năm/tháng |
| MSN | `company-msn@1` | nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/MSN_Baocaothuongnien_2025.pdf — PDF do Vietstock lưu |
| MWG | `company-mwg@1` | nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/MWG_Baocaothuongnien_2025.pdf — PDF do Vietstock lưu |
| PLX | `company-plx@1` | nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/PLX_Baocaothuongnien_2025.pdf — PDF do Vietstock lưu; có mốc chỉ ghi năm/tháng |
| SAB | — | chưa có nguồn | Không tìm được bản PDF báo cáo thường niên 2025 tải được (trang IR dựng bằng JavaScript; không có bản trên Vietstock theo đường dẫn chuẩn) |
| SSI | `company-ssi@1` | nháp | https://www.ssi.com.vn/upload/files/IR/Reports/SSI_BCTN2025_VN.pdf — PDF trên trang công ty; có mốc chỉ ghi năm/tháng |
| STB | `company-stb@1` | nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/STB_Baocaothuongnien_2025.pdf — PDF do Vietstock lưu; có mốc chỉ ghi năm/tháng |
| TCB | `company-tcb@1` | nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/TCB_Baocaothuongnien_2025.pdf — PDF do Vietstock lưu; có mốc chỉ ghi năm/tháng |
| VCB | — | chưa có nguồn | Không tìm được bản PDF báo cáo thường niên 2025 tải được (trang IR dựng bằng JavaScript; không có bản trên Vietstock theo đường dẫn chuẩn) |
| VHM | `company-vhm@1` | nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VHM_Baocaothuongnien_2025.pdf — PDF do Vietstock lưu; có mốc chỉ ghi năm/tháng |
| VIC | `company-vic@1` | nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VIC_Baocaothuongnien_2025.pdf — PDF do Vietstock lưu; OCR, đối chiếu ảnh; có mốc chỉ ghi năm/tháng |
| VJC | — | chưa có nguồn | Không tìm được bản PDF báo cáo thường niên 2025 tải được (trang IR dựng bằng JavaScript; không có bản trên Vietstock theo đường dẫn chuẩn) |
| VNM | `company-vnm@1` | nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VNM_Baocaothuongnien_2025.pdf — PDF do Vietstock lưu; có mốc chỉ ghi năm/tháng; lĩnh vực chỉ từ câu tự giới thiệu |
| VPB | `company-vpb@1` | nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VPB_Baocaothuongnien_2025.pdf — PDF do Vietstock lưu; có mốc chỉ ghi năm/tháng |
| VRE | `company-vre@1` | nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VRE_Baocaothuongnien_2025.pdf — PDF do Vietstock lưu |

## Trong chat

- Câu hỏi hồ sơ có mã ("FPT là công ty gì", "VNM niêm yết khi nào") đi tuyến luật riêng, không qua planner; câu nêu tên thương hiệu
  ("Vinamilk là công ty gì") đi qua alias dạng cụm hỏi về công ty. Một tên thương hiệu đứng riêng không kích hoạt hồ sơ (để "Doanh
  thu quý 3 của Vinamilk" không nhận nhầm hồ sơ).
- Hồ sơ không tham gia tầng khớp từ khóa (lexical).
- Chính sách `approved_only`: hồ sơ nháp trả "Hồ sơ doanh nghiệp của X: Hệ thống chưa có nội dung đã duyệt…"; mã không có hồ sơ trả
  "Chưa có hồ sơ doanh nghiệp có nguồn cho X." Trên staging với preview, hồ sơ hiện kèm nhãn "[Bản nháp chưa duyệt]".

## Cần chủ dự án

1. Duyệt 17 hồ sơ (gói duyệt `docs/knowledge/review-packet-2026-12-04.md`, nhóm `company-*`).
2. Chấp nhận hay không bản PDF do Vietstock lưu; nếu không, cần bản từ trang quan hệ nhà đầu tư của từng công ty.
3. Nguồn cho 6 mã còn thiếu, và cách đối chiếu HOSE (trình duyệt, hoặc quyền dùng API HOSE).
