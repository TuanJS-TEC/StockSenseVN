# Hồ sơ doanh nghiệp VN30 trong hệ thống — 2026-12-04

Yêu cầu: soạn hồ sơ cho 23 mã VN30 hệ thống đang theo dõi, dùng báo cáo thường niên và HOSE. Phạm vi nội dung (quyết định của agent theo
`docs/knowledge/company-intake.md`): tên pháp lý, mốc thành lập, sàn và thời điểm niêm yết, lĩnh vực kinh doanh. Không có số liệu tài
chính, ban lãnh đạo hay cổ đông.

## Quyết định của chủ dự án, 2026-12-04

Nguyên văn: "Chấp nhận dùng tạm bản PDF báo cáo thường niên do Vietstock lưu cho 26 hồ sơ doanh nghiệp và cho phép công bố trước 26 mã
này thay vì chờ đủ 30 mã, đồng thời tách việc bổ sung 5 mã thiếu (HDB, HPG, SAB, SHB, VJC) và cập nhật bảng `index_memberships` sang
đợt dữ liệu kế tiếp."

Đã ghi 26 bản ghi `approvals` và `published` (basis `approval`, gắn hash nội dung `@1`) vào `publication.json`. Dưới chính sách
`approved_only`, chat phục vụ 26 hồ sơ này, không gắn nhãn nháp. 5 mã thiếu và `index_memberships` chuyển sang đợt dữ liệu kế tiếp.
Các ô `unresolved` trong từng entry (chưa đối chiếu HOSE, ngày công bố báo cáo) vẫn giữ nguyên.

## Rổ VN30 dùng cho danh sách

Kỳ cơ cấu tháng 7/2026, hiệu lực 03/08/2026: MCH và TCX vào, TPB và PLX ra; PLX vào danh sách dự phòng (theo Tạp chí Kinh tế Tài chính
15/07/2026 và VnEconomy; thông báo trên trang HOSE chưa đọc được). Bảng `index_memberships` của hệ thống (nạp 12/11/2026) chưa phản
ánh các kỳ cơ cấu này: nó chỉ có 23 mã được theo dõi, còn ghi PLX là VN30. Việc cập nhật bảng đó là thay đổi dữ liệu production, chưa làm.

## Kết quả

- **26 hồ sơ nháp**: 25/30 mã VN30 hiện hành, cộng PLX (đã rời rổ, hệ thống vẫn theo dõi). Mỗi dữ kiện có URL PDF, số trang và câu
  trích nguyên văn. Trang dạng sơ đồ và mọi trang OCR (GAS, VIC, ACB, LPB, VIB) đã đối chiếu bằng ảnh.
- **5/30 chưa có nguồn**: HDB, HPG, SAB, SHB, VJC. Nội dung gợi ý từ FireAnt/CafeF (do người dùng gửi ngày 04/12/2026) không phải
  báo cáo thường niên hay HOSE nên không đưa vào kho; ghi ở bảng dưới như gợi ý chưa kiểm.
- **Đối chiếu gợi ý với báo cáo thường niên đã cho thấy chỗ lệch**: BSR (gợi ý: niêm yết HOSE 17/01/2025 và đổi tên 09/05/2026; báo cáo
  2025: niêm yết năm 2024, chưa có tên mới), MCH (gợi ý: thành lập 20/06/1996; báo cáo: công ty cổ phần từ 2000), VPL (gợi ý:
  25/07/2001; báo cáo: GCN ĐKDN 26/07/2006), SSB (gợi ý: 25/03/1994 là ngày giấy phép; báo cáo: thành lập 24/3/1994). Hồ sơ theo báo
  cáo; các chỗ lệch ghi trong `unresolved` của entry khi có.
- ACB và VCB dùng báo cáo thường niên 2024 (bản 2025 không tải được). ACB: báo cáo không có lĩnh vực kinh doanh tại chỗ (dẫn sang BCTC).
- HOSE chưa dùng được (như trên). 8 mã VN30 mới không nằm trong 30 mã hệ thống theo dõi (BSR, LPB, MCH, SHB, SSB, TCX, VIB, VPL):
  chat vẫn trả hồ sơ khi hỏi "MCH là công ty gì", nhưng không có giá hay dự báo cho các mã này.

