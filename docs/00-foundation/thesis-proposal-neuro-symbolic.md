# Đề cương Khóa luận Tốt nghiệp & Bản thiết kế Kiến trúc — Pyneath

> [!IMPORTANT]
> Tài liệu này tổng hợp toàn bộ định hướng đề tài mới đã chốt nhằm giải quyết triệt để 3 lý do hội đồng từng từ chối (**thiếu tính mới**, **chiều sâu kỹ thuật/AI chỉ ở mức CRUD + gọi LLM**, và **thiếu phương pháp đánh giá định lượng**) trong quỹ thời gian **dưới 6 tuần** (lộ trình 5 tuần).

---

## 1. Định danh Đề tài & Tóm tắt Định vị

- **Tên sản phẩm:** **Pyneath** (giữ mascot **Marten 2D** làm gương mặt đại diện cho Supervisor Agent điều phối quy trình).
- **Nhóm người dùng mục tiêu:** **Người làm việc tri thức & tự học định hướng dự án (Self-Directed Knowledge Workers)**, bao gồm:
  1. **Sinh viên đại học:** Làm đồ án tốt nghiệp, nghiên cứu khoa học, ôn thi từ đề cương/giáo trình dài hạn.
  2. **Lập trình viên cá nhân & Freelancer:** Quản lý dự án phần mềm cá nhân, đọc tài liệu kỹ thuật/RFC, thực thi Deep Work theo Pomodoro và duy trì thói quen bền vững.

### 3 Phương án Tên đề tài Chính thức

1. **Phương án 1 (Khuyến nghị — Cân bằng AI Đa tác tử, Tối ưu hóa & Kỹ thuật Phần mềm):**
   - **Tiếng Việt:** *"Nghiên cứu và xây dựng hệ thống đa tác tử kết hợp tối ưu hóa ràng buộc và hiệu chỉnh thời gian thích ứng hỗ trợ quản lý dự án và năng suất làm việc tri thức"*
   - **Tiếng Anh:** *"A Neuro-Symbolic Multi-Agent System with Constraint-Based Adaptive Scheduling and Telemetry-Driven Time Calibration for Personal Knowledge Work"*
2. **Phương án 2 (Nhấn mạnh RAG & Lập kế hoạch Tự động):**
   - **Tiếng Việt:** *"Hệ thống trợ lý năng suất đa tác tử dựa trên đồ thị trạng thái, truy xuất tri thức lai và lập lịch thích ứng theo dữ liệu thực thi Pomodoro"*
   - **Tiếng Anh:** *"A State-Graph Multi-Agent Productivity System Integrating Hybrid RAG and Pomodoro-Driven Adaptive Scheduling"*
3. **Phương án 3 (Ngắn gọn, Hướng ứng dụng):**
   - **Tiếng Việt:** *"Xây dựng nền tảng quản lý công việc, thói quen và lập lịch thích ứng ứng dụng kiến trúc đa tác tử tự kiểm chứng"*
   - **Tiếng Anh:** *"Self-Verifying Multi-Agent Task, Habit, and Adaptive Time-Blocking Platform"*

---

## 2. Đặt vấn đề & Giải quyết Trực diện 3 Lý do Reject

### Hai nút thắt khoa học hành vi của người làm việc tri thức

1. **Ảo tưởng lập kế hoạch (Planning Fallacy):** Sinh viên và lập trình viên thường ước lượng thiếu từ 30%–60% thời gian thực tế cho các đầu việc nhận thức cao (đọc tài liệu kỹ thuật, debug, viết báo cáo). Kế hoạch ban đầu nhìn hợp lý nhưng sụp đổ ngay ngày đầu tiên.
2. **Sụp đổ dây chuyền khi vỡ lịch (Schedule Collapse):** Khi một đầu việc kéo dài hoặc có việc phát sinh, toàn bộ lịch thời gian phía sau bị xô lệch, dẫn tới trễ hạn dự án và đứt chuỗi thói quen (*Habit Streak*). Các ứng dụng ghi chép truyền thống chỉ hiển thị danh sách quá hạn màu đỏ mà không biết cách **tự động tính toán lại lịch khả thi**.

