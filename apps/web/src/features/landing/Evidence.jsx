// Figures on the landing page. Outside figures were read on their source pages on 04/12/2026; StockSense's own
// come from AI_Core (docs/reports/rangecast_fresh_report.md, rangecast_report.md) and the news table on the same
// day. The R15 rules require the failed R14 run to be shown wherever R15 is. Re-check before changing a number.
const SOURCES = [
  ['VnEconomy (04/12/2026): Số lượng tài khoản chứng khoán tại ngày 30/11/2026 theo VSDC.', 'https://vneconomy.vn/nha-dau-tu-ca-nhan-van-mo-281000-tai-khoan-chung-khoan-trong-thang-11.htm'],
  ['Thời báo Tài chính Việt Nam (04/12/2026): Tỷ lệ tài khoản nhà đầu tư cá nhân.', 'https://thoibaotaichinhvietnam.vn/thi-truong-chung-khoan-co-hon-14-66-trieu-tai-khoan-giao-dich-208011.html'],
  ['KIS Việt Nam: Tham khảo mức phí môi giới phổ biến và thuế bán chứng khoán.', 'https://kisvn.vn/hoc-dau-tu/phi-va-thue-giao-dich-chung-khoan'],
  ['ACBS: Tham khảo mức phí môi giới phổ biến.', 'https://acbs.com.vn/blog/chi-phi-giao-dich-chung-khoan'],
];
const cite = (...numbers) => numbers.map((n) => <a key={n} className="lp-cite" href="#nguon" aria-label={`Nguồn ${n}`}>[{n}]</a>);

export function Market() {
  return <section id="thi-truong" data-scene="deep" className="lp-market">
    <h2>Tính toán & dự đoán <br></br> là miễn phí. </h2> 
    <h2>Lệnh bấm vội thì không.</h2>
    <div className="lp-figures">
      <div><p className="lp-figure">14.666.355</p><p>tài khoản chứng khoán tại ngày 30/11/2026 theo VSDC, trong đó khoảng 99,82% là nhà đầu tư cá nhân. Khi gần như cả thị trường cùng nhìn vào một bảng điện, lợi thế không đến từ việc đoán nhanh hơn, mà từ việc hiểu rõ rủi ro hơn. {cite(1, 2)}</p></div>
      <div><p className="lp-figure">0,4%–0,8%</p><p>là khoảng chi phí thường phải trả sau mỗi vòng mua – bán, do StockSense cộng từ biểu phí công bố (phí môi giới phổ biến 0,15%–0,35% mỗi chiều và 0,1% thuế khi bán, tùy công ty chứng khoán). Chưa biết lãi hay lỗ, tài khoản đã mòn dần theo số lần giao dịch cảm tính. {cite(3, 4)}</p></div>
    </div>
  </section>;
}

export function Tested() {
  return <section id="kiem-thu" data-scene="swirl" className="lp-test">
    <h2>Một mô hình đáng tin bắt đầu từ việc dám nói rõ giới hạn của mình.</h2>
    <p>Chúng tôi chạy kiểm thử hồi cứu trên dữ liệu quá khứ từ 10/2024 đến 10/2026 và chấm điểm một lần duy nhất theo quy tắc cố định từ trước. Đây là kiểm chứng lịch sử, không phải thành tích giao dịch trực tiếp.</p>
    <table>
      <caption>Tỷ lệ giá thực tế nằm trong dải, mục tiêu 80%</caption>
      <thead><tr><th scope="col">Kỳ hạn</th><th scope="col">54 mã HOSE ngoài tập phát triển (30/11/2026)</th><th scope="col">4 mã khác (đợt kiểm trước)</th></tr></thead>
      <tbody>
        <tr><th scope="row">T+2</th><td>79,9%</td><td>77,4%</td></tr>
        <tr><th scope="row">T+5</th><td>78,5%</td><td>76,1%</td></tr>
      </tbody>
      <tfoot><tr><th scope="row">Kết luận</th><td>Đạt mục tiêu</td><td>Chưa đạt (ở T+2 chưa vượt rõ mốc so sánh đơn giản)</td></tr></tfoot>
    </table>
    <h3 className="lp-sub">Những điều bạn cần biết trước khi tin vào con số</h3>
    <ul>
      <li>Đợt kiểm 54 mã gồm 19.764 trường hợp T+2 và 18.792 trường hợp T+5; xét riêng từng mã, tỷ lệ nằm trong dải dao động khoảng 72% đến 89%.</li>
      <li>Theo từng quý, tỷ lệ thực tế có thể lệch hơn 10 điểm phần trăm (ghi nhận trên dữ liệu phát triển).</li>
      <li>Giai đoạn kiểm thử chưa đi qua những cú sốc cực đoan như tháng 3/2020, và 54 mã kiểm thử này độc lập với nhóm mã đang có dự báo trên web.</li>
      <li>Mô hình đang vận hành vẫn mang nhãn thử nghiệm.</li>
    </ul>
    <h3 className="lp-sub">AI biết nói “chưa chắc chắn”</h3>
    <div className="lp-figures">
      <div><p className="lp-figure">18,9%</p><p>trong 32.343 lượt chấm tin theo mã (10/2021–04/12/2026) được mô hình PhoBERT chủ động xếp vào nhóm “chưa chắc chắn”, thay vì cố ép một bản tin mơ hồ thành tích cực hay tiêu cực.</p></div>
      <div><h3>Mọi con số trong chat đều có gốc tích</h3><p>Mô hình ngôn ngữ chỉ đóng vai trò hiểu câu hỏi của bạn; mọi số liệu xuất hiện trong câu trả lời đều được lấy thẳng từ bản ghi hệ thống và đính kèm nguồn đối chiếu.</p></div>
    </div>
  </section>;
}

const NEWCOMER = [
  ['Thấy trước biên độ, bớt hoảng khi giá rung', 'Dải T+2 và T+5 giúp bạn phân biệt đâu là nhịp dao động bình thường để đặt mục tiêu và điểm cắt lỗ có cơ sở, thay vì cắt đúng đáy vì sợ hãi.'],
  ['Bắt đầu tinh gọn từ nhóm dẫn dắt', 'Dự báo hiện phủ 23 mã thuộc rổ VN30 trong tổng số 30 mã hệ thống theo dõi (tính đến 04/12/2026).'],
  ['Hỏi thẳng điều bạn đang băn khoăn', 'Tra cứu tức thì về giá, dải dự báo, tin tức, thuật ngữ và chính danh mục bạn tự nhập ngay trong cùng một hệ thống.'],
  ['Không xung đột lợi ích với túi tiền của bạn', 'StockSense không đặt lệnh và không kiếm thêm một đồng nào khi bạn giao dịch nhiều hơn.'],
];

export function Newcomers() {
  return <section id="nguoi-moi" data-scene="sky" className="lp-paper lp-rows">
    <h2>Dành cho người muốn giữ cái đầu lạnh ngay từ lệnh đầu tiên</h2>
    <ul>{NEWCOMER.map(([name, text]) => <li key={name}><h3>{name}</h3><p>{text}</p></li>)}</ul>
  </section>;
}

export function Sources() {
  return <section id="nguon" data-scene="swirl" className="lp-sources">
    <h2>Nguồn số liệu minh bạch</h2>
    <ol>{SOURCES.map(([label, url]) => <li key={url}><a href={url} target="_blank" rel="noopener noreferrer">{label}</a></li>)}</ol>
    <p>Kết quả kiểm thử hồi cứu và thống kê chấm tin là dữ liệu nội bộ của StockSense tính đến 04/12/2026, chưa được bên thứ ba kiểm toán.</p>
  </section>;
}
