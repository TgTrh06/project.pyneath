import { startTransition, useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import type {
  CognitiveLoad,
  PlannerPriority,
  Project,
  RagDocument,
  TaskCategory,
  TaskDagStatus,
  TaskNode,
} from '@pyneath/contracts';
import {
  createProject,
  createTask,
  deleteTask,
  listProjects,
  listTasks,
  updateProject,
  updateTask,
} from '../../shared/api/clients/projects';
import { createRagNote, deleteRagDocument, listRagDocuments, uploadRagFile } from '../../shared/api/clients/rag';
import { AnimatedActionIcon } from '../../shared/components/icons/AnimatedActionIcon';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { Dialog, ErrorMessage } from '../../shared/components/ui';
import { DemoSeedCard } from '../pilot/public-api';
import { TaskDagCanvas } from './TaskDagCanvas';
import './projects.css';

type TaskViewMode = 'dag' | 'list' | 'kanban';

const categoryLabels: Record<TaskCategory, string> = {
  coding: 'Lập trình',
  reading: 'Đọc tài liệu',
  writing: 'Viết lách',
  deep_work: 'Deep Work',
  admin: 'Quản trị',
};

const statusColumns: Array<{ status: TaskDagStatus; label: string }> = [
  { status: 'todo', label: 'Cần làm' },
  { status: 'in_progress', label: 'Đang làm' },
  { status: 'blocked', label: 'Bị chặn' },
  { status: 'done', label: 'Hoàn thành' },
];

export function ProjectsView({
  onNavigate,
  onNotice,
}: {
  onNavigate: (view: string) => void;
  onNotice: (text: string) => void;
}) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [tasks, setTasks] = useState<TaskNode[]>([]);
  const [documents, setDocuments] = useState<RagDocument[]>([]);
  const [viewMode, setViewMode] = useState<TaskViewMode>('dag');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Project creation form
  const [showProjectForm, setShowProjectForm] = useState(false);
  const [projectTitle, setProjectTitle] = useState('');
  const [projectGoal, setProjectGoal] = useState('');

  // Task creation form
  const [taskTitle, setTaskTitle] = useState('');
  const [category, setCategory] = useState<TaskCategory>('deep_work');
  const [cognitiveLoad, setCognitiveLoad] = useState<CognitiveLoad>(2);
  const [estimatedMinutes, setEstimatedMinutes] = useState(25);
  const [priority, setPriority] = useState<PlannerPriority>('medium');
  const [dependsOnIds, setDependsOnIds] = useState<string[]>([]);

  // RAG note form & delete confirm
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState<RagDocument | null>(null);

  const loadWorkspace = useCallback(async (preferProjectId?: string) => {
    setLoading(true);
    setError('');
    try {
      const projRes = await listProjects();
      setProjects(projRes.projects);
      const targetId =
        preferProjectId && projRes.projects.some(p => p.id === preferProjectId)
          ? preferProjectId
          : projRes.projects[0]?.id ?? '';
      setSelectedProjectId(targetId);

      if (targetId) {
        const [taskRes, docRes] = await Promise.all([listTasks(targetId), listRagDocuments(targetId)]);
        setTasks(taskRes.tasks);
        setDocuments(docRes.documents);
      } else {
        setTasks([]);
        setDocuments([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa tải được dữ liệu Dự án.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const selectProject = async (id: string) => {
    startTransition(() => {
      setSelectedProjectId(id);
      setDependsOnIds([]);
    });
    setError('');
    try {
      const [taskRes, docRes] = await Promise.all([listTasks(id), listRagDocuments(id)]);
      setTasks(taskRes.tasks);
      setDocuments(docRes.documents);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được dữ liệu dự án đã chọn.');
    }
  };

  const activeProject = useMemo(
    () => projects.find(p => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId],
  );

  async function handleCreateProject(event: FormEvent) {
    event.preventDefault();
    if (!projectTitle.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const { project } = await createProject({
        title: projectTitle.trim(),
        goal: projectGoal.trim() || null,
      });
      setProjects(prev => [project, ...prev]);
      setProjectTitle('');
      setProjectGoal('');
      setShowProjectForm(false);
      await selectProject(project.id);
      onNotice(`Đã tạo dự án "${project.title}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo dự án mới.');
    } finally {
      setBusy(false);
    }
  }

  async function handleArchiveProject(proj: Project) {
    setBusy(true);
    setError('');
    try {
      const nextStatus = proj.status === 'archived' ? 'active' : 'archived';
      const { project: updated } = await updateProject(proj.id, { status: nextStatus });
      setProjects(prev => prev.map(item => (item.id === proj.id ? updated : item)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không cập nhật được trạng thái dự án.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateTask(event: FormEvent) {
    event.preventDefault();
    if (!selectedProjectId || !taskTitle.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const { task } = await createTask({
        projectId: selectedProjectId,
        title: taskTitle.trim(),
        category,
        cognitiveLoad,
        estimatedMinutes,
        priority,
        dependsOnTaskIds: dependsOnIds,
      });
      setTasks(prev => [...prev, task]);
      setTaskTitle('');
      setDependsOnIds([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể thêm công việc (kiểm tra chu trình phụ thuộc DAG).');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleDone(task: TaskNode) {
    const nextStatus: TaskDagStatus = task.status === 'done' ? 'todo' : 'done';
    setBusy(true);
    setError('');
    try {
      const { task: updated } = await updateTask(task.id, { status: nextStatus });
      setTasks(prev => prev.map(item => (item.id === task.id ? updated : item)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không cập nhật được trạng thái công việc.');
    } finally {
      setBusy(false);
    }
  }

  async function handleChangeStatus(task: TaskNode, nextStatus: TaskDagStatus) {
    setBusy(true);
    try {
      const { task: updated } = await updateTask(task.id, { status: nextStatus });
      setTasks(prev => prev.map(item => (item.id === task.id ? updated : item)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể chuyển trạng thái.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteTask(taskId: string) {
    setBusy(true);
    try {
      await deleteTask(taskId);
      setTasks(prev => prev.filter(item => item.id !== taskId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không xóa được công việc.');
    } finally {
      setBusy(false);
    }
  }

  async function handleFileUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !selectedProjectId) return;
    setBusy(true);
    setError('');
    try {
      const { document } = await uploadRagFile(file, selectedProjectId);
      setDocuments(prev => [document, ...prev]);
      onNotice(`Đã lập chỉ mục "${document.title}" (${document.chunkCount} đoạn) cho dự án.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đọc tệp tải lên.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddNote(event: FormEvent) {
    event.preventDefault();
    if (!noteTitle.trim() || !noteContent.trim() || !selectedProjectId || busy) return;
    setBusy(true);
    setError('');
    try {
      const { document } = await createRagNote({
        projectId: selectedProjectId,
        title: noteTitle.trim(),
        content: noteContent.trim(),
      });
      setDocuments(prev => [document, ...prev]);
      setNoteTitle('');
      setNoteContent('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được ghi chú vào RAG.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="projects-page" aria-labelledby="projects-heading">
      <div className="projects-header">
        <div>
          <p className="eyebrow">KHÔNG GIAN DỰ ÁN & TASK DAG</p>
          <h1 id="projects-heading">Dự án & Đồ thị Công việc</h1>
          <p className="field-hint">
            Quản lý đầu việc có thứ tự phụ thuộc không chu trình (DAG), xem thời lượng hiệu chỉnh Bayes và gắn tài liệu RAG theo từng dự án.
          </p>
        </div>
        <button type="button" className="primary" onClick={() => setShowProjectForm(v => !v)}>
          {showProjectForm ? 'Đóng biểu mẫu' : '+ Dự án mới'}
        </button>
      </div>

      <ErrorMessage message={error} retry={() => loadWorkspace(selectedProjectId)} />

      {showProjectForm && (
        <form className="projects-card" onSubmit={handleCreateProject}>
          <h2 style={{ margin: 0 }}>Khởi tạo dự án mới</h2>
          <div className="task-create-grid">
            <label>
              Tên dự án / Môn học
              <input
                required
                maxLength={160}
                value={projectTitle}
                onChange={e => setProjectTitle(e.target.value)}
                placeholder="Ví dụ: Khóa luận tốt nghiệp Pyneath"
              />
            </label>
            <label>
              Mục tiêu ngắn
              <input
                maxLength={600}
                value={projectGoal}
                onChange={e => setProjectGoal(e.target.value)}
                placeholder="Hoàn thành thử nghiệm & báo cáo Tuần 4"
              />
            </label>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="submit" className="primary" disabled={busy || !projectTitle.trim()}>
              Tạo dự án
            </button>
            <button type="button" className="secondary" onClick={() => setShowProjectForm(false)}>
              Hủy
            </button>
          </div>
        </form>
      )}

      <div className="projects-selector-row" role="group" aria-label="Chọn dự án">
        {projects.map(proj => (
          <button
            key={proj.id}
            type="button"
            className="project-pill"
            aria-pressed={proj.id === selectedProjectId}
            onClick={() => void selectProject(proj.id)}
          >
            <StaticIcon name="projects" size={16} />
            <span>{proj.title}</span>
            {proj.status === 'archived' && <small>(Đã lưu trữ)</small>}
          </button>
        ))}
        {activeProject && (
          <button
            type="button"
            className="text-action"
            disabled={busy}
            onClick={() => void handleArchiveProject(activeProject)}
          >
            {activeProject.status === 'archived' ? 'Khôi phục dự án' : 'Lưu trữ'}
          </button>
        )}
      </div>

      {loading ? (
        <p role="status">Đang tải không gian dự án…</p>
      ) : !activeProject ? (
        <div className="projects-card">
          <p className="field-hint">
            Bạn chưa có dự án nào. Hãy bấm <strong>+ Dự án mới</strong> ở góc trên hoặc nạp nhanh kịch bản mẫu bên dưới.
          </p>
          <DemoSeedCard
            onSeeded={res => {
              onNotice(`Đã sẵn sàng dự án "${res.projectTitle}".`);
              return loadWorkspace(res.projectId);
            }}
          />
        </div>
      ) : (
        <div className="projects-layout">
          <div className="projects-card">
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
              <div>
                <h2 style={{ margin: 0 }}>{activeProject.title}</h2>
                {activeProject.goal && (
                  <p className="field-hint" style={{ margin: '4px 0 0' }}>
                    {activeProject.goal}
                  </p>
                )}
              </div>
              <div className="projects-view-tabs" role="tablist" aria-label="Chế độ xem công việc">
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'dag'}
                  onClick={() => startTransition(() => setViewMode('dag'))}
                >
                  Sơ đồ DAG
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'list'}
                  onClick={() => startTransition(() => setViewMode('list'))}
                >
                  Danh sách
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'kanban'}
                  onClick={() => startTransition(() => setViewMode('kanban'))}
                >
                  Kanban
                </button>
              </div>
            </div>

            {viewMode === 'dag' && <TaskDagCanvas tasks={tasks} onToggleDone={t => void handleToggleDone(t)} />}

            {viewMode === 'list' && (
              <ul className="task-list">
                {tasks.map(task => (
                  <li key={task.id} className="task-row" data-status={task.status}>
                    <div className="task-row__left">
                      <button
                        type="button"
                        className="task-toggle-btn"
                        aria-label={task.status === 'done' ? `Mở lại ${task.title}` : `Hoàn thành ${task.title}`}
                        aria-pressed={task.status === 'done'}
                        onClick={() => void handleToggleDone(task)}
                      >
                        <AnimatedActionIcon name="checkBox" size={18} active={task.status === 'done'} />
                      </button>
                      <div style={{ minWidth: 0 }}>
                        <strong>{task.title}</strong>
                        <div className="task-badges">
                          <span className="task-badge">{categoryLabels[task.category]}</span>
                          <span className="task-badge">Ước lượng: {task.estimatedMinutes}p</span>
                          {task.calibratedMinutes !== null && (
                            <span className="task-badge task-badge--bayes">Bayes: {task.calibratedMinutes}p</span>
                          )}
                          <span className="task-badge">Tải nhận thức: {task.cognitiveLoad}/3</span>
                          {task.dependsOnTaskIds.length > 0 && (
                            <span className="task-badge">Phụ thuộc: {task.dependsOnTaskIds.length} việc</span>
                          )}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="text-action"
                      aria-label={`Xóa công việc ${task.title}`}
                      disabled={busy}
                      onClick={() => void handleDeleteTask(task.id)}
                    >
                      <AnimatedActionIcon name="trash2" size={18} />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {viewMode === 'kanban' && (
              <div className="kanban-grid">
                {statusColumns.map(col => {
                  const colTasks = tasks.filter(t => t.status === col.status);
                  return (
                    <div key={col.status} className="kanban-col">
                      <div className="kanban-col-head">
                        <span>{col.label}</span>
                        <span>{colTasks.length}</span>
                      </div>
                      {colTasks.map(t => (
                        <article key={t.id} className="kanban-card">
                          <strong>{t.title}</strong>
                          <span className="field-hint">
                            {t.calibratedMinutes ?? t.estimatedMinutes}p · Cog {t.cognitiveLoad}
                          </span>
                          <select
                            aria-label={`Đổi trạng thái ${t.title}`}
                            value={t.status}
                            disabled={busy}
                            onChange={e => void handleChangeStatus(t, e.target.value as TaskDagStatus)}
                          >
                            {statusColumns.map(opt => (
                              <option key={opt.status} value={opt.status}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </article>
                      ))}
                    </div>
                  );
                })}
              </div>
            )}

            <form onSubmit={handleCreateTask} style={{ borderTop: '1px solid var(--line)', paddingTop: '14px', display: 'grid', gap: '10px' }}>
              <h3 style={{ margin: 0, fontSize: '.98rem' }}>Thêm nút công việc vào DAG</h3>
              <div className="task-create-grid">
                <label>
                  Tên công việc
                  <input
                    required
                    maxLength={200}
                    value={taskTitle}
                    onChange={e => setTaskTitle(e.target.value)}
                    placeholder="Ví dụ: Thiết kế lược đồ DB"
                  />
                </label>
                <label>
                  Nhóm nhận thức
                  <select value={category} onChange={e => setCategory(e.target.value as TaskCategory)}>
                    {Object.entries(categoryLabels).map(([val, label]) => (
                      <option key={val} value={val}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Ước lượng (phút)
                  <input
                    type="number"
                    min={5}
                    max={600}
                    step={5}
                    value={estimatedMinutes}
                    onChange={e => setEstimatedMinutes(Math.max(5, Number(e.target.value) || 25))}
                  />
                </label>
                <label>
                  Tải nhận thức (1–3)
                  <select
                    value={cognitiveLoad}
                    onChange={e => setCognitiveLoad(Number(e.target.value) as CognitiveLoad)}
                  >
                    <option value={1}>1 — Nhẹ</option>
                    <option value={2}>2 — Trung bình</option>
                    <option value={3}>3 — Sâu (Deep)</option>
                  </select>
                </label>
                <label>
                  Ưu tiên
                  <select value={priority} onChange={e => setPriority(e.target.value as PlannerPriority)}>
                    <option value="low">Thấp</option>
                    <option value="medium">Vừa</option>
                    <option value="high">Cao</option>
                  </select>
                </label>
              </div>

              {tasks.length > 0 && (
                <div>
                  <span className="field-hint">Phụ thuộc tiên quyết (chọn các việc phải làm trước):</span>
                  <div className="task-dep-chips" style={{ marginTop: '6px' }}>
                    {tasks.map(candidate => {
                      const pressed = dependsOnIds.includes(candidate.id);
                      return (
                        <button
                          key={candidate.id}
                          type="button"
                          className="task-dep-chip"
                          aria-pressed={pressed}
                          onClick={() =>
                            setDependsOnIds(prev =>
                              pressed ? prev.filter(id => id !== candidate.id) : [...prev, candidate.id],
                            )
                          }
                        >
                          {candidate.title}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <button type="submit" className="primary" disabled={busy || !taskTitle.trim()}>
                  {busy ? 'Đang thêm…' : 'Thêm công việc'}
                </button>
              </div>
            </form>
          </div>

          <aside className="projects-card" aria-label="Kho tài liệu RAG của dự án">
            <h2 style={{ margin: 0 }}>Tài liệu RAG của Dự án</h2>
            <p className="field-hint" style={{ margin: 0 }}>
              Tải đề cương, PDF/DOCX hoặc ghi chú kiến trúc gắn riêng cho <strong>{activeProject.title}</strong>.
            </p>

            <label
              className="secondary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                padding: '10px',
                borderRadius: 'var(--radius-control)',
                cursor: 'pointer',
              }}
            >
              <StaticIcon name="upload" size={18} />
              <span>{busy ? 'Đang lập chỉ mục…' : 'Tải PDF / DOCX / MD lên dự án'}</span>
              <input
                type="file"
                accept=".pdf,.txt,.md,.doc,.docx"
                disabled={busy}
                onChange={e => void handleFileUpload(e)}
                style={{ display: 'none' }}
              />
            </label>

            <form onSubmit={handleAddNote} style={{ display: 'grid', gap: '8px' }}>
              <input
                maxLength={160}
                value={noteTitle}
                onChange={e => setNoteTitle(e.target.value)}
                placeholder="Tiêu đề đặc tả / ghi chú..."
              />
              <textarea
                rows={3}
                maxLength={50000}
                value={noteContent}
                onChange={e => setNoteContent(e.target.value)}
                placeholder="Dán mô tả bài toán hoặc yêu cầu đồ án..."
              />
              <button
                type="submit"
                className="secondary"
                disabled={busy || !noteTitle.trim() || !noteContent.trim()}
              >
                Lưu đặc tả vào dự án
              </button>
            </form>

            <ul className="rag-doc-list">
              {documents.map(doc => (
                <li key={doc.id} className="rag-doc-item">
                  <div style={{ minWidth: 0 }}>
                    <strong style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {doc.title}
                    </strong>
                    <span className="field-hint">
                      {doc.sourceType} · {doc.chunkCount} đoạn
                    </span>
                  </div>
                  <button
                    type="button"
                    className="text-action"
                    aria-label={`Xóa tài liệu ${doc.title}`}
                    disabled={busy}
                    onClick={() => setConfirmDeleteDoc(doc)}
                  >
                    <AnimatedActionIcon name="trash2" size={16} />
                  </button>
                </li>
              ))}
            </ul>

            <button type="button" className="primary" onClick={() => onNavigate('assistant')}>
              <StaticIcon name="sparkle" size={18} />
              <span>Phân rã & Xếp lịch bằng Multi-Agent</span>
            </button>
          </aside>
        </div>
      )}

      {confirmDeleteDoc && (
        <Dialog title={`Xóa "${confirmDeleteDoc.title}"?`} onClose={() => !busy && setConfirmDeleteDoc(null)}>
          <p>Tài liệu và toàn bộ đoạn chỉ mục RAG thuộc dự án sẽ bị xóa vĩnh viễn.</p>
          <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
            <button
              type="button"
              className="danger"
              disabled={busy}
              onClick={() => {
                void (async () => {
                  setBusy(true);
                  try {
                    await deleteRagDocument(confirmDeleteDoc.id);
                    setDocuments(prev => prev.filter(d => d.id !== confirmDeleteDoc.id));
                    setConfirmDeleteDoc(null);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Không xóa được tài liệu.');
                  } finally {
                    setBusy(false);
                  }
                })();
              }}
            >
              Xóa tài liệu
            </button>
            <button type="button" className="secondary" disabled={busy} onClick={() => setConfirmDeleteDoc(null)}>
              Giữ lại
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