### Bảng đối chiếu trực diện 3 lý do hội đồng từ chối

| Lý do Reject trước đây | Giải pháp mới trong Pyneath | Bằng chứng bảo vệ trước hội đồng |
| --- | --- | --- |
| **1. Thiếu tính mới** (giống Todoist, TickTick, Forest) | Chuyển từ *liệt kê tính năng rời* sang **vòng kín Dự án → Task DAG → Lịch CP-SAT → Pomodoro Telemetry → Hiệu chỉnh Bayes → Tái lập lịch** | Todoist/TickTick mù trước file đề bài 20 trang và không có cơ chế tự học sai số ước lượng từ Pomodoro thật |
| **2. Thiếu chiều sâu AI/Kỹ thuật** (chỉ CRUD + gọi LLM) | Kiến trúc **Neuro-Symbolic Hybrid Multi-Agent** dùng **LangGraph State Graph**, **Google OR-Tools (`CP-SAT`)**, **Empirical Bayes Time Calibration**, và **Hybrid RAG (`pgvector` + FTS)** | Có công thức toán học, bài toán quy hoạch ràng buộc nguyên, vòng lặp tự sửa lỗi của Critic và Transactional Plan Diff có Undo |
| **3. Thiếu phương pháp đánh giá** | Thiết kế **thực nghiệm 3 tầng**: RAG & DAG Benchmark, **Ablation Simulation 14 ngày** (so 4 cấu hình), và Pilot Usability Study (8–12 người dùng, SUS & NASA-TLX) | Có số liệu đối chứng định lượng (`MAPE`, tỉ lệ vi phạm ràng buộc, tỉ lệ trễ hạn) chứ không chỉ demo giao diện |

### So sánh với các giải pháp hiện có

| Tiêu chí | Todoist / TickTick | Forest | Motion | Chatbot LLM Wrapper | **Pyneath (Đề xuất)** |
| --- | --- | --- | --- | --- | --- |
| Phân rã tài liệu PDF/DOCX thành Task DAG | Không | Không | Không | Trả text rời, không thành DAG | **Có (Hybrid RAG + DAG Validator)** |
| Học sai số ước lượng từ Pomodoro thật | Không | Không | Không (chỉ dùng ước lượng tĩnh) | Không | **Có (Empirical Bayes Calibration)** |
| Xếp lịch tối ưu & bảo vệ khung giờ Habit | Thủ công | Không | Heuristic thương mại | Hay xếp trùng giờ | **Có (OR-Tools `CP-SAT` + Hard Constraints)** |
| Vòng lặp tự kiểm chứng trước khi ghi DB | Không | Không | Không | Dễ ảo giác | **Có (`Critic` + `Plan Diff` + `Undo`)** |

---

## 3. Đóng góp Kỹ thuật & Mô hình Toán học / AI Cốt lõi

### 3.1. Kiến trúc Đa tác tử Đồ thị Trạng thái Tự sửa lỗi (Self-Correcting LangGraph State Graph)

Hệ thống không nối chuỗi các prompt rời rạc mà vận hành như một **đồ thị trạng thái hữu hạn có vòng lặp phản hồi (Bounded Self-Correcting Loop, tối đa $K = 3$ vòng)**. Mỗi tác tử gắn với công cụ tính toán hoặc truy xuất xác định:

