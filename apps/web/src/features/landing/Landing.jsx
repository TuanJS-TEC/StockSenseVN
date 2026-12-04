import { useEffect, useRef } from 'react';
import { DISCLAIMER } from '@stocksense/core/disclaimer';
import { RANGE_CAPTION } from '@stocksense/core/labels';
import { dismissProps, useModalDialog } from '../../app/Modal.jsx';
import { navigate } from '../../app/navigation.js';
import { Market, Newcomers, Sources, Tested } from './Evidence.jsx';
import { HeroVideo, jumpTo, useScenes } from './scenes.jsx';
import './landing.css';

const SAYS = ['Nhãn trạng thái biến động rõ ràng: Thấp, Bình thường hoặc Cao.', 'Dải giá với mức bao phủ mục tiêu 80% cho hai mốc quyết định ngắn hạn: T+2 và T+5.', 'Dữ liệu được tính toán lại đều đặn sau mỗi phiên đóng cửa.'];
const SAYS_NOT = ['Không phán giá ngày mai sẽ xanh hay đỏ.', 'Không hô hào mua vào hay bán ra.', 'Không đánh đổi sự thật bằng những lời cam kết lợi nhuận.'];
const TOOLS = [
  ['Bảng giá và chỉ số', 'Theo dõi VN-Index, HNX, bảng giá chi tiết cùng biểu đồ nến và các chỉ báo kỹ thuật quen thuộc.'],
  ['Bộ lọc và cảnh báo', 'Sàng lọc cổ phiếu theo sàn, ngành, thị giá, thanh khoản; theo dõi tối đa 10 mã và đặt cảnh báo khi giá chạm ngưỡng bạn quan tâm.'],
  ['Danh mục, kế hoạch và nhật ký', 'Tự nhập giao dịch, vạch sẵn tỷ lệ lời/lỗ trước khi xuống tiền và tự động lưu nhật ký mỗi khi đóng kế hoạch — hoàn toàn độc lập, không kết nối tài khoản chứng khoán, không đặt lệnh.'],
  ['Tin tức theo mã', 'Gom tin từ CafeF và VnExpress kèm phân tích sắc thái từ mô hình AI.'],
  ['Hỏi đáp có trích nguồn', 'Hỏi về dữ liệu thị trường lẫn danh mục cá nhân với câu trả lời luôn kèm nguồn; mô hình ngôn ngữ vận hành trực tiếp trên máy chủ của StockSense.'],
];
const QUESTIONS = [
  ['Đây có phải khuyến nghị mua bán không?', <>Không. {DISCLAIMER} Hệ thống không đặt lệnh thay bạn.</>],
  ['Dải giá 80% nghĩa là gì?', <>{RANGE_CAPTION} Dải rộng hơn nghĩa là mô hình thấy giá có thể đi xa hơn.</>],
  ['Ai có thể đăng ký sử dụng?', 'Người đủ 18 tuổi, bằng email. Tài khoản mới là Nhà đầu tư cá nhân và cần xác thực email.'],
  ['Sử dụng hệ thống có mất phí không?', 'Hiện không thu phí. Đây không phải sản phẩm thương mại.'],
  ['Dữ liệu của tôi được xử lý và bảo mật thế nào?', <>Xem <a href="/bao-mat">Thông báo Bảo mật Dữ liệu</a>. Bạn tự xóa được tài khoản trong Cài đặt.</>],
];

// The sign-in, sign-up and e-mail link screens open on top of the landing page.
function AuthDrawer({ children }) {
  const ref = useModalDialog();
  const path = window.location.pathname;
  const close = () => navigate('/');
  useEffect(() => { ref.current.querySelector('input')?.focus(); }, [path]);
  return <dialog className="lp-drawer" ref={ref} aria-label="Tài khoản" {...dismissProps(close)}>
    <div className="lp-drawer-body">
      <button type="button" className="lp-close" onClick={close}>Đóng</button>
      {children}
    </div>
  </dialog>;
}

function SignUp() {
  return <button type="button" className="lp-btn solid" onClick={() => navigate('/register')}>Tạo tài khoản</button>;
}

