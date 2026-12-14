import { startTransition, useCallback, useEffect, useId, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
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
import {
  AppSelect,
  Badge,
  Button,
  Card,
  Dialog,
  ErrorMessage,
  Input,
  Label,
  Textarea,
} from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { TaskDagCanvas } from './TaskDagCanvas';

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

const folderStripColors = [
  'bg-primary',
  'bg-chestnut',
  'bg-[var(--chart-energy)]',
  'bg-[var(--chart-3)]',
  'bg-[var(--chart-2)]',
];

export function ProjectsView({
  onNavigate,
  onNotice,
}: {
  onNavigate: (view: string) => void;
  onNotice: (text: string) => void;
}) {
  const projectTitleId = useId();
  const projectGoalId = useId();
  const taskTitleId = useId();
  const taskCategoryId = useId();
  const taskMinutesId = useId();
  const taskCognitiveId = useId();
  const taskPriorityId = useId();

  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [tasks, setTasks] = useState<TaskNode[]>([]);
  const [documents, setDocuments] = useState<RagDocument[]>([]);
  const [viewMode, setViewMode] = useState<SheetViewMode>('list');
  const [showArchived, setShowArchived] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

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
  const pct = tasks.length > 0 ? Math.round((doneTaskCount / tasks.length) * 100) : 0;

  return (
    <section className="grid min-w-0 gap-4" aria-labelledby="projects-heading">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <h1 id="projects-heading" className="m-0 text-2xl font-bold tracking-tight">
            Sổ dự án
          </h1>
          <Badge variant="secondary">{projects.length} dự án</Badge>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {archivedCount > 0 && (
            <Button
              variant="secondary"
              aria-pressed={showArchived}
              onClick={() => setShowArchived(v => !v)}
            >
              {showArchived ? 'Ẩn lưu trữ' : `Đã lưu trữ (${archivedCount})`}
            </Button>
          )}
          <Button onClick={() => setProjectDialogOpen(true)}>+ Dự án mới</Button>
        </div>
      </header>

      <ErrorMessage message={error} retry={() => loadWorkspace(selectedProjectId)} />

      {loading ? (
        <p role="status" className="text-sm text-muted-foreground">
          Đang mở sổ dự án…
        </p>
      ) : visibleProjects.length === 0 ? (
        <Card className="grid max-w-xl justify-items-start gap-3 p-7">
          <h2 className="m-0 text-lg font-bold">Chưa có dự án nào</h2>
          <p className="m-0 text-sm text-muted-foreground">
            Tạo sổ dự án đầu tiên để chia nhỏ đầu việc theo thứ tự ưu tiên, lưu tài liệu đính kèm và xếp lịch cùng Marten.
          </p>
          <Button onClick={() => setProjectDialogOpen(true)}>+ Tạo dự án đầu tiên</Button>
        </Card>
      ) : (
        <div className="grid min-w-0">
          {/* Botanical Paper Notepad — Overlapping Folder Tabs */}
          <div className="relative z-2 flex max-w-full items-end overflow-x-auto px-0.5 pt-1.5">
            <div className="flex items-end" role="tablist" aria-label="Danh sách dự án">
              {visibleProjects.map((proj, index) => {
                const selected = proj.id === activeProject?.id;
                const stripColor = folderStripColors[index % folderStripColors.length];
                return (
                  <button
                    key={proj.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    data-accent={String(index % 5)}
                    onClick={() => void selectProject(proj.id)}
                    className={cn(
                      'relative -ms-2.5 first:ms-0 inline-flex min-h-11 max-w-[240px] shrink-0 items-center gap-2 rounded-t-xl border px-4 pt-2.5 pb-2 text-sm font-semibold whitespace-nowrap transition-all duration-150 cursor-pointer',
                      selected
                        ? 'z-10 translate-y-px border-border border-b-background bg-background text-foreground shadow-[0_-4px_12px_rgba(0,0,0,0.06)]'
                        : 'z-1 border-border bg-secondary text-foreground shadow-[-2px_-1px_6px_rgba(0,0,0,0.05)] hover:z-5 hover:-translate-y-0.5 hover:bg-card',
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        'absolute top-0 h-[3px] rounded-full transition-opacity',
                        stripColor,
                        selected ? 'inset-x-1.5 opacity-100' : 'inset-x-2.5 opacity-65',
                      )}
                    />
                    <span className="truncate">{proj.title}</span>
                    {proj.status === 'archived' && (
                      <Badge variant="outline" className="px-1.5 py-0 text-[10px]">
                        Lưu trữ
                      </Badge>
                    )}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setProjectDialogOpen(true)}
              className="ms-1 inline-flex min-h-10 shrink-0 items-center rounded-t-xl border border-dashed border-border bg-background px-3.5 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-card cursor-pointer"
            >
              <span>+ Dự án mới</span>
            </button>
          </div>

          {activeProject && (
            <div
              role="tabpanel"
              aria-label={`Nội dung dự án ${activeProject.title}`}
              className="relative z-5 grid min-w-0 gap-4 rounded-b-2xl rounded-tr-2xl border border-border bg-background p-5 shadow-xs sm:p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="m-0 text-xl font-bold tracking-tight">{activeProject.title}</h2>
                  {activeProject.goal && <p className="mt-1 mb-0 text-sm text-muted-foreground">{activeProject.goal}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" onClick={() => setTaskDialogOpen(true)}>
                    + Thêm việc
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => onNavigate('assistant')}>
                    <StaticIcon name="sparkle" size={15} />
                    <span>Lập lịch với Marten</span>
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => void handleArchiveProject(activeProject)}
                  >
                    {activeProject.status === 'archived' ? 'Khôi phục' : 'Lưu trữ'}
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
                <div
                  className="relative inline-flex flex-wrap gap-1 rounded-xl border border-border bg-secondary p-1"
                  role="tablist"
                  aria-label="Góc nhìn dự án"
                >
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
                        className={cn(
                          'relative z-10 min-h-9 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                          selected ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {selected && (
                          <m.span
                            layoutId="projects-view-mode-pill"
                            className="absolute inset-0 -z-10 rounded-lg border border-border bg-background shadow-xs"
                            transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                            aria-hidden="true"
                          />
                        )}
                        <span className="relative z-10">{tabItem.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="inline-flex items-center gap-2.5">
                  <span className="text-xs text-muted-foreground tabular-nums">
                    Hoàn thành {doneTaskCount}/{tasks.length} việc
                  </span>
                  {tasks.length > 0 && (
                    <div
                      className="h-2 w-24 overflow-hidden rounded-full border border-border bg-secondary"
                      role="progressbar"
                      aria-label="Tiến độ hoàn thành dự án"
                      aria-valuenow={pct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <span
                        className="block h-full rounded-full bg-primary transition-[width] duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  )}
                </div>
              </div>

              {viewMode === 'list' && (
                <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(260px,0.85fr)] lg:gap-0">
                  <div className="grid min-w-0 gap-3 lg:pr-8">
                    {tasks.length === 0 ? (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-card/50 p-4">
                        <p className="m-0 text-sm text-muted-foreground">Dự án này chưa có công việc nào.</p>
                        <Button variant="secondary" size="sm" onClick={() => setTaskDialogOpen(true)}>
                          + Thêm việc đầu tiên
                        </Button>
                      </div>
                    ) : (
                      <ul className="m-0 grid list-none gap-2 p-0">
                        {tasks.map(task => (
                          <li
                            key={task.id}
                            data-status={task.status}
                            className="flex items-start justify-between gap-3 rounded-xl border border-border bg-card/60 px-3.5 py-3 transition-colors hover:bg-card"
                          >
                            <div className="flex min-w-0 items-start gap-3">
                              <button
                                type="button"
                                className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-foreground transition-colors hover:bg-secondary cursor-pointer"
                                aria-label={task.status === 'done' ? `Mở lại ${task.title}` : `Hoàn thành ${task.title}`}
                                aria-pressed={task.status === 'done'}
                                onClick={() => void handleToggleDone(task)}
                              >
                                <AnimatedActionIcon name="checkBox" size={17} active={task.status === 'done'} />
                              </button>
                              <div className="min-w-0">
                                <strong
                                  className={cn(
                                    'block text-sm font-semibold text-foreground',
                                    task.status === 'done' && 'line-through text-muted-foreground',
                                  )}
                                >
                                  {task.title}
                                </strong>
                                <div className="mt-1.5 flex flex-wrap gap-1.5">
                                  <Badge variant="outline">{categoryLabels[task.category]}</Badge>
                                  <Badge variant="secondary">{priorityLabels[task.priority]}</Badge>
                                  <Badge variant="secondary">Dự kiến: {task.estimatedMinutes}p</Badge>
                                  {task.calibratedMinutes !== null && (
                                    <Badge
                                      variant="chestnut"
                                      title="Ước lượng hiệu chỉnh theo dữ liệu tập trung thực tế (Empirical Bayes)"
                                    >
                                      Ước lượng thực tế: {task.calibratedMinutes}p
                                    </Badge>
                                  )}
                                  {task.dependsOnTaskIds.length > 0 && (
                                    <Badge variant="outline">Chờ {task.dependsOnTaskIds.length} việc trước</Badge>
                                  )}
                                </div>
                              </div>
                            </div>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Xóa công việc ${task.title}`}
                              disabled={busy}
                              onClick={() => void handleDeleteTask(task.id)}
                            >
                              <AnimatedActionIcon name="trash2" size={17} />
                            </Button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <aside
                    className="grid min-w-0 gap-4 border-t border-border pt-5 lg:border-t-0 lg:border-l lg:pl-8 lg:pt-0"
                    aria-label="Tổng quan dự án"
                  >
                    <Card className="grid gap-2 p-4">
                      <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Tiến độ công việc
                      </span>
                      <div className="flex items-baseline justify-between gap-2 tabular-nums">
                        <strong className="text-lg font-bold">
                          {doneTaskCount}/{tasks.length} việc xong
                        </strong>
                        <span className="text-xs font-semibold text-muted-foreground">{pct}%</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-background border border-border" aria-hidden="true">
                        <span className="block h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${pct}%` }} />
                      </div>
                    </Card>

                    <Card className="grid gap-2.5 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Tài liệu đính kèm ({documents.length})
                        </span>
                        <Button
                          variant="link"
                          size="sm"
                          className="h-auto p-0 text-xs"
                          onClick={() => startTransition(() => setViewMode('docs'))}
                        >
                          Quản lý →
                        </Button>
                      </div>
                      {documents.length === 0 ? (
                        <p className="m-0 text-xs text-muted-foreground">Chưa có tài liệu đính kèm nào.</p>
                      ) : (
                        <ul className="m-0 grid gap-2 list-none p-0">
                          {documents.slice(0, 4).map(doc => (
                            <li
                              key={doc.id}
                              className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background px-2.5 py-2 text-xs"
                            >
                              <strong className="truncate font-medium">{doc.title}</strong>
                              <span className="shrink-0 text-muted-foreground tabular-nums">{doc.chunkCount} đoạn</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </Card>

                    <Button variant="secondary" onClick={() => onNavigate('assistant')}>
                      <StaticIcon name="sparkle" size={16} />
                      <span>Tạo đề xuất lịch với Marten</span>
                    </Button>
                  </aside>
                </div>
              )}

              {viewMode === 'dag' && <TaskDagCanvas tasks={tasks} onToggleDone={t => void handleToggleDone(t)} />}

              {viewMode === 'kanban' && (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {statusColumns.map(col => {
                    const colTasks = tasks.filter(t => t.status === col.status);
                    return (
                      <div key={col.status} className="grid content-start gap-2.5 rounded-xl border border-border bg-card p-3">
                        <div className="flex items-center justify-between border-b border-border pb-2 text-xs font-bold text-foreground">
                          <span>{col.label}</span>
                          <Badge variant="secondary">{colTasks.length}</Badge>
                        </div>
                        {colTasks.map(t => (
                          <article key={t.id} className="grid gap-2 rounded-xl border border-border bg-background p-3 shadow-xs">
                            <strong className="text-sm font-semibold leading-snug">{t.title}</strong>
                            <span className="text-xs text-muted-foreground tabular-nums">
                              {t.calibratedMinutes ?? t.estimatedMinutes}p · Mức tập trung {t.cognitiveLoad}/3
                            </span>
                            <AppSelect
                              ariaLabel={`Đổi trạng thái ${t.title}`}
                              value={t.status}
                              disabled={busy}
                              onValueChange={val => void handleChangeStatus(t, val as TaskDagStatus)}
                              options={statusColumns.map(opt => ({ value: opt.status, label: opt.label }))}
                            />
                          </article>
                        ))}
                      </div>
                    );
                  })}
                </div>
              )}

              {viewMode === 'docs' && (
                <div className="grid gap-4" aria-label="Tài liệu đính kèm của dự án">
                  <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div className="min-w-0 flex-1">
                      <strong className="text-sm font-semibold">
                        Tài liệu &amp; ghi chú ngữ cảnh cho "{activeProject.title}"
                      </strong>
                      <p className="mt-1 mb-0 text-xs text-muted-foreground">
                        Đính kèm tệp PDF, DOCX, TXT, MD hoặc ghi chú nhanh để Marten hiểu bối cảnh khi bạn hỏi đáp hoặc lập lịch.
                      </p>
                    </div>
                    <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-border bg-background px-3.5 text-sm font-semibold text-foreground shadow-xs transition-colors hover:bg-secondary">
                      <StaticIcon name="upload" size={16} />
                      <span>{busy ? 'Đang xử lý…' : 'Tải tệp lên'}</span>
                      <input
                        type="file"
                        accept=".pdf,.txt,.md,.doc,.docx"
                        disabled={busy}
                        onChange={e => void handleFileUpload(e)}
                        className="sr-only"
                      />
                    </label>
                  </Card>

                  <Card className="p-4">
                    <form onSubmit={handleAddNote} className="grid gap-2.5">
                      <Input
                        maxLength={160}
                        value={noteTitle}
                        onChange={e => setNoteTitle(e.target.value)}
                        placeholder="Tiêu đề ghi chú..."
                        aria-label="Tiêu đề ghi chú"
                      />
                      <Textarea
                        rows={3}
                        maxLength={50000}
                        value={noteContent}
                        onChange={e => setNoteContent(e.target.value)}
                        placeholder="Dán nội dung đặc tả, yêu cầu hoặc ghi chú cần lưu..."
                        aria-label="Nội dung ghi chú"
                      />
                      <div>
                        <Button
                          type="submit"
                          variant="secondary"
                          disabled={busy || !noteTitle.trim() || !noteContent.trim()}
                        >
                          Lưu ghi chú vào dự án
                        </Button>
                      </div>
                    </form>
                  </Card>

                  {documents.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Chưa có tài liệu nào được đính kèm trong dự án này.</p>
                  ) : (
                    <ul className="m-0 grid max-h-64 gap-2 overflow-y-auto list-none p-0">
                      {documents.map(doc => (
                        <li
                          key={doc.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm"
                        >
                          <div className="min-w-0">
                            <strong className="block truncate font-semibold">{doc.title}</strong>
                            <span className="text-xs text-muted-foreground">
                              {doc.sourceType} · {doc.chunkCount} đoạn
                            </span>
                          </div>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Xóa tài liệu ${doc.title}`}
                            disabled={busy}
                            onClick={() => setConfirmDeleteDoc(doc)}
                          >
                            <AnimatedActionIcon name="trash2" size={16} />
                          </Button>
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
          <form onSubmit={handleCreateProject} className="grid gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor={projectTitleId}>Tên dự án</Label>
              <Input
                id={projectTitleId}
                autoFocus
                required
                maxLength={160}
                value={projectTitle}
                onChange={e => setProjectTitle(e.target.value)}
                placeholder="Ví dụ: Phát triển tính năng mới Q2"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={projectGoalId}>Mục tiêu ngắn</Label>
              <Input
                id={projectGoalId}
                maxLength={600}
                value={projectGoal}
                onChange={e => setProjectGoal(e.target.value)}
                placeholder="Mô tả ngắn kết quả bạn muốn đạt được..."
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="secondary" disabled={busy} onClick={() => setProjectDialogOpen(false)}>
                Hủy
              </Button>
              <Button type="submit" disabled={busy || !projectTitle.trim()}>
                {busy ? 'Đang tạo…' : 'Tạo dự án'}
              </Button>
            </div>
          </form>
        </Dialog>
      )}

      {taskDialogOpen && activeProject && (
        <Dialog title="Thêm việc vào dự án" onClose={() => !busy && setTaskDialogOpen(false)}>
          <form onSubmit={handleCreateTask} className="grid gap-3.5">
            <div className="grid gap-1.5">
              <Label htmlFor={taskTitleId}>Tên công việc</Label>
              <Input
                id={taskTitleId}
                autoFocus
                required
                maxLength={200}
                value={taskTitle}
                onChange={e => setTaskTitle(e.target.value)}
                placeholder="Ví dụ: Thiết kế luồng xác thực người dùng"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor={taskCategoryId}>Phân loại</Label>
                <AppSelect
                  id={taskCategoryId}
                  value={category}
                  onValueChange={val => setCategory(val as TaskCategory)}
                  options={Object.entries(categoryLabels).map(([val, label]) => ({ value: val, label }))}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor={taskMinutesId}>Thời lượng dự kiến (phút)</Label>
                <Input
                  id={taskMinutesId}
                  type="number"
                  min={5}
                  max={600}
                  step={5}
                  value={estimatedMinutes}
                  onChange={e => setEstimatedMinutes(Math.max(5, Number(e.target.value) || 25))}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor={taskCognitiveId}>Mức tập trung (1–3)</Label>
                <AppSelect
                  id={taskCognitiveId}
                  value={String(cognitiveLoad)}
                  onValueChange={val => setCognitiveLoad(Number(val) as CognitiveLoad)}
                  options={[
                    { value: '1', label: '1 — Nhẹ' },
                    { value: '2', label: '2 — Trung bình' },
                    { value: '3', label: '3 — Tập trung sâu' },
                  ]}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor={taskPriorityId}>Ưu tiên</Label>
                <AppSelect
                  id={taskPriorityId}
                  value={priority}
                  onValueChange={val => setPriority(val as PlannerPriority)}
                  options={[
                    { value: 'low', label: 'Thấp' },
                    { value: 'medium', label: 'Vừa' },
                    { value: 'high', label: 'Cao' },
                  ]}
                />
              </div>
            </div>

            {tasks.length > 0 && (
              <div>
                <span className="text-xs font-medium text-muted-foreground">Việc cần làm xong trước (tùy chọn):</span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {tasks.map(candidate => {
                    const pressed = dependsOnIds.includes(candidate.id);
                    return (
                      <button
                        key={candidate.id}
                        type="button"
                        aria-pressed={pressed}
                        onClick={() =>
                          setDependsOnIds(prev =>
                            pressed ? prev.filter(id => id !== candidate.id) : [...prev, candidate.id],
                          )
                        }
                        className={cn(
                          'inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer',
                          pressed
                            ? 'border-primary bg-primary/12 text-foreground font-semibold'
                            : 'border-border bg-background text-muted-foreground hover:bg-secondary',
                        )}
                      >
                        {candidate.title}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <Button variant="secondary" disabled={busy} onClick={() => setTaskDialogOpen(false)}>
                Hủy
              </Button>
              <Button type="submit" disabled={busy || !taskTitle.trim()}>
                {busy ? 'Đang thêm…' : 'Thêm công việc'}
              </Button>
            </div>
          </form>
        </Dialog>
      )}

      {confirmDeleteDoc && (
        <Dialog title={`Xóa "${confirmDeleteDoc.title}"?`} onClose={() => !busy && setConfirmDeleteDoc(null)}>
          <p className="m-0 text-sm text-muted-foreground">Tài liệu này sẽ bị xóa khỏi dự án.</p>
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="secondary" disabled={busy} onClick={() => setConfirmDeleteDoc(null)}>
              Giữ lại
            </Button>
            <Button
              variant="destructive"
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
            </Button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