```mermaid
flowchart TD
  U["Yêu cầu người dùng + Ngữ cảnh Project/Schedule"] --> S["Supervisor Router (Marten)"]
  S -->|"Cần phân rã tài liệu / việc mơ hồ"| D["RAG & Task DAG Decomposer"]
  S -->|"Chỉ cần xếp lại lịch / tối ưu tuần"| C["Bayesian Time & Energy Calibrator"]
  D -->|"Task DAG (G = V, E)"| C
  C -->|"Thời lượng hiệu chỉnh & Profile năng lượng E(h)"| O["CP-SAT Schedule Optimizer (OR-Tools)"]
  O -->|"Lịch đề xuất + Khoảng trống"| H["Habit & Focus Coach"]
  H -->|"Gói thay đổi + Chiến lược Pomodoro"| V["Deterministic & Semantic Critic Verifier"]
  V -->|"Vi phạm ràng buộc cứng / Chu trình / Lỗi logic (loop < 3)"| O
  V -->|"Chưa phủ hết yêu cầu tài liệu (loop < 3)"| D
  V -->|"Hợp lệ 100%"| P["VerifiedAgentChangeSet (Plan Diff + Execution Trace)"]
```

- **Tại sao không phải "4 cái prompt nối nhau"?**
  1. `Bayesian Time & Energy Calibrator` chạy hoàn toàn bằng công thức thống kê trên dữ liệu Pomodoro thật, không dùng LLM đoán mò thời gian.
  2. `CP-SAT Schedule Optimizer` giải bài toán tối ưu tổ hợp bằng bộ giải toán học Google OR-Tools; LLM chỉ cung cấp đầu vào chuẩn hóa và giải thích kết quả.
  3. `Deterministic & Semantic Critic Verifier` dùng kiểm chứng xác định (kiểm tra chu trình DAG bằng Topological Sort, kiểm tra không chồng lấn giờ, kiểm tra tổng tải nhận thức ngày) **trước** khi cho phép xuất `VerifiedAgentChangeSet`.

### 3.2. Mô hình Hiệu chỉnh Ước lượng Thời gian (Empirical Bayes Shrinkage Calibration)

Hệ thống phân loại mỗi đầu việc theo nhóm tải nhận thức $c \in \{\text{coding}, \text{reading}, \text{writing}, \text{deep\_work}, \text{admin}\}$. Từ lịch sử các phiên Pomodoro đã hoàn thành thuộc nhóm $c$, hệ thống tính tỉ số độ lệch thực tế của phiên thứ $j$:

$$r_{c,j} = \frac{a_{c,j}}{e_{c,j}}$$

trong đó $a_{c,j}$ là tổng thời gian tập trung thực tế và $e_{c,j}$ là thời lượng người dùng tự ước lượng ban đầu. Để giải quyết vấn đề **khởi động nguội (Cold-start)** khi người dùng mới có ít dữ liệu ($n_c$ nhỏ), hệ thống sử dụng ước lượng hậu nghiệm co rút (Empirical Bayes Shrinkage) kết hợp tiền nghiệm toàn cục $\mu_0$ với trọng số điều chuẩn $\tau_0 > 0$:

$$\hat{\mu}_c = \frac{n_c \bar{r}_c + \tau_0 \mu_0}{n_c + \tau_0}$$

Thời lượng dự kiến đưa vào bộ giải xếp lịch được tính có xét thêm **hệ số phạt gián đoạn** $\phi_{\text{int}}(c) = 1 + \alpha \cdot \bar{I}_c$ (với $\bar{I}_c$ là số lần gián đoạn trung bình mỗi phiên của nhóm $c$):

$$\hat{d}_i = \operatorname{clip}\!\left(\left\lceil e_i \cdot \hat{\mu}_{c(i)} \cdot \phi_{\text{int}}(c(i)) \right\rceil,\; d_{\min},\; d_{\max}\right)$$

Ngoài ra, hệ thống duy trì hồ sơ năng lượng theo từng giờ trong ngày $E(h) \in [0, 1]$ ($h \in \{0, \dots, 23\}$) dựa trên tỉ lệ hoàn thành phiên Pomodoro không bị bỏ dở tại khung giờ $h$, giúp bộ giải ưu tiên đặt việc có tải nhận thức cao vào giờ hiệu suất cao của chính người dùng.

