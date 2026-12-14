import { useId, useReducer } from "react";
import { m } from "motion/react";
import { StaticIcon } from "../../shared/components/icons/StaticIcons";
import { previewReducer, trails } from "./trailPreviewState";

export function TrailPreview() {
  const [state, dispatch] = useReducer(previewReducer, { selected: null, small: false });
  const resultId = useId();
  const groupId = useId();
  const trail = state.selected === null ? null : trails[state.selected];

  return (
    <div className="lp-trail-preview">
      <figure className="lp-preview">
        <div className="lp-preview-top">
          <span>MỘT KHOẢNH KHẮC BẮT ĐẦU</span>
          <span>Minh họa tương tác · Không lưu dữ liệu</span>
        </div>
        <div className="lp-preview-scene">
          <div className="lp-note">
            <span className="lp-note-label">01 / ĐANG TRONG ĐẦU</span>
            <p>Chọn một việc đang vướng.</p>
            <div className="lp-trail-choices" role="group" aria-label="Chọn tình huống minh họa">
              {trails.map((item, index) => {
                const selected = state.selected === index;
                return (
                  <button
                    key={item.label}
                    type="button"
                    aria-pressed={selected}
                    aria-controls={resultId}
                    onClick={() => dispatch({ type: "select", index })}
                  >
                    {selected && (
                      <m.span
                        layoutId={`trail-choice-${groupId}`}
                        className="lp-trail-choice-glow"
                        transition={{ type: "spring", stiffness: 440, damping: 34 }}
                        aria-hidden="true"
                      />
                    )}
                    <span className="lp-trail-choice-inner">
                      <span aria-hidden="true" style={{ display: "inline-flex", alignItems: "center" }}>
                        {selected ? <StaticIcon name="check" size={14} /> : "○"}
                      </span>
                      <span>{item.label}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            <span className="lp-note-bottom">Một việc thôi. Những việc khác có thể chờ.</span>
          </div>
          <span className="lp-preview-arrow" aria-hidden="true">
            <StaticIcon name="arrowRight" size={20} />
          </span>
          <div className="lp-focus-example lp-trail-result">
            <div className="lp-example-top">
              <span>02 / MỘT BƯỚC NHỎ</span>
              <span className="lp-dot" aria-hidden="true" />
            </div>
            <div id={resultId} aria-live="polite" aria-atomic="true" className="lp-trail-message">
              <m.h2
                key={`${state.selected}-${state.small}`}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18 }}
              >
                {trail ? (state.small ? trail.smaller : trail.step) : "Bắt đầu từ điều đang vướng."}
              </m.h2>
              <p>
                {trail
                  ? state.small
                    ? "Đến đây thôi cũng được. Bạn chọn khi nào bắt đầu."
                    : "Gợi ý: 5 phút. Chỉ bắt đầu, chưa cần hoàn hảo."
                  : "Chọn một tình huống để xem gợi ý bước đầu tiên."}
              </p>
            </div>
            <button
              type="button"
              className="lp-shrink-step"
              aria-disabled={!trail || state.small}
              onClick={() => dispatch({ type: "shrink" })}
            >
              Nhỏ hơn một chút
            </button>
          </div>
        </div>
        <figcaption>Các gợi ý có sẵn để minh họa cách chia nhỏ công việc. Bạn luôn là người chọn.</figcaption>
      </figure>
    </div>
  );
}
