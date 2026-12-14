import { startTransition, useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { m } from 'motion/react';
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
import { TaskDagCanvas } from './TaskDagCanvas';
import './projects.css';

type SheetViewMode = 'list' | 'dag' | 'kanban' | 'docs';

const categoryLabels: Record<TaskCategory, string> = {
  coding: 'Lập trình',
  reading: 'Đọc tài liệu',
  writing: 'Viết lách',
  deep_work: 'Tập trung sâu',
  admin: 'Quản trị',
};

const priorityLabels: Record<PlannerPriority, string> = {
  low: 'Ưu tiên thấp',
  medium: 'Ưu tiên vừa',
  high: 'Ưu tiên cao',
};

const statusColumns: Array<{ status: TaskDagStatus; label: string }> = [
  { status: 'todo', label: 'Cần làm' },
  { status: 'in_progress', label: 'Đang làm' },
  { status: 'blocked', label: 'Đang chờ' },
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
  const [viewMode, setViewMode] = useState<SheetViewMode>('list');
  const [showArchived, setShowArchived] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Modal dialogs
  const [projectDialogOpen, setProjectDialogOpen] = useState(false);
  const [projectTitle, setProjectTitle] = useState('');
  const [projectGoal, setProjectGoal] = useState('');

  const [taskDialogOpen, setTaskDialogOpen] = useState(false);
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

  const visibleProjects = useMemo(
    () => (showArchived ? projects : projects.filter(p => p.status !== 'archived')),
    [projects, showArchived],
  );
  const archivedCount = useMemo(() => projects.filter(p => p.status === 'archived').length, [projects]);

  const loadWorkspace = useCallback(async (preferProjectId?: string) => {
    setLoading(true);
    setError('');
    try {
      const projRes = await listProjects();
      const loadedProjects = Array.isArray(projRes.projects) ? projRes.projects : [];
      setProjects(loadedProjects);
      const firstActive = loadedProjects.find(p => p.status !== 'archived') ?? loadedProjects[0];
      const targetId =
        preferProjectId && loadedProjects.some(p => p.id === preferProjectId)
          ? preferProjectId
          : firstActive?.id ?? '';
      setSelectedProjectId(targetId);

      if (targetId) {
        const [taskRes, docRes] = await Promise.all([listTasks(targetId), listRagDocuments(targetId)]);
        setTasks(Array.isArray(taskRes.tasks) ? taskRes.tasks : []);
        setDocuments(Array.isArray(docRes.documents) ? docRes.documents : []);
      } else {
        setTasks([]);
        setDocuments([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa tải được dữ liệu Sổ dự án.');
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
      setTasks(Array.isArray(taskRes.tasks) ? taskRes.tasks : []);
      setDocuments(Array.isArray(docRes.documents) ? docRes.documents : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được dữ liệu dự án đã chọn.');
    }
  };

  const activeProject = useMemo(
    () => projects.find(p => p.id === selectedProjectId) ?? visibleProjects[0] ?? null,
    [projects, selectedProjectId, visibleProjects],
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
      setProjectDialogOpen(false);
      await selectProject(project.id);
      onNotice(`Đã tạo sổ dự án "${project.title}".`);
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
      const nextList = projects.map(item => (item.id === proj.id ? updated : item));
      setProjects(nextList);
      if (nextStatus === 'archived' && !showArchived) {
        const nextActive = nextList.find(p => p.status !== 'archived');
        if (nextActive) await selectProject(nextActive.id);
      }
      onNotice(nextStatus === 'archived' ? `Đã lưu trữ "${proj.title}".` : `Đã khôi phục "${proj.title}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không cập nhật được trạng thái dự án.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateTask(event: FormEvent) {
    event.preventDefault();
    if (!activeProject || !taskTitle.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const { task } = await createTask({
        projectId: activeProject.id,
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
      setTaskDialogOpen(false);
      onNotice(`Đã thêm việc "${task.title}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể thêm công việc (kiểm tra chu trình phụ thuộc).');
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
    if (!file || !activeProject) return;
    setBusy(true);
    setError('');
    try {
      const { document } = await uploadRagFile(file, activeProject.id);
      setDocuments(prev => [document, ...prev]);
      onNotice(`Đã đính kèm "${document.title}" (${document.chunkCount} đoạn).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đọc tệp tải lên.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddNote(event: FormEvent) {
    event.preventDefault();
    if (!noteTitle.trim() || !noteContent.trim() || !activeProject || busy) return;
    setBusy(true);
    setError('');
    try {
      const { document } = await createRagNote({
        projectId: activeProject.id,
        title: noteTitle.trim(),
        content: noteContent.trim(),
      });
      setDocuments(prev => [document, ...prev]);
      setNoteTitle('');
      setNoteContent('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được ghi chú.');
    } finally {
      setBusy(false);
    }
  }

  const doneTaskCount = tasks.filter(t => t.status === 'done').length;

  return (
    <section className="projects-page" aria-labelledby="projects-heading">
      <header className="workspace-compact-bar">
        <div className="workspace-compact-title">
          <h1 id="projects-heading">Sổ dự án</h1>
          <span className="compact-metric-pill">{projects.length} dự án</span>
        </div>
        <div className="workspace-compact-actions">
          {archivedCount > 0 && (
            <button
              type="button"
              className="secondary"
              aria-pressed={showArchived}
              onClick={() => setShowArchived(v => !v)}
            >
              {showArchived ? 'Ẩn lưu trữ' : `Đã lưu trữ (${archivedCount})`}
            </button>
          )}
          <button type="button" className="primary" onClick={() => setProjectDialogOpen(true)}>
            + Dự án mới
          </button>
        </div>
      </header>

      <ErrorMessage message={error} retry={() => loadWorkspace(selectedProjectId)} />

      {loading ? (
        <p role="status">Đang mở sổ dự án…</p>
      ) : visibleProjects.length === 0 ? (
        <div className="notepad-empty-card">
          <h2>Chưa có dự án nào</h2>
          <p className="field-hint">
            Tạo sổ dự án đầu tiên để chia nhỏ đầu việc theo thứ tự ưu tiên, lưu tài liệu đính kèm và xếp lịch cùng Marten.
          </p>
          <button type="button" className="primary" onClick={() => setProjectDialogOpen(true)}>
            + Tạo dự án đầu tiên
          </button>
        </div>
      ) : (
        <div className="notepad-workspace">
          <div className="notepad-folder-strip">
            <div className="notepad-folder-tablist" role="tablist" aria-label="Danh sách dự án">
              {visibleProjects.map((proj, index) => {
                const selected = proj.id === activeProject?.id;
                return (
                  <button
                    key={proj.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    data-accent={String(index % 5)}
                    className={`notepad-folder-tab${selected ? ' is-active' : ''}`}
                    onClick={() => void selectProject(proj.id)}
                  >
                    <span className="notepad-folder-tab__title">{proj.title}</span>
                    {proj.status === 'archived' && <span className="notepad-folder-tab__tag">Lưu trữ</span>}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className="notepad-folder-tab notepad-folder-tab--new"
              onClick={() => setProjectDialogOpen(true)}
            >
              <span>+ Dự án mới</span>
            </button>
          </div>

          {activeProject && (
            <div className="notepad-sheet" role="tabpanel" aria-label={`Nội dung dự án ${activeProject.title}`}>
              <div className="notepad-sheet-head">
                <div style={{ minWidth: 0 }}>
                  <h2 style={{ margin: 0 }}>{activeProject.title}</h2>
                  {activeProject.goal && (
                    <p className="field-hint" style={{ margin: '4px 0 0' }}>
                      {activeProject.goal}
                    </p>
                  )}
                </div>
                <div className="notepad-sheet-actions">
                  <button type="button" className="primary" onClick={() => setTaskDialogOpen(true)}>
                    + Thêm việc
                  </button>
                  <button type="button" className="secondary" onClick={() => onNavigate('assistant')}>
                    <StaticIcon name="sparkle" size={16} />
                    <span>Lập lịch với Marten</span>
                  </button>
                  <button
                    type="button"
                    className="text-action"
                    disabled={busy}
                    onClick={() => void handleArchiveProject(activeProject)}
                  >
                    {activeProject.status === 'archived' ? 'Khôi phục' : 'Lưu trữ'}
                  </button>
                </div>
              </div>

              <div className="notepad-subnav">
                <div className="projects-view-tabs" role="tablist" aria-label="Góc nhìn dự án">
                  {(
                    [
                      { id: 'list', label: `Danh sách (${tasks.length})` },
                      { id: 'dag', label: 'Sơ đồ phụ thuộc' },
                      { id: 'kanban', label: 'Bảng Kanban' },
                      { id: 'docs', label: `Tài liệu đính kèm (${documents.length})` },
                    ] as const
                  ).map(tabItem => {
                    const selected = viewMode === tabItem.id;
                    return (
                      <button
                        key={tabItem.id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => startTransition(() => setViewMode(tabItem.id))}
                      >
                        {selected && (
                          <m.span
                            layoutId="projects-view-mode-pill"
                            className="projects-view-tabs__pill"
                            transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                            aria-hidden="true"
                          />
                        )}
                        <span className="projects-view-tabs__label">{tabItem.label}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="projects-progress-wrap">
                  <span className="field-hint tabular-nums">
                    Hoàn thành {doneTaskCount}/{tasks.length} việc
                  </span>
                  {tasks.length > 0 && (
                    <div
                      className="projects-progress-track"
                      role="progressbar"
                      aria-label="Tiến độ hoàn thành dự án"
                      aria-valuenow={Math.round((doneTaskCount / tasks.length) * 100)}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <span
                        className="projects-progress-fill"
                        style={{ width: `${Math.round((doneTaskCount / tasks.length) * 100)}%` }}
                      />
                    </div>
                  )}
                </div>
              </div>

              {viewMode === 'list' && (
                <div className="desk-spread desk-spread--wide">
                  <div className="desk-page-left">
                    {tasks.length === 0 ? (
                      <div className="notepad-inline-empty">
                        <p className="field-hint" style={{ margin: 0 }}>
                          Dự án này chưa có công việc nào.
                        </p>
                        <button type="button" className="secondary" onClick={() => setTaskDialogOpen(true)}>
                          + Thêm việc đầu tiên
                        </button>
                      </div>
                    ) : (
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
                                  <span className="task-badge">{priorityLabels[task.priority]}</span>
                                  <span className="task-badge">Dự kiến: {task.estimatedMinutes}p</span>
                                  {task.calibratedMinutes !== null && (
                                    <span
                                      className="task-badge task-badge--bayes"
                                      title="Ước lượng hiệu chỉnh theo dữ liệu tập trung thực tế (Empirical Bayes)"
                                    >
                                      Ước lượng thực tế: {task.calibratedMinutes}p
                                    </span>
                                  )}
                                  {task.dependsOnTaskIds.length > 0 && (
                                    <span className="task-badge">Chờ {task.dependsOnTaskIds.length} việc trước</span>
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
                  </div>

                  <aside className="desk-page-right" aria-label="Tổng quan dự án">
                    <div className="notepad-summary-block">
                      <span className="notepad-summary-label">Tiến độ công việc</span>
                      <div className="notepad-progress-row">
                        <strong>
                          {doneTaskCount}/{tasks.length} việc xong
                        </strong>
                        <span className="field-hint">
                          {tasks.length > 0 ? Math.round((doneTaskCount / tasks.length) * 100) : 0}%
                        </span>
                      </div>
                      <div className="progress-meter" aria-hidden="true">
                        <span
                          style={{
                            width: `${tasks.length > 0 ? Math.round((doneTaskCount / tasks.length) * 100) : 0}%`,
                          }}
                        />
                      </div>
                    </div>

                    <div className="notepad-summary-block">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                        <span className="notepad-summary-label">Tài liệu đính kèm ({documents.length})</span>
                        <button
                          type="button"
                          className="text-action"
                          onClick={() => startTransition(() => setViewMode('docs'))}
                        >
                          Quản lý →
                        </button>
                      </div>
                      {documents.length === 0 ? (
                        <p className="field-hint" style={{ margin: 0 }}>
                          Chưa có tài liệu đính kèm nào.
                        </p>
                      ) : (
                        <ul className="notepad-mini-docs">
                          {documents.slice(0, 4).map(doc => (
                            <li key={doc.id}>
                              <strong>{doc.title}</strong>
                              <span className="field-hint">{doc.chunkCount} đoạn</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <button type="button" className="secondary" onClick={() => onNavigate('assistant')}>
                      <StaticIcon name="sparkle" size={16} />
                      <span>Tạo đề xuất lịch với Marten</span>
                    </button>
                  </aside>
                </div>
              )}

              {viewMode === 'dag' && <TaskDagCanvas tasks={tasks} onToggleDone={t => void handleToggleDone(t)} />}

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
                              {t.calibratedMinutes ?? t.estimatedMinutes}p · Mức tập trung {t.cognitiveLoad}/3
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

              {viewMode === 'docs' && (
                <div className="notepad-docs-pane" aria-label="Tài liệu đính kèm của dự án">
                  <div className="notepad-docs-upload-row">
                    <div>
                      <strong>Tài liệu &amp; ghi chú ngữ cảnh cho "{activeProject.title}"</strong>
                      <p className="field-hint" style={{ margin: '4px 0 0' }}>
                        Đính kèm tệp PDF, DOCX, TXT, MD hoặc ghi chú nhanh để Marten hiểu bối cảnh khi bạn hỏi đáp hoặc lập lịch.
                      </p>
                    </div>
                    <label
                      className="secondary notepad-upload-btn"
                    >
                      <StaticIcon name="upload" size={18} />
                      <span>{busy ? 'Đang xử lý…' : 'Tải tệp lên'}</span>
                      <input
                        type="file"
                        accept=".pdf,.txt,.md,.doc,.docx"
                        disabled={busy}
                        onChange={e => void handleFileUpload(e)}
                        style={{ display: 'none' }}
                      />
                    </label>
                  </div>

                  <form onSubmit={handleAddNote} className="notepad-note-form">
                    <input
                      maxLength={160}
                      value={noteTitle}
                      onChange={e => setNoteTitle(e.target.value)}
                      placeholder="Tiêu đề ghi chú..."
                    />
                    <textarea
                      rows={3}
                      maxLength={50000}
                      value={noteContent}
                      onChange={e => setNoteContent(e.target.value)}
                      placeholder="Dán nội dung đặc tả, yêu cầu hoặc ghi chú cần lưu..."
                    />
                    <div>
                      <button
                        type="submit"
                        className="secondary"
                        disabled={busy || !noteTitle.trim() || !noteContent.trim()}
                      >
                        Lưu ghi chú vào dự án
                      </button>
                    </div>
                  </form>

                  {documents.length === 0 ? (
                    <p className="field-hint">Chưa có tài liệu nào được đính kèm trong dự án này.</p>
                  ) : (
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
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {projectDialogOpen && (
        <Dialog title="Tạo dự án mới" onClose={() => !busy && setProjectDialogOpen(false)}>
          <form onSubmit={handleCreateProject} style={{ display: 'grid', gap: '12px' }}>
            <label>
              Tên dự án
              <input
                autoFocus
                required
                maxLength={160}
                value={projectTitle}
                onChange={e => setProjectTitle(e.target.value)}
                placeholder="Ví dụ: Phát triển tính năng mới Q2"
              />
            </label>
            <label>
              Mục tiêu ngắn
              <input
                maxLength={600}
                value={projectGoal}
                onChange={e => setProjectGoal(e.target.value)}
                placeholder="Mô tả ngắn kết quả bạn muốn đạt được..."
              />
            </label>
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button type="button" className="secondary" disabled={busy} onClick={() => setProjectDialogOpen(false)}>
                Hủy
              </button>
              <button type="submit" className="primary" disabled={busy || !projectTitle.trim()}>
                {busy ? 'Đang tạo…' : 'Tạo dự án'}
              </button>
            </div>
          </form>
        </Dialog>
      )}

      {taskDialogOpen && activeProject && (
        <Dialog title="Thêm việc vào dự án" onClose={() => !busy && setTaskDialogOpen(false)}>
          <form onSubmit={handleCreateTask} style={{ display: 'grid', gap: '12px' }}>
            <label>
              Tên công việc
              <input
                autoFocus
                required
                maxLength={200}
                value={taskTitle}
                onChange={e => setTaskTitle(e.target.value)}
                placeholder="Ví dụ: Thiết kế luồng xác thực người dùng"
              />
            </label>
            <div className="task-create-grid">
              <label>
                Phân loại
                <select value={category} onChange={e => setCategory(e.target.value as TaskCategory)}>
                  {Object.entries(categoryLabels).map(([val, label]) => (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Thời lượng dự kiến (phút)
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
                Mức tập trung (1–3)
                <select
                  value={cognitiveLoad}
                  onChange={e => setCognitiveLoad(Number(e.target.value) as CognitiveLoad)}
                >
                  <option value={1}>1 — Nhẹ</option>
                  <option value={2}>2 — Trung bình</option>
                  <option value={3}>3 — Tập trung sâu</option>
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
                <span className="field-hint">Việc cần làm xong trước (tùy chọn):</span>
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

            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button type="button" className="secondary" disabled={busy} onClick={() => setTaskDialogOpen(false)}>
                Hủy
              </button>
              <button type="submit" className="primary" disabled={busy || !taskTitle.trim()}>
                {busy ? 'Đang thêm…' : 'Thêm công việc'}
              </button>
            </div>
          </form>
        </Dialog>
      )}

      {confirmDeleteDoc && (
        <Dialog title={`Xóa "${confirmDeleteDoc.title}"?`} onClose={() => !busy && setConfirmDeleteDoc(null)}>
          <p>Tài liệu này sẽ bị xóa khỏi dự án.</p>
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