### 3.3. Bộ giải Tối ưu hóa Xếp lịch & Tái lập lịch trên Google OR-Tools (`CP-SAT`)

Cho tập công việc $i \in \mathcal{V}$ trên đồ thị phụ thuộc không chu trình **Task DAG** $G = (\mathcal{V}, \mathcal{E})$, mỗi công việc có thời lượng hiệu chỉnh $\hat{d}_i$, hạn chót $\text{deadline}_i$, độ ưu tiên $w_i$ và tải nhận thức $\text{cog}_i \in \{1, 2, 3\}$. Bộ giải tạo các biến khoảng `IntervalVar` $(\text{start}_i, \hat{d}_i, \text{end}_i)$ thỏa mãn đồng thời các **ràng buộc cứng (Hard Constraints)**:

1. **Không chồng lấn (`NoOverlap`):** Toàn bộ khối công việc mới, lịch bận cố định và **khung giờ bảo vệ của thói quen (`Protected Habit Slots`)** không được giao nhau trên trục thời gian.
2. **Thứ tự phụ thuộc DAG:** $\text{end}_u \le \text{start}_v, \;\forall (u, v) \in \mathcal{E}$.
3. **Giới hạn tải nhận thức theo ngày:** $\sum_{i \in \text{Day}(d)} \text{cog}_i \le L_{\max}$ nhằm ngăn lịch dồn quá tải gây kiệt sức.

**Hàm mục tiêu đa tiêu chí (Multi-objective Cost Function):** Tối thiểu hóa đồng thời mức trễ hạn $T_i = \max(0, \text{end}_i - \text{deadline}_i)$, độ xáo trộn so với lịch đã chốt trước đó khi tái lập lịch, và tối đa hóa độ khớp giữa công việc nặng nhận thức với khung giờ năng lượng cao $E(t)$:

$$\min \; \sum_{i \in \mathcal{V}} w_i T_i \;+\; \lambda_{\text{shift}} \sum_{i \in \mathcal{V}_{\text{existing}}} |\text{start}_i - \text{start}_i^{\text{prev}}| \;-\; \lambda_{\text{energy}} \sum_{i \in \mathcal{V}} \text{cog}_i \cdot E(\text{hour}(\text{start}_i))$$

### 3.4. Hybrid RAG theo Dự án (`pgvector` + PostgreSQL FTS + RRF)

Tài liệu đặc tả, đề cương hoặc giáo trình (`PDF`, `DOCX`, `DOC`, `MD`, `TXT`) được gắn vào từng `Project`, chia đoạn có gối đầu (*overlap chunking*) và lập chỉ mục kép trên PostgreSQL:
- **Tìm kiếm ngữ nghĩa (Dense):** Độ tương đồng cosine trên `pgvector` (`HNSW` index, 1536 chiều).
- **Tìm kiếm từ khóa (Sparse):** PostgreSQL Full-Text Search (`GIN` index trên `tsvector`).
- **Hợp nhất thứ hạng (Reciprocal Rank Fusion — RRF, $k = 60$):**

$$\text{RRF}(d) = \sum_{m \in \{\text{vec},\, \text{fts}\}} \frac{1}{k + \operatorname{rank}_m(d)}$$

Mọi truy vấn bắt buộc lọc cứng theo `account_id` và `project_id` để đảm bảo cô lập dữ liệu tuyệt đối.

---

## 4. Kiến trúc Phần mềm Lai, Mô hình Dữ liệu & Trải nghiệm Giao diện

### 4.1. Kiến trúc Microservice Lai (`NestJS` + `Python FastAPI`)