export function Landing({ children }) {
  const root = useRef(null);
  useScenes(root);
  return <div className="lp" ref={root} onClick={jumpTo}>
    <header className="lp-top">
      <a className="lp-brand" href="/" onClick={(event) => { event.preventDefault(); navigate('/'); window.scrollTo(0, 0); }}><img src="/logo.svg" alt="" />StockSense VN</a>
      <nav aria-label="Giới thiệu"><a href="#thi-truong">Thị trường</a><a href="#du-bao">Dự báo</a><a href="#kiem-thu">Kiểm thử</a><a href="#cong-cu">Công cụ</a><a href="#hoi-dap">Hỏi đáp</a></nav>
      <div className="lp-auth">
        <button type="button" className="lp-btn" onClick={() => navigate('/login')}>Đăng nhập</button>
        <button type="button" className="lp-btn solid" onClick={() => navigate('/register')}>Đăng ký</button>
      </div>
    </header>

    <main>
      <section className="lp-hero">
        <HeroVideo />
        <h1><span>Đừng đoán</span> <span>tăng giảm.</span> <span>Hãy đo</span> <span>biên độ.</span></h1>
        <div className="lp-hero-foot">
          <div>
            <p>StockSense VN ước lượng mức biến động và dải giá 80% của cổ phiếu Việt Nam trong 2 và 5 phiên tới — để bạn tự đặt kỳ vọng và điểm cắt lỗ có cơ sở.</p>
            <p className="lp-note">Mô hình đang trong giai đoạn thử nghiệm. Mọi ước lượng chỉ mang tính tham khảo, không phải khuyến nghị đầu tư.</p>
          </div>
          <div className="lp-cta"><SignUp /><a className="lp-btn" href="#du-bao">Xem cách đọc dự báo</a></div>
        </div>
      </section>

      <Market />

      <section id="du-bao" data-scene="sky" className="lp-paper lp-forecast">
        <h2>Chúng tôi không bán lời tiên tri. Chúng tôi đưa bạn thước đo.</h2>
        <div className="lp-eighty">
          <p className="lp-giant" aria-hidden="true">80%</p>
          <p>Dải giá được thiết kế hướng tới mức bao phủ mục tiêu 80% — cho bạn biết vùng dao động nào là bình thường của cổ phiếu, không phải tỷ lệ đã quan sát hay lời bảo đảm cho phiên kế tiếp. Dự báo hiện có cho một số mã chọn lọc; các mã còn lại hiển thị đầy đủ dữ liệu giá.</p>
        </div>
        <div className="lp-says">
          <div><h3>Những gì bạn nhận được</h3><ul>{SAYS.map((item) => <li key={item}>{item}</li>)}</ul></div>
          <div className="not"><h3>Những gì chúng tôi từ chối làm</h3><ul>{SAYS_NOT.map((item) => <li key={item}>{item}</li>)}</ul></div>
        </div>
      </section>

      <Tested />

      <Newcomers />

      <section id="cong-cu" data-scene="deep" className="lp-tools lp-rows">
        <h2>Đủ công cụ để đi trọn một chu trình phân tích</h2>
        <ul>{TOOLS.map(([name, text]) => <li key={name}><h3>{name}</h3><p>{text}</p></li>)}</ul>
        <p className="lp-note">Khi cần đào sâu hơn, bạn có thể tự mở khóa chế độ Nhà giao dịch trong phần Cài đặt để dùng thêm công cụ tính khối lượng theo mức chịu rủi ro, nhập dữ liệu CSV và thống kê hiệu suất nhật ký.</p>
      </section>

      <section id="hoi-dap" data-scene="sky" className="lp-paper lp-faq">
        <h2>Câu hỏi thường gặp</h2>
        {QUESTIONS.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}
      </section>

      <Sources />

      <section data-scene="deep" className="lp-end">
        <h2>Bớt đoán mò. Đo biên độ trước khi xuống tiền.</h2>
        <SignUp />
      </section>
    </main>

    <footer className="lp-foot">
      <p>{DISCLAIMER}</p>
      <nav aria-label="Pháp lý"><a href="/dieu-khoan">Điều khoản sử dụng</a><a href="/bao-mat">Thông báo bảo mật dữ liệu</a></nav>
    </footer>
    <div className="lp-grain" aria-hidden="true" />
    {children && <AuthDrawer>{children}</AuthDrawer>}
  </div>;
}