| Mã | Rổ | Hệ thống theo dõi | Hồ sơ | Nguồn và ghi chú |
|---|---|---|---|---|
| ACB | VN30 | có | `company-acb@1` nháp | https://static2.vietstock.vn/data/HOSE/2024/BCTN/VN/ACB_Baocaothuongnien_2024.pdf — BCTN 2024; PDF do Vietstock lưu; OCR, đối chiếu ảnh; có điểm lệch/thiếu, xem entry |
| BID | VN30 | có | `company-bid@1` nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/BID_Baocaothuongnien_2025.pdf — BCTN 2025; PDF do Vietstock lưu; báo cáo không nêu tên sàn |
| BSR | VN30 | không | `company-bsr@1` nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/BSR_Baocaothuongnien_2025.pdf — BCTN 2025; PDF do Vietstock lưu; có điểm lệch/thiếu, xem entry |
| CTG | VN30 | có | `company-ctg@1` nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/CTG_Baocaothuongnien_2025.pdf — BCTN 2025; PDF do Vietstock lưu |
| FPT | VN30 | có | `company-fpt@1` nháp | https://bctn2025.fpt.com/wp-content/uploads/2026/04/BCTN-2025.pdf — BCTN 2025; PDF trên trang công ty |
| GAS | VN30 | có | `company-gas@1` nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/GAS_Baocaothuongnien_2025.pdf — BCTN 2025; PDF do Vietstock lưu; OCR, đối chiếu ảnh |
| GVR | VN30 | có | `company-gvr@1` nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/GVR_Baocaothuongnien_2025.pdf — BCTN 2025; PDF do Vietstock lưu |
| HDB | VN30 | có | chưa có nguồn | Không có báo cáo thường niên tải được. Gợi ý chưa kiểm (không đưa vào kho): FireAnt: thành lập 11/02/1989; niêm yết HOSE 05/01/2018 |
| HPG | VN30 | có | chưa có nguồn | Không có báo cáo thường niên tải được. Gợi ý chưa kiểm (không đưa vào kho): FireAnt: tiền thân 08/1992; niêm yết HOSE 15/11/2007 |
| LPB | VN30 | không | `company-lpb@1` nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/LPB_Baocaothuongnien_2025.pdf — BCTN 2025; PDF do Vietstock lưu; OCR, đối chiếu ảnh |
| MBB | VN30 | có | `company-mbb@1` nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/MBB_Baocaothuongnien_2025.pdf — BCTN 2025; PDF do Vietstock lưu |
| MCH | VN30 | không | `company-mch@1` nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/MCH_Baocaothuongnien_2025.pdf — BCTN 2025; PDF do Vietstock lưu; có điểm lệch/thiếu, xem entry |
| MSN | VN30 | có | `company-msn@1` nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/MSN_Baocaothuongnien_2025.pdf — BCTN 2025; PDF do Vietstock lưu |
| MWG | VN30 | có | `company-mwg@1` nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/MWG_Baocaothuongnien_2025.pdf — BCTN 2025; PDF do Vietstock lưu |
| SAB | VN30 | có | chưa có nguồn | Không có báo cáo thường niên tải được. Gợi ý chưa kiểm (không đưa vào kho): FireAnt: thành lập 17/05/1977; niêm yết HOSE 06/12/2016 |
| SHB | VN30 | không | chưa có nguồn | Không có báo cáo thường niên tải được. Gợi ý chưa kiểm (không đưa vào kho): FireAnt/CafeF: thành lập 13/11/1993; chuyển sang HOSE 11/10/2021 |
| SSB | VN30 | không | `company-ssb@1` nháp | https://cloud-cdn.seabank.com.vn/seabank-web/SB-BCTN-2025-view-upnew.pdf — BCTN 2025; PDF trên trang công ty |
| SSI | VN30 | có | `company-ssi@1` nháp | https://www.ssi.com.vn/upload/files/IR/Reports/SSI_BCTN2025_VN.pdf — BCTN 2025; PDF trên trang công ty |
| STB | VN30 | có | `company-stb@1` nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/STB_Baocaothuongnien_2025.pdf — BCTN 2025; PDF do Vietstock lưu |
| TCB | VN30 | có | `company-tcb@1` nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/TCB_Baocaothuongnien_2025.pdf — BCTN 2025; PDF do Vietstock lưu |
| TCX | VN30 | không | `company-tcx@1` nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/TCX_Baocaothuongnien_2025.pdf — BCTN 2025; PDF do Vietstock lưu |
| VCB | VN30 | có | `company-vcb@1` nháp | https://static2.vietstock.vn/data/HOSE/2024/BCTN/VN/VCB_Baocaothuongnien_2024.pdf — BCTN 2024; PDF do Vietstock lưu |
| VHM | VN30 | có | `company-vhm@1` nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VHM_Baocaothuongnien_2025.pdf — BCTN 2025; PDF do Vietstock lưu |
| VIB | VN30 | không | `company-vib@1` nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VIB_Baocaothuongnien_2025.pdf — BCTN 2025; PDF do Vietstock lưu; OCR, đối chiếu ảnh |
| VIC | VN30 | có | `company-vic@1` nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VIC_Baocaothuongnien_2025.pdf — BCTN 2025; PDF do Vietstock lưu; OCR, đối chiếu ảnh |
| VJC | VN30 | có | chưa có nguồn | Không có báo cáo thường niên tải được. Gợi ý chưa kiểm (không đưa vào kho): FireAnt: thành lập 23/07/2007; niêm yết HOSE 28/02/2017 |
| VNM | VN30 | có | `company-vnm@1` nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VNM_Baocaothuongnien_2025.pdf — BCTN 2025; PDF do Vietstock lưu; có điểm lệch/thiếu, xem entry |
| VPB | VN30 | có | `company-vpb@1` nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VPB_Baocaothuongnien_2025.pdf — BCTN 2025; PDF do Vietstock lưu |
| VPL | VN30 | không | `company-vpl@1` nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VPL_Baocaothuongnien_2025.pdf — BCTN 2025; PDF do Vietstock lưu; có điểm lệch/thiếu, xem entry |
| VRE | VN30 | có | `company-vre@1` nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VRE_Baocaothuongnien_2025.pdf — BCTN 2025; PDF do Vietstock lưu |
| PLX | rời VN30 từ 03/08/2026 (dự phòng) | có | `company-plx@1` nháp | https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/PLX_Baocaothuongnien_2025.pdf — BCTN 2025; PDF do Vietstock lưu |