```mermaid
flowchart LR
  WEB["apps/web (React 19 + Workspace 2D + Marten 2D)"] -->|"HTTPS + Cookie Auth + CSRF"| API["apps/api (NestJS: Auth, CRUD, Socket.IO, Plan Diff TX)"]
  API -->|"Drizzle ORM / Transaction"| DB["PostgreSQL 17 + pgvector"]
  API -->|"Internal REST / SSE + Shared Secret (Zod <-> Pydantic)"| PY["services/agent-service (Python FastAPI)"]
  PY -->|"LangGraph State Graph"| LG["Decomposer / Coach / Critic"]
  PY -->|"Mathematical Solver"| OR["OR-Tools CP-SAT + Bayesian Calibrator"]
  PY -->|"Embedding & LLM Inference"| LLM["OpenRouter / OpenAI / Local Model"]
```

- **Phân tách trách nhiệm rõ ràng:**
  - `apps/api` (**NestJS**) nắm giữ toàn bộ cổng bảo mật (Session Cookie, CSRF, cô lập `accountId`), truy cập PostgreSQL/`pgvector`, WebSocket Realtime cho nhóm phụ Co-working, và quản lý **Transaction Approve / Undo** cho `AgentChangeSet`.
  - `services/agent-service` (**Python FastAPI**) là động cơ trí tuệ phi trạng thái lưu trữ, không ghi thẳng vào DB để tránh phá vỡ tính toàn vẹn giao dịch; nó nhận snapshot ngữ cảnh từ NestJS, chạy `LangGraph` + `OR-Tools CP-SAT` + `Bayesian Calibrator`, rồi phát luồng **Execution Trace** về giao diện và trả gói `VerifiedAgentChangeSet` đã kiểm chứng hợp lệ theo hợp đồng **Pydantic ↔ Zod**.

### 4.2. Thiết kế Bảng Dữ liệu Mở rộng

- `projects`: Quản lý dự án/môn học (`title`, `goal`, `deadline`, `status`), gắn trực tiếp với `rag_documents`.
- `tasks` & `task_dependencies`: Nâng cấp từ `planner_items` thành các nút trên DAG (`project_id`, `category`, `cognitive_load`, `estimated_minutes`, `calibrated_minutes`, `deadline`, `status`) và bảng cạnh phụ thuộc `(task_id, depends_on_task_id)`.
- `schedule_blocks`: Khối thời gian cụ thể trên lịch (`task_id`, `start_at`, `end_at`, `source: 'manual' | 'cpsat'`, `locked`).
- `pomodoro_sessions`: Mở rộng từ `focus_sessions` (`task_id`, `planned_minutes`, `actual_focus_seconds`, `interruption_count`, `handover_note` thay thế cho khái niệm Open Seed cũ).
- `habits` & `habit_slots`: Hỗ trợ khung giờ bảo vệ (`preferred_start_time`, `duration_minutes`, `rigidity: 'hard' | 'soft'`) để `CP-SAT` tránh xếp chồng giờ.
- `agent_changesets`: Lưu `before_snapshot` (JSONB), `after_plan` (JSONB), `trace_json` (Execution Trace từng node trong LangGraph), `status: 'pending' | 'applied' | 'undone'` để hỗ trợ **Duyệt 1 chạm & Hoàn tác (Undo) an toàn**.

### 4.3. Tổ chức 6 Không gian Giao diện & Tái định vị Tài sản Cũ

Giao diện 2D tinh gọn theo phong cách Linear/Motion (2 container lồng nhau: khung ngoài xanh chủ đề Pyneath, khung trong theo theme Sáng/Tối hệ thống) gồm **6 mục chức năng chính** trên Sidebar:

1. **Today & Pomodoro Hub:** Danh sách việc hôm nay, đồng hồ Pomodoro gắn trực tiếp với từng Task, ghi nhận số lần gián đoạn và *Context Handover Note* cuối phiên.
2. **Projects & Task DAG:** Quản lý dự án theo List/Kanban + sơ đồ phụ thuộc trước-sau + Kho tài liệu RAG (`PDF`, `DOCX`, `DOC`, `MD`, `TXT`) gắn riêng cho từng dự án.
3. **Time-block Calendar:** Lịch Ngày/Tuần hiển thị Task blocks, Khung giờ bảo vệ của Habit, và chế độ **Xem trước Plan Diff (Trước / Sau)** khi Agent đề xuất xếp/dời lịch.
4. **Habit Tracker:** Theo dõi thói quen, chuỗi streak, khung giờ ưu tiên (`hard` / `soft`) và lịch sử check-in.
5. **Multi-Agent Studio:** Khung chat phân tích với Mascot Marten 2D, hiển thị **Sơ đồ Execution Trace** theo thời gian thực (từng Agent đang chạy, số vòng Critic tự sửa) kèm nút **Approve 1 chạm / Undo**.
6. **Calibration Analytics:** Biểu đồ sai số ước lượng (`Estimated` vs `Calibrated` vs `Actual`), hồ sơ năng lượng theo giờ $E(h)$, mức độ hoàn thành kế hoạch; kèm nhóm phụ **Co-working & Cam kết nhóm** (tái định vị từ `Camp & Pact`, giữ nguyên điểm cộng kỹ thuật Realtime Socket.IO).

> [!NOTE]
> Phần `Kỷ niệm (Memory)` của đề tài cũ sẽ được ẩn khỏi Sidebar để giữ 100% tính nhất quán cho ứng dụng quản lý năng suất làm việc tri thức; khái niệm `Open Seed` được tích hợp thành `Context Handover Note` cuối mỗi phiên Pomodoro.

---

## 5. Phương pháp Đánh giá & Thực nghiệm Khoa học 3 Tầng

Để chứng minh hiệu quả bằng số liệu thực nghiệm trước hội đồng, phần đánh giá được chia làm **3 tầng rõ ràng**:

### Tầng 1 — RAG & Task DAG Decomposition Benchmark
- **Dữ liệu kiểm thử:** Xây dựng bộ 30–40 tài liệu đề cương đồ án, đặc tả hệ thống và bài tập lớn tiếng Việt (`PDF`, `DOCX`, `MD`), kèm nhãn chuẩn về các phần việc cốt lõi và thứ tự phụ thuộc.
- **Chỉ số đo:** `Recall@5`, `MRR` (Mean Reciprocal Rank) cho Hybrid Search so với chỉ Vector hoặc chỉ FTS; `DAG Validity Rate` (% đầu ra không chứa chu trình và đúng schema); `Requirement Coverage` (% đầu mục trong tài liệu được phủ thành Task).

### Tầng 2 — Multi-Agent & Scheduling Ablation Simulation (Tự động hóa 100% bằng Python)
- **Kịch bản mô phỏng:** Giả lập chuỗi **14 ngày làm việc** của các persona người dùng khác nhau (người hay ước lượng thiếu 40%, người hay bị gián đoạn giữa chừng, người có nhiều deadline chồng chéo), chạy đối chứng trên **4 cấu hình**:
  1. `B1: Static Manual / Greedy` — Xếp tuần tự theo thời lượng tự ước lượng, không hiệu chỉnh.
  2. `B2: Single-Prompt LLM` — Một lời gọi LLM duy nhất thực hiện cả chia việc và xếp lịch (đại diện cho các app wrapper).
  3. `B3: Multi-Agent w/o CP-SAT & Calibration` — Đa tác tử thuần LLM, tắt bộ giải OR-Tools và mô hình Bayes.
  4. `Pyneath (Full System)` — LangGraph + Empirical Bayes Calibration + Google OR-Tools `CP-SAT` + Critic Self-Correction Loop.
