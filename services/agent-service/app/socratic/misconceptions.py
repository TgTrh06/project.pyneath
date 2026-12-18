from __future__ import annotations

import re
from dataclasses import dataclass

import sympy as sp

from .models import MisconceptionTag, SocraticLanguage
from .sympy_helpers import (
    are_expressions_equivalent,
    normalize_latex_math,
    split_solution_roots,
    try_parse_sympy,
)


@dataclass(frozen=True)
class MisconceptionSpec:
    tag: MisconceptionTag
    patterns: tuple[str, ...]
    concept_hints: tuple[str, ...] = ()


MISCONCEPTION_SPECS: tuple[MisconceptionSpec, ...] = (
    MisconceptionSpec(
        tag=MisconceptionTag(
            code="EEDI-01",
            domain="algebra",
            titleVi="Phân phối lũy thừa qua phép cộng (Freshman's Dream)",
            titleEn="Distributing Exponent Over Addition (Freshman's Dream)",
            remediationPromptVi="Hãy nhớ $(a+b)^2 = (a+b)(a+b)$. Khi khai triển đầy đủ từng hạng tử, còn số hạng chéo $2ab$ ở đâu?",
            remediationPromptEn="Remember $(a+b)^2 = (a+b)(a+b)$. When you multiply every term out, what happens to the cross term $2ab$?",
            severity="high",
        ),
        patterns=(
            r"\(\s*[a-z]\s*[+\-]\s*\d+\s*\)\s*\^?\s*2\s*=\s*[a-z]\s*\^?\s*2\s*[+\-]\s*\d+",
            r"\(\s*a\s*\+\s*b\s*\)\s*\^?\s*2\s*=\s*a\^?2\s*\+\s*b\^?2",
            r"bình phương tổng.*a\^2\s*\+\s*b\^2",
        ),
        concept_hints=("alg_quadratics", "func_domain_range"),
    ),
    MisconceptionSpec(
        tag=MisconceptionTag(
            code="EEDI-02",
            domain="algebra",
            titleVi="Lỗi đổi dấu khi chuyển vế phương trình",
            titleEn="Sign Flip Error When Transposing Terms",
            remediationPromptVi="Khi chuyển một hạng tử qua dấu $=$, bản chất là cộng hoặc trừ cả hai vế với cùng đại lượng (quy tắc $a + x = b \\iff x = b - a$). Dấu của hạng tử được chuyển phải đổi thế nào?",
            remediationPromptEn="Moving a term across $=$ means subtracting or adding the same quantity on both sides ($a + x = b \\iff x = b - a$). How must that term's sign change?",
            severity="high",
        ),
        patterns=(
            r"chuyển\s*(?:vế|hạng\s*tử).*(giữ nguyên dấu|quên đổi dấu|cộng thêm|thành\s+\$?[^$\n]+)",
            r"(?:3x\s*\+\s*2x\s*=\s*7\s*-\s*5|2x\s*\+\s*3x\s*=\s*5\s*-\s*3)",
            r"transpose.*keep.*sign",
            r"forgot to flip sign",
        ),
        concept_hints=("alg_linear_eq", "alg_quadratics"),
    ),
    MisconceptionSpec(
        tag=MisconceptionTag(
            code="EEDI-03",
            domain="algebra",
            titleVi="Quên đổi chiều bất phương trình khi nhân/chia số âm",
            titleEn="Inequality Direction Not Reversed Under Negative Scaling",
            remediationPromptVi="Thử thay một giá trị cụ thể vào hai vế khi nhân hoặc chia cho số âm (ví dụ $-2 < 4$, chia cho $-2$). Chiều của dấu bất đẳng thức phải thay đổi ra sao?",
            remediationPromptEn="Test a concrete number when multiplying or dividing both sides by a negative (e.g., $-2 < 4$, divide by $-2$). What happens to the inequality direction?",
            severity="high",
        ),
        patterns=(
            r"-\s*\d*\s*x\s*[<>]=?.*=>\s*x\s*[<>]=?",
            r"chia.*số âm.*giữ nguyên chiều",
            r"divide.*negative.*same direction",
        ),
        concept_hints=("alg_inequalities",),
    ),
    MisconceptionSpec(
        tag=MisconceptionTag(
            code="EEDI-04",
            domain="algebra",
            titleVi="Rút gọn sai hạng tử qua phép cộng ở tử/mẫu phân thức",
            titleEn="Canceling Terms Across Fraction Addition",
            remediationPromptVi="Ta chỉ rút gọn được nhân tử chung của cả tử và mẫu, không thể gạch bỏ một số hạng trong phép cộng $\\frac{a+b}{a}$. Hãy thử thay $a=2, b=4$ để kiểm chứng.",
            remediationPromptEn="You can only cancel common factors of the entire numerator and denominator, not individual summands in $\\frac{a+b}{a}$. Try plugging in $a=2, b=4$.",
            severity="high",
        ),
        patterns=(
            r"\(\s*[a-z0-9]+\s*\+\s*[a-z0-9]+\s*\)\s*/\s*[a-z0-9]+\s*=\s*[a-z0-9]+",
            r"rút gọn.*tử.*mẫu.*phép cộng",
            r"cancel.*across.*addition",
        ),
        concept_hints=("alg_linear_eq", "calc_limits", "func_domain_range"),
    ),
    MisconceptionSpec(
        tag=MisconceptionTag(
            code="EEDI-05",
            domain="algebra",
            titleVi="Thiếu mẫu số $2a$ hoặc sai biệt thức $\\Delta$ trong công thức nghiệm",
            titleEn="Quadratic Formula Discriminant or 2a Denominator Omission",
            remediationPromptVi="Kiểm tra lại công thức nghiệm phương trình bậc hai $ax^2+bx+c=0$: toàn bộ $-b \\pm \\sqrt{b^2-4ac}$ đều chia cho mấy, và dấu dưới căn là gì?",
            remediationPromptEn="Double-check the quadratic formula for $ax^2+bx+c=0$: is the entire numerator $-b \\pm \\sqrt{b^2-4ac}$ divided by $2a$, and what is the sign inside the radical?",
            severity="medium",
        ),
        patterns=(
            r"b\^?2\s*\+\s*4ac",
            r"-\s*b\s*[±\\pm+\-]+\s*sqrt.*\/\s*a\b",
            r"quên\s*2a|forgot\s*2a|divided by a instead of 2a",
            r"delta\s*=\s*b\^?2\s*\+\s*4ac",
        ),
        concept_hints=("alg_quadratics",),
    ),
    MisconceptionSpec(
        tag=MisconceptionTag(
            code="EEDI-06",
            domain="algebra",
            titleVi="Thiếu nghiệm âm ($\\pm$) khi lấy căn bậc hai $x^2 = k$",
            titleEn="Missing Negative Root (±) When Taking Square Root",
            remediationPromptVi="Nếu $x^2 = k$ với $k > 0$, ngoài giá trị dương $\\sqrt{k}$, liệu bình phương một số âm có cho cùng kết quả $k$ không?",
            remediationPromptEn="If $x^2 = k$ ($k > 0$), besides the positive root $\\sqrt{k}$, does squaring a negative number also give $k$?",
            severity="medium",
        ),
        patterns=(
            r"x\^?2\s*=\s*\d+.*x\s*=\s*\d+(?!.*[-±\\pm])",
            r"chỉ có nghiệm dương|only positive root|forgot\s*(plus or minus|±|\\pm|negative root)",
        ),
        concept_hints=("alg_quadratics", "alg_inequalities"),
    ),
    MisconceptionSpec(
        tag=MisconceptionTag(
            code="EEDI-07",
            domain="calculus",
            titleVi="Lỗi quy tắc lũy thừa (không giảm số mũ hoặc sai hệ số)",
            titleEn="Power Rule Exponent Not Decremented or Coefficient Error",
            remediationPromptVi="Với quy tắc lũy thừa $\\frac{d}{dx}(x^n) = n x^{n-1}$, ta cần thực hiện cả hai bước: nhân hệ số $n$ xuống trước và giảm số mũ đi $1$. Hãy kiểm tra lại hai bước đó.",
            remediationPromptEn="For the power rule $\\frac{d}{dx}(x^n) = n x^{n-1}$, you both bring the exponent $n$ down as a factor and subtract $1$ from the exponent. Check both steps.",
            severity="medium",
        ),
        patterns=(
            r"d/dx.*x\^?(\d+)\s*=\s*\1x\^?\1",
            r"đạo hàm.*giữ nguyên số mũ|quên giảm bậc",
            r"power rule.*exponent not decremented",
        ),
        concept_hints=("calc_derivatives_basic",),
    ),
    MisconceptionSpec(
        tag=MisconceptionTag(
            code="EEDI-08",
            domain="calculus",
            titleVi="Quên nhân đạo hàm lớp trong trong Quy tắc Dây chuyền",
            titleEn="Omitting Inner Derivative in Chain Rule",
            remediationPromptVi="Đây là hàm hợp $f(g(x))$. Sau khi lấy đạo hàm hàm ngoài $f'(g(x))$, ta còn thiếu nhân tử đạo hàm của hàm lõi $g'(x)$ nào?",
            remediationPromptEn="This is a composite function $f(g(x))$. After differentiating the outer layer $f'(g(x))$, which inner derivative factor $g'(x)$ is still missing?",
            severity="high",
        ),
        patterns=(
            r"chain rule.*(forgot|omit|missing).*inner",
            r"quên đạo hàm.*hàm (trong|lõi|hợp)",
            r"\(\s*sin\s*\(\s*\d+\s*x\s*\)\s*\)'?\s*=\s*cos\s*\(\s*\d+\s*x\s*\)",
            r"(?:sin|cos)\s*\([^)]*x\^2[^)]*\).*(?:f'|y'|đạo hàm)\s*(?:\([^)]+\))?\s*=\s*-?\s*(?:cos|sin)\s*\([^)]*x\^2[^)]*\)",
            r"e\^(\(\s*\d+x\s*\)|\d+x)'?\s*=\s*e\^(\(\s*\d+x\s*\)|\d+x)",
        ),
        concept_hints=("calc_chain_rule",),
    ),
    MisconceptionSpec(
        tag=MisconceptionTag(
            code="EEDI-09",
            domain="calculus",
            titleVi="Nhầm đạo hàm của tích bằng tích các đạo hàm $(fg)' = f'g'$",
            titleEn="Treating Product Derivative as Product of Derivatives",
            remediationPromptVi="Đạo hàm của tích hai hàm số không bằng tích hai đạo hàm. Hãy thử kiểm tra với $f(x)=x, g(x)=x$: $(x^2)' = 2x$ trong khi $f'g' = 1\\cdot 1 = 1$. Công thức đúng phải kết hợp thế nào?",
            remediationPromptEn="The derivative of a product is not $f'g'$. Test $f(x)=x, g(x)=x$: $(x^2)' = 2x$ whereas $f'g' = 1$. How does the Leibniz product rule combine $f, g, f', g'$?",
            severity="high",
        ),
        patterns=(
            r"\(\s*f\s*\*?\s*g\s*\)'\s*=\s*f'\s*\*?\s*g'",
            r"đạo hàm.*tích.*bằng tích.*đạo hàm",
            r"product rule.*f'\s*\*?\s*g'",
        ),
        concept_hints=("calc_derivatives_basic", "calc_chain_rule"),
    ),
    MisconceptionSpec(
        tag=MisconceptionTag(
            code="EEDI-10",
            domain="calculus",
            titleVi="Nhầm dạng vô định $0/0$ bằng $0$ hoặc $1$",
            titleEn="Indeterminate Form 0/0 Assumed Equal to 0 or 1",
            remediationPromptVi="Dạng $0/0$ khi thay trực tiếp là dạng vô định, chưa cho biết giá trị giới hạn thực sự. Hãy phân tích nhân tử ở tử và mẫu để khử thừa số gây triệt tiêu.",
            remediationPromptEn="Substituting directly and getting $0/0$ is an indeterminate form, not $0$ or $1$. How can you factor and cancel the vanishing term first?",
            severity="high",
        ),
        patterns=(
            r"0\s*/\s*0\s*=\s*[01]",
            r"vô định.*bằng\s*[01]|tử bằng 0 nên giới hạn bằng 0",
            r"0/0 equals (0|1)|indeterminate.*(is|equals)\s*(0|1)",
        ),
        concept_hints=("calc_limits",),
    ),
    MisconceptionSpec(
        tag=MisconceptionTag(
            code="EEDI-11",
            domain="calculus",
            titleVi="Quên hằng số $+C$ hoặc thiếu vi phân $du$ khi đổi biến",
            titleEn="Omitting +C or du Jacobian Factor in u-Substitution",
            remediationPromptVi="Khi tìm nguyên hàm hoặc đổi biến $u = g(x)$, đừng quên kiểm tra hai yếu tố: hệ số vi phân $du = g'(x)\\,dx$ và hằng số tích phân $+C$ cho họ nguyên hàm.",
            remediationPromptEn="When finding an antiderivative or substituting $u = g(x)$, check two essentials: the differential factor $du = g'(x)\\,dx$ and the constant $+C$.",
            severity="medium",
        ),
        patterns=(
            r"quên\s*\+?\s*c\b|thiếu\s*du|quên đổi vi phân",
            r"forgot\s*\+?\s*c\b|missing\s*du|forgot\s*du",
        ),
        concept_hints=("calc_integration_sub", "calc_ode_first_order"),
    ),
    MisconceptionSpec(
        tag=MisconceptionTag(
            code="EEDI-12",
            domain="calculus",
            titleVi="Sai dấu trong công thức tích phân từng phần ($uv + \\int v\\,du$)",
            titleEn="Integration by Parts Sign Flip (uv + ∫v du)",
            remediationPromptVi="Từ quy tắc tích $(uv)' = u'v + uv'$, khi lấy nguyên hàm hai vế và chuyển vế sang, dấu trước $\\int v\\,du$ là cộng hay trừ?",
            remediationPromptEn="Starting from $(uv)' = u'v + uv'$, when you integrate and isolate $\\int u\\,dv$, is the sign before $\\int v\\,du$ plus or minus?",
            severity="medium",
        ),
        patterns=(
            r"u\s*\*?\s*v\s*\+\s*(?:int|∫)\s*v\s*\*?\s*du",
            r"từng phần.*cộng.*v\s*du|uv\s*\+\s*∫v\s*du",
            r"by parts.*uv\s*\+\s*(?:int|∫)",
        ),
        concept_hints=("calc_integration_parts",),
    ),
    MisconceptionSpec(
        tag=MisconceptionTag(
            code="EEDI-13",
            domain="linear_algebra",
            titleVi="Cộng hai đường chéo thay vì trừ khi tính định thức $2\\times 2$ ($ad + bc$)",
            titleEn="2x2 Determinant Added Instead of Subtracted (ad + bc)",
            remediationPromptVi="Với ma trận $2\\times 2$, định thức đo diện tích có hướng: tích đường chéo chính $ad$ và đường chéo phụ $bc$ được kết hợp bằng phép cộng hay phép trừ?",
            remediationPromptEn="For a $2\\times 2$ matrix, the determinant measures signed area: do we add or subtract the anti-diagonal product $bc$ from $ad$?",
            severity="medium",
        ),
        patterns=(
            r"det\s*=?\s*a\s*\*?\s*d\s*\+\s*b\s*\*?\s*c",
            r"định thức.*ad\s*\+\s*bc",
            r"determinant.*ad\s*\+\s*bc",
        ),
        concept_hints=("linalg_matrices_det", "linalg_eigen"),
    ),
    MisconceptionSpec(
        tag=MisconceptionTag(
            code="EEDI-14",
            domain="linear_algebra",
            titleVi="Nhầm nhân ma trận có tính giao hoán ($AB = BA$) hoặc nhân từng phần tử",
            titleEn="Treating Matrix Multiplication as Commutative or Element-Wise",
            remediationPromptVi="Phép nhân ma trận là hợp thành của hai biến đổi tuyến tính theo hàng $\\times$ cột, nói chung $AB \\neq BA$ và không nhân từng vị trí tương ứng như phép cộng.",
            remediationPromptEn="Matrix multiplication composes linear maps via row-by-column dot products; in general $AB \\neq BA$ and it is not element-wise multiplication.",
            severity="high",
        ),
        patterns=(
            r"A\s*\*?\s*B\s*=\s*B\s*\*?\s*A",
            r"nhân từng phần tử|element-?wise|giao hoán ma trận",
            r"matrix multiplication is commutative",
        ),
        concept_hints=("linalg_matrices_det",),
    ),
    MisconceptionSpec(
        tag=MisconceptionTag(
            code="EEDI-15",
            domain="probability",
            titleVi="Đánh đồng xác suất có điều kiện $P(A|B) = P(B|A)$",
            titleEn="Inverse Conditional Fallacy: Confusing P(A|B) with P(B|A)",
            remediationPromptVi="Không gian mẫu thu hẹp sau dấu `|` khác nhau giữa $P(A|B)$ (biết $B$ xảy ra) và $P(B|A)$ (biết $A$ xảy ra). Ta dùng định lý Bayes thế nào để liên hệ hai đại lượng này?",
            remediationPromptEn="The conditioning event after `|` sets different denominators for $P(A|B)$ vs $P(B|A)$. How does Bayes' theorem relate them?",
            severity="high",
        ),
        patterns=(
            r"P\(\s*A\s*\|\s*B\s*\)\s*=\s*P\(\s*B\s*\|\s*A\s*\)",
            r"P\(A\|B\).*bằng.*P\(B\|A\)|đảo ngược điều kiện",
            r"inverse conditional|same as P\(B\|A\)",
        ),
        concept_hints=("prob_counting_bayes",),
    ),
    MisconceptionSpec(
        tag=MisconceptionTag(
            code="EEDI-16",
            domain="probability",
            titleVi="Nhầm phương sai tuyến tính bậc 1 ($\\text{Var}(aX) = a\\,\\text{Var}(X)$)",
            titleEn="Variance Linearity Error: Var(aX) = a*Var(X)",
            remediationPromptVi="Kỳ vọng $E[aX] = aE[X]$ có bậc $1$, nhưng phương sai tính theo bình phương độ lệch $(aX - a\\mu)^2$. Vậy hệ số $a$ đưa ra ngoài dấu $\\text{Var}$ phải có số mũ mấy?",
            remediationPromptEn="Expectation scales linearly ($E[aX]=aE[X]$), but variance averages squared deviations $(aX - a\\mu)^2$. What power of $a$ comes out of $\\text{Var}(aX)$?",
            severity="medium",
        ),
        patterns=(
            r"Var\(\s*\d*\s*a?\s*X\s*(?:\+\s*\w+)?\)\s*=\s*\d*\s*a?\s*\*?\s*Var\(",
            r"phương sai.*nhân với a\b|Var\(aX\)\s*=\s*a\s*\*?\s*Var",
            r"Var\((\d+)X\)\s*=\s*\1\s*\*?\s*Var",
        ),
        concept_hints=("prob_random_vars",),
    ),
    MisconceptionSpec(
        tag=MisconceptionTag(
            code="EEDI-17",
            domain="calculus",
            titleVi="Ngộ nhận $f'(c)=0$ là đủ để kết luận cực trị",
            titleEn="Assuming f'(c) = 0 Is Sufficient for a Local Extremum",
            remediationPromptVi="Hãy xét phản ví dụ $f(x) = x^3$ tại $x=0$: $f'(0)=0$ nhưng có phải cực trị không? Ta cần kiểm tra thêm dấu của $f'(x)$ đổi dấu hay $f''(c) \\neq 0$ thế nào?",
            remediationPromptEn="Consider $f(x)=x^3$ at $x=0$: $f'(0)=0$, yet is it a local extremum? What sign-change or second-derivative check is required?",
            severity="medium",
        ),
        patterns=(
            r"f'\(.*\)\s*=\s*0.*(nên|vậy|suy ra|therefore|hence).*(cực trị|extremum|max|min)",
            r"đạo hàm bằng 0 là đủ|f'\(c\)\s*=\s*0 is sufficient",
        ),
        concept_hints=("calc_optimization",),
    ),
    MisconceptionSpec(
        tag=MisconceptionTag(
            code="EEDI-18",
            domain="functions",
            titleVi="Vi phạm miền xác định (chia cho 0, $\\ln(\\le 0)$, căn bậc chẵn số âm)",
            titleEn="Domain Violation Ignored (Division by Zero, ln<=0, Even Root of Negative)",
            remediationPromptVi="Trước khi giải hoặc nhận nghiệm, luôn kiểm tra điều kiện xác định của mẫu số ($\neq 0$), biểu thức dưới căn bậc chẵn ($\\ge 0$) và đối số logarit ($> 0$).",
            remediationPromptEn="Before accepting any candidate value, check domain constraints: denominators $\\neq 0$, even-root radicands $\\ge 0$, and log arguments $> 0$.",
            severity="high",
        ),
        patterns=(
            r"quên điều kiện|không cần điều kiện|chia cho 0|ln\(0\)|ln\(-",
            r"ignored? domain|divide by zero|sqrt\(-|log of negative",
        ),
        concept_hints=("func_domain_range", "calc_limits"),
    ),
    MisconceptionSpec(
        tag=MisconceptionTag(
            code="EEDI-19",
            domain="algebra",
            titleVi="Tách sai căn thức hoặc logarit qua phép cộng ($\\sqrt{a^2+b^2}=a+b$)",
            titleEn="Root or Log Linearity Fallacy Over Addition",
            remediationPromptVi="Phép lấy căn bậc hai và logarit không phân phối qua phép cộng: $\\sqrt{9+16} = 5 \\neq 3+4$. Hãy giữ nguyên biểu thức trong căn/log thay vì tách từng số hạng.",
            remediationPromptEn="Square roots and logs do not distribute over sums: $\\sqrt{9+16}=5 \\neq 3+4$. Keep the sum intact inside the radical or log.",
            severity="medium",
        ),
        patterns=(
            r"sqrt\(\s*[a-z0-9^]+\s*\+\s*[a-z0-9^]+\s*\)\s*=\s*[a-z0-9]+\s*\+\s*[a-z0-9]+",
            r"ln\(\s*[a-z0-9]+\s*\+\s*[a-z0-9]+\s*\)\s*=\s*ln\(",
        ),
        concept_hints=("func_domain_range", "alg_quadratics"),
    ),
    MisconceptionSpec(
        tag=MisconceptionTag(
            code="EEDI-20",
            domain="logic",
            titleVi="Quên bước cơ sở hoặc ngụy biện vòng tròn trong chứng minh quy nạp",
            titleEn="Induction Base Case Omission or Circular Hypothesis Step",
            remediationPromptVi="Chứng minh quy nạp cần đủ hai mắt xích: (1) kiểm tra bước cơ sở $n=n_0$, và (2) dùng giả thiết quy nạp ở $n=k$ để suy ra $n=k+1$ chứ không giả sử điều cần chứng minh.",
            remediationPromptEn="Mathematical induction needs both links: (1) verify the base case $n=n_0$, and (2) derive the $k+1$ statement from the $k$ hypothesis without assuming the conclusion.",
            severity="medium",
        ),
        patterns=(
            r"quên bước cơ sở|bỏ qua n=1|giả sử đúng với mọi n",
            r"skip base case|omit base case|assume true for all",
        ),
        concept_hints=("proof_induction_logic",),
    ),
)