## Trong chat


- Câu hỏi hồ sơ có mã ("FPT là công ty gì", "VNM niêm yết khi nào") đi tuyến luật riêng, không qua planner; câu nêu tên thương hiệu
  ("Vinamilk là công ty gì") đi qua alias dạng cụm hỏi về công ty. Câu hỏi hồ sơ cũng nhận mã hệ thống không theo dõi. Một tên thương hiệu đứng riêng không kích hoạt hồ sơ (để "Doanh
  thu quý 3 của Vinamilk" không nhận nhầm hồ sơ).
- Hồ sơ không tham gia tầng khớp từ khóa (lexical).
- Chính sách `approved_only`: hồ sơ nháp trả "Hồ sơ doanh nghiệp của X: Hệ thống chưa có nội dung đã duyệt…"; mã không có hồ sơ trả
  "Chưa có hồ sơ doanh nghiệp có nguồn cho X." Trên staging với preview, hồ sơ hiện kèm nhãn "[Bản nháp chưa duyệt]".

## Cần chủ dự án

1. Duyệt 26 hồ sơ (gói duyệt `docs/knowledge/review-packet-2026-12-04.md`, nhóm `company-*`).
2. Chấp nhận hay không bản PDF do Vietstock lưu; nếu không, cần bản từ trang quan hệ nhà đầu tư của từng công ty.
3. Nguồn cho 5 mã còn thiếu (HDB, HPG, SAB, SHB, VJC); có chấp nhận nguồn tổng hợp như FireAnt không, và cách đối chiếu HOSE (trình duyệt, hoặc quyền dùng API HOSE).