- **Chỉ số đo định lượng:**
  - `Constraint Violation Rate (%)`: Tỉ lệ lịch sinh ra bị trùng giờ, vi phạm Habit hoặc ngược thứ tự DAG (kỳ vọng Pyneath đạt $0\%$).
  - `Time Estimation MAPE (%)`: Sai số phần trăm tuyệt đối trung bình giữa thời gian dự kiến và thực tế trước/sau hiệu chỉnh Bayes.
  - `Deadline Miss Rate (%)`: Tỉ lệ đầu việc trễ hạn.
  - `Schedule Stability`: Mức độ giữ ổn định lịch cũ khi có biến cố phải Re-plan.
  - `Latency & Token Cost`: Thời gian phản hồi trung bình và chi phí token mỗi lượt lập kế hoạch.

### Tầng 3 — Thử nghiệm Người dùng Ngắn hạn (Pilot Usability Study)
- **Đối tượng & Thời gian:** 8–12 người dùng thực tế (sinh viên năm cuối & lập trình viên) sử dụng theo kịch bản chuẩn hóa (tải tài liệu dự án -> nhờ Agent tạo DAG & xếp lịch -> chạy ít nhất 4–6 phiên Pomodoro -> kiểm tra Re-plan khi có việc trễ) trong 5–7 ngày.
- **Chỉ số đo:** `Plan Acceptance Rate` (% gói Plan Diff được người dùng bấm Approve), thời gian lập kế hoạch tiết kiệm được, bảng hỏi chuẩn quốc tế **SUS (System Usability Scale, mục tiêu $\ge 75$)** và **NASA-TLX** (đánh giá mức giảm tải nhận thức khi lập kế hoạch).

---

## 6. Đề cương Chi tiết Quyển Khóa luận Tốt nghiệp (5 Chương)

- **Chương 1: Tổng quan & Đặt vấn đề**
  - 1.1. Bối cảnh và bài toán quản lý thời gian của người làm việc tri thức (Planning Fallacy & Schedule Collapse).
  - 1.2. Khảo sát và đánh giá hạn chế các hệ thống hiện có (Todoist, TickTick, Forest, Motion, LLM Chatbots).
  - 1.3. Mục tiêu, phạm vi và đóng góp chính của đề tài.
- **Chương 2: Cơ sở Lý thuyết & Công nghệ Liên quan**
  - 2.1. Kiến trúc hệ đa tác tử dựa trên đồ thị trạng thái (LangGraph & Self-Correction).
  - 2.2. Truy xuất tăng cường tạo sinh lai (Hybrid RAG: `pgvector`, Full-Text Search, RRF).
  - 2.3. Quy hoạch ràng buộc nguyên với Google OR-Tools (`CP-SAT`).
  - 2.4. Phương pháp ước lượng hậu nghiệm co rút (Empirical Bayes Shrinkage) cho hiệu chỉnh thời gian.
- **Chương 3: Phân tích, Thiết kế Hệ thống & Mô hình Thuật toán**
  - 3.1. Kiến trúc tổng thể lai `NestJS` – `Python FastAPI` – `PostgreSQL/pgvector`.
  - 3.2. Mô hình dữ liệu (`Project`, `Task DAG`, `Pomodoro Telemetry`, `Habit Slots`, `AgentChangeSet`).
  - 3.3. Thiết kế luồng thực thi các tác tử trong LangGraph và bộ kiểm chứng `Critic`.
  - 3.4. Xây dựng mô hình toán học cho `CP-SAT Solver` và `Bayesian Time Calibrator`.
  - 3.5. Cơ chế an toàn giao dịch: `Transactional Plan Diff`, `Execution Trace` và `Undo`.
- **Chương 4: Cài đặt & Triển khai Ứng dụng Pyneath**
  - 4.1. Môi trường triển khai, CI/CD (`GitHub Actions`, `Docker`, `pgvector`) và bảo mật phiên.
  - 4.2. Cài đặt Backend NestJS (`Planner`, `Habits`, `RAG`, `Pomodoro`, `Agent Gateway`).
  - 4.3. Cài đặt `services/agent-service` (FastAPI, LangGraph, OR-Tools, Bayesian Calibrator).
  - 4.4. Giao diện người dùng 6 không gian làm việc & Mascot Marten 2D.