MISCONCEPTION_BY_CODE: dict[str, MisconceptionTag] = {
    spec.tag.code: spec.tag for spec in MISCONCEPTION_SPECS
}


def list_misconceptions() -> list[MisconceptionTag]:
    return [spec.tag for spec in MISCONCEPTION_SPECS]


def get_misconception(code: str) -> MisconceptionTag | None:
    return MISCONCEPTION_BY_CODE.get(code)


def _sympy_structural_misconception(
    *,
    prompt: str,
    student_work: str,
    canonical_answer: str,
    concept_id: str,
) -> str | None:
    """Uses SymPy symbolic reasoning to match student's wrong expression to a specific EEDI distractor."""
    p_norm = normalize_latex_math(prompt)
    s_norm = normalize_latex_math(student_work)
    c_norm = normalize_latex_math(canonical_answer)

    # EEDI-11: Antiderivative missing "+ C" when canonicalAnswer includes "+ C"
    if ("+ c" in c_norm.lower() or "+c" in c_norm.lower()) and "+ c" not in s_norm.lower() and "+c" not in s_norm.lower():
        eq_without_c, checked = are_expressions_equivalent(
            student_work, canonical_answer, allow_without_constant_c=True
        )
        if checked and eq_without_c:
            return "EEDI-11"

    # Extract candidate math expression from student_work (e.g. after "=" or "is" or entire string)
    student_rhs = s_norm
    if "=" in s_norm and not any(op in s_norm for op in ("<=", ">=")):
        student_rhs = s_norm.split("=")[-1].strip()

    s_expr = try_parse_sympy(student_rhs)
    c_expr = try_parse_sympy(c_norm)

    # EEDI-01: Freshman's dream (a*x + b)^2 -> a^2*x^2 + b^2
    m_sq = re.search(r"\(\s*([a-zA-Z0-9*]*x)\s*([+\-])\s*(\d+)\s*\)\s*\^\s*2", p_norm)
    if m_sq and s_expr is not None:
        a_part, sign_op, b_val = m_sq.groups()
        a_expr = try_parse_sympy(a_part)
        b_expr = try_parse_sympy(b_val)
        if a_expr is not None and b_expr is not None:
            distractor_plus = sp.expand(a_expr**2 + b_expr**2)
            distractor_signed = sp.expand(a_expr**2 - b_expr**2) if sign_op == "-" else distractor_plus
            try:
                if sp.simplify(s_expr - distractor_plus) == 0 or sp.simplify(s_expr - distractor_signed) == 0:
                    return "EEDI-01"
            except Exception:
                pass

    # EEDI-02: Linear equation sign flip: a*x + b = c -> x = (c + b)/a instead of (c - b)/a
    m_lin = re.search(r"([-+]?\d*)\s*\*?\s*x\s*([+\-])\s*(\d+)\s*=\s*([-+]?\d+)", p_norm)
    if m_lin and s_expr is not None:
        a_str, op, b_str, c_str = m_lin.groups()
        a_val = 1 if a_str in ("", "+") else (-1 if a_str == "-" else int(a_str))
        b_num = int(b_str)
        c_num = int(c_str)
        if a_val != 0:
            # Correct would move +b as -b; wrong keeps sign (+b) when moving to RHS
            wrong_rhs = (c_num + b_num) if op == "+" else (c_num - b_num)
            wrong_x = sp.Rational(wrong_rhs, a_val)
            # Also check forgetting minus sign on negative coefficient: -2x = 6 -> x = 3 instead of -3
            sign_flip_only = -sp.Rational((c_num - b_num) if op == "+" else (c_num + b_num), a_val)
            try:
                if sp.simplify(s_expr - wrong_x) == 0 or (
                    c_expr is not None and sp.simplify(s_expr - sign_flip_only) == 0 and sp.simplify(s_expr - c_expr) != 0
                ):
                    return "EEDI-02"
            except Exception:
                pass

    # EEDI-03: Negative-coefficient inequality not flipped: -a*x > c -> x > -c/a
    m_ineq_p = re.search(r"(-\d*)\s*\*?\s*x\s*(<=|>=|<|>)\s*([-+]?\d+)", p_norm)
    m_ineq_s = re.search(r"x\s*(<=|>=|<|>)\s*([-+]?\d+(?:/\d+)?)", s_norm)
    if m_ineq_p and m_ineq_s:
        _, p_op, _ = m_ineq_p.groups()
        s_op, _ = m_ineq_s.groups()
        if s_op == p_op:
            return "EEDI-03"

    # EEDI-06: Missing negative root (x^2 = k or multiple roots => only one root given)
    ans_roots = split_solution_roots(c_norm)
    work_roots = split_solution_roots(s_norm)
    if (
        len(ans_roots) > 1 or "±" in canonical_answer or "\\pm" in canonical_answer
    ) and len(work_roots) == 1 and s_expr is not None:
        if concept_id in ("alg_quadratics", "alg_inequalities", "func_domain_range"):
            parts = ans_roots if len(ans_roots) > 1 else [
                p.strip() for p in re.split(r"[,;]", c_norm.replace("\\pm", "+").replace("±", "+"))
            ]
            for p_item in parts:
                p_expr = try_parse_sympy(p_item)
                if p_expr is not None and p_expr.is_number:
                    try:
                        if sp.simplify(s_expr - p_expr) == 0:
                            return "EEDI-06"
                    except Exception:
                        pass

    # EEDI-07 & EEDI-08: Derivative errors (power rule / chain rule)
    if concept_id in ("calc_derivatives_basic", "calc_chain_rule") and s_expr is not None and c_expr is not None:
        x = sp.Symbol("x")
        # Check EEDI-08: c_expr / s_expr is a non-1 constant or inner derivative factor g'(x)
        try:
            ratio = sp.simplify(c_expr / s_expr)
            is_inner_factor = (ratio.is_number and ratio != 1 and ratio != 0) or (
                concept_id == "calc_chain_rule"
                and ratio != 1
                and ratio != 0
                and ratio.free_symbols.issubset({x})
                and not ratio.has(sp.sin, sp.cos, sp.tan, sp.exp, sp.log)
            )
            if is_inner_factor:
                if re.search(r"(?:sin|cos|exp|ln)\s*\([^)]*x[^)]*\)|\(\s*\d*\s*\*?\s*x[^)]*\)\^|e\^\([^)]*x", p_norm):
                    return "EEDI-08"
        except Exception:
            pass

        # Check EEDI-07: power rule x^n -> n*x^n (forgot to decrement) or x^(n-1) (forgot coeff)
        m_pow = re.search(r"(\d*)\s*\*?\s*x\s*\^\s*(\d+)", p_norm)
        if m_pow:
            coeff_s, exp_s = m_pow.groups()
            coeff_v = int(coeff_s) if coeff_s else 1
            exp_v = int(exp_s)
            wrong_no_dec = coeff_v * exp_v * (x**exp_v)
            wrong_no_coeff = coeff_v * (x ** (exp_v - 1))
            try:
                if sp.simplify(s_expr - wrong_no_dec) == 0 or sp.simplify(s_expr - wrong_no_coeff) == 0:
                    return "EEDI-07"
            except Exception:
                pass

    # EEDI-10: Limit 0/0 assumed 0 or 1
    if concept_id == "calc_limits" and s_expr is not None and c_expr is not None:
        try:
            if s_expr in (sp.Integer(0), sp.Integer(1)) and sp.simplify(s_expr - c_expr) != 0:
                return "EEDI-10"
        except Exception:
            pass

    # EEDI-11: u-substitution wrong Jacobian factor (e.g., forgot 1/k or multiplied by k)
    if concept_id == "calc_integration_sub" and s_expr is not None and c_expr is not None:
        try:
            c_no_c = c_expr.subs({sp.Symbol("C"): 0, sp.Symbol("c"): 0})
            s_no_c = s_expr.subs({sp.Symbol("C"): 0, sp.Symbol("c"): 0})
            ratio = sp.simplify(c_no_c / s_no_c)
            if ratio.is_number and ratio != 1 and ratio != 0:
                return "EEDI-11"
        except Exception:
            pass

    # EEDI-13: 2x2 determinant ad + bc
    m_mat = re.search(r"\[\s*\[\s*([-+]?\d+)\s*,\s*([-+]?\d+)\s*\]\s*,\s*\[\s*([-+]?\d+)\s*,\s*([-+]?\d+)\s*\]\s*\]", p_norm)
    if m_mat and s_expr is not None:
        a_v, b_v, c_v, d_v = (int(v) for v in m_mat.groups())
        wrong_det = a_v * d_v + b_v * c_v
        try:
            if sp.simplify(s_expr - wrong_det) == 0 and (a_v * d_v - b_v * c_v) != wrong_det:
                return "EEDI-13"
        except Exception:
            pass

    # EEDI-16: Var(aX) = a*Var(X) instead of a^2*Var(X)
    m_var = re.search(r"Var\(\s*(\d+)\s*\*?\s*X(?:\s*[+\-]\s*\d+)?\s*\)", p_norm, flags=re.IGNORECASE)
    m_vval = re.search(r"Var\(\s*X\s*\)\s*=\s*(\d+(?:\.\d+)?)", p_norm, flags=re.IGNORECASE)
    if m_var and m_vval and s_expr is not None:
        a_v = int(m_var.group(1))
        var_x = float(m_vval.group(1))
        wrong_var = a_v * var_x
        try:
            if abs(float(sp.N(s_expr)) - wrong_var) < 1e-6 and a_v != 1:
                return "EEDI-16"
        except Exception:
            pass

    return None