- **Chương 5: Thực nghiệm, Đánh giá Kết quả & Kết luận**
  - 5.1. Thiết kế thực nghiệm 3 tầng và bộ dữ liệu đánh giá.
  - 5.2. Kết quả Benchmark Hybrid RAG & Task DAG Decomposition.
  - 5.3. Kết quả Ablation Simulation 14 ngày (so sánh 4 cấu hình).
  - 5.4. Kết quả Pilot Usability Study (SUS, NASA-TLX, Plan Acceptance Rate).
  - 5.5. Thảo luận hạn chế, hướng phát triển tương lai và kết luận.

---

## 7. Lộ trình Thi công Thần tốc 5 Tuần (Tận dụng ~60% Codebase Sẵn có)

| Tuần | Mục tiêu chính | Tái sử dụng từ repo hiện có | Phần xây dựng mới | Kết quả nghiệm thu cuối tuần |
| --- | --- | --- | --- | --- |
| **Tuần 1** | **Nền tảng Dữ liệu & Python Agent Service Skeleton** | Auth/CSRF, `pgvector` RAG, `Planner`, `Habits`, `Focus`, CI/CD | Migration `0009` (`projects`, `tasks`, `task_dependencies`, `schedule_blocks`, `habit_slots`, `agent_changesets`); dựng `services/agent-service` FastAPI + hợp đồng Zod ↔ Pydantic | DB chạy sạch, API CRUD Project/Task DAG hoạt động, NestJS gọi được FastAPI healthcheck |
| **Tuần 2** | **Động cơ Toán học: Bayesian Calibrator & OR-Tools `CP-SAT`** | Dữ liệu phiên Focus / Study Steps & Habit logs | Cài đặt `BayesianCalibrator` (Shrinkage + $E(h)$) và `CpSatScheduleSolver` (`NoOverlap`, DAG order, Protected Habit Slots, Re-plan penalty) + unit tests | Chạy thành công bộ solver với bài toán mẫu nhiều ràng buộc, không trùng lịch, hỗ trợ Re-plan |
| **Tuần 3** | **LangGraph Multi-Agent & Transactional Plan Diff** | Khung Hybrid RAG & parser `PDF/DOCX/DOC/MD/TXT` | Cài đặt 5 node LangGraph + vòng lặp `Critic` ($K \le 3$); stream Execution Trace SSE; endpoint `Approve / Undo AgentChangeSet` trong NestJS | Người dùng gửi đề bài/yêu cầu → xem trace từng agent → duyệt Plan Diff ghi vào DB hoặc Undo trong 1 chạm |
| **Tuần 4** | **Hoàn thiện 6 Không gian UI & Chạy Thực nghiệm Tầng 1–2** | Layout 2 container, Marten 2D, `PlannerView`, `HabitsView`, `AssistantChatView` | Hoàn thiện UI 6 mục (Projects DAG, Calendar + Diff preview, Agent Studio + Trace, Calibration Analytics); ẩn `Memory`, gom `Camp/Pact` thành Co-working; chạy xong RAG Benchmark & **Ablation Simulation 14 ngày** | Giao diện hoàn chỉnh demo end-to-end; có đủ bảng số liệu đối chứng 4 cấu hình (`B1`, `B2`, `B3`, `Pyneath`) |
| **Tuần 5** | **Pilot Study, Viết Quyển Báo cáo & Diễn tập Bảo vệ** | Toàn bộ hệ thống & CI/CD | Chạy Pilot 8–12 người dùng trong 5–7 ngày, tổng hợp SUS / NASA-TLX; hoàn thiện 5 chương khóa luận & slide bảo vệ | Nộp bản khóa luận hoàn chỉnh cùng video demo & kho mã nguồn đạt chuẩn CI |