def detect_misconception(
    *,
    prompt: str,
    student_work: str,
    canonical_answer: str,
    concept_id: str,
    language: SocraticLanguage = "vi",
) -> tuple[bool, MisconceptionTag | None, str]:
    """
    Returns (is_correct, misconception_tag_or_None, diagnostic_note).
    Checks SymPy equivalence first, then SymPy structural distractor traps,
    then bilingual regex detectors across all 20 EEDI misconceptions.
    """
    work_clean = student_work.strip()
    if not work_clean:
        return False, None, "Empty student response"

    # 1. Exact/symbolic solution check
    allow_no_c = False
    is_solved, sympy_checked = are_expressions_equivalent(
        work_clean, canonical_answer, allow_without_constant_c=allow_no_c
    )
    if is_solved:
        return True, None, "Verified equivalent to canonical answer via SymPy" if sympy_checked else "Matched canonical answer"

    # 2. SymPy structural misconception traps
    sympy_code = _sympy_structural_misconception(
        prompt=prompt,
        student_work=work_clean,
        canonical_answer=canonical_answer,
        concept_id=concept_id,
    )
    if sympy_code and sympy_code in MISCONCEPTION_BY_CODE:
        tag = MISCONCEPTION_BY_CODE[sympy_code]
        return False, tag, f"Detected {sympy_code} via SymPy structural distractor check"

    # 3. Bilingual pattern matching across EEDI-01 .. EEDI-20
    combined = f"{work_clean}\n{normalize_latex_math(work_clean)}"
    # Prioritize specs matching the current concept first
    ordered_specs = sorted(
        MISCONCEPTION_SPECS,
        key=lambda sp_item: 0 if concept_id in sp_item.concept_hints else 1,
    )
    for spec in ordered_specs:
        for pat in spec.patterns:
            if re.search(pat, combined, flags=re.IGNORECASE):
                return False, spec.tag, f"Matched bilingual pattern for {spec.tag.code}"

    # 4. Heuristic concept-fallback for clearly incorrect numeric/symbolic work without explicit phrasing
    return False, None, "Incorrect or partial reasoning step; no specific EEDI pattern matched"
