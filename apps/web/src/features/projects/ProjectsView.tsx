import { startTransition, useCallback, useEffect, useId, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { LayoutGroup, m } from 'motion/react';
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
import { MartenMeadowCluster } from '../../shared/components/botanical/PineGrassAccents';
import { AnimatedActionIcon } from '../../shared/components/icons/AnimatedActionIcon';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import {
  AppSelect,
  Badge,
  Button,
  Dialog,
  ErrorMessage,
  Input,
  Label,
  Sheet,
  Textarea,
} from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { UI_SPRING } from '../../shared/lib/motion';
import { setReplanHandoff } from '../assistance/public-api';
import { TaskDagCanvas } from './TaskDagCanvas';

type SheetViewMode = 'list' | 'kanban' | 'dag' | 'docs';

const categoryLabels: Record<TaskCategory, string> = {
  coding: 'Lập trình',
  reading: 'Đọc tài liệu',
  writing: 'Viết lách',
  deep_work: 'Tập trung sâu',
  admin: 'Quản trị',
};

const priorityLabels: Record<PlannerPriority, string> = {
  low: 'Thấp',
  medium: 'Vừa',
  high: 'Cao',
};

const statusColumns: Array<{ status: TaskDagStatus; label: string; dotClass: string }> = [
  { status: 'in_progress', label: 'Đang làm', dotClass: 'bg-primary' },
  { status: 'todo', label: 'Cần làm', dotClass: 'bg-muted-foreground/60' },
  { status: 'blocked', label: 'Đang chờ', dotClass: 'bg-chestnut' },
  { status: 'done', label: 'Hoàn thành', dotClass: 'bg-emerald-500' },
];

const projectDotColors = [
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

  // Right Side-Drawer state for inspecting & editing an existing task
  const [inspectTask, setInspectTask] = useState<TaskNode | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editStatus, setEditStatus] = useState<TaskDagStatus>('todo');
  const [editCategory, setEditCategory] = useState<TaskCategory>('deep_work');
  const [editMinutes, setEditMinutes] = useState(25);
  const [editPriority, setEditPriority] = useState<PlannerPriority>('medium');
  const [editLoad, setEditLoad] = useState<CognitiveLoad>(2);
  const [editDeps, setEditDeps] = useState<string[]>([]);

  const [noteDialogOpen, setNoteDialogOpen] = useState(false);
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
      setInspectTask(null);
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

  const openTaskSheet = (task: TaskNode) => {
    setInspectTask(task);
    setEditTitle(task.title);
    setEditStatus(task.status);
    setEditCategory(task.category);
    setEditMinutes(task.estimatedMinutes);
    setEditPriority(task.priority);
    setEditLoad(task.cognitiveLoad);
    setEditDeps(task.dependsOnTaskIds);
  };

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

  async function handleSaveInspectedTask(event: FormEvent) {
    event.preventDefault();
    if (!inspectTask || !editTitle.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const { task: updated } = await updateTask(inspectTask.id, {
        title: editTitle.trim(),
        status: editStatus,
        category: editCategory,
        estimatedMinutes: editMinutes,
        priority: editPriority,
        cognitiveLoad: editLoad,
        dependsOnTaskIds: editDeps,
      });
      setTasks(prev => prev.map(item => (item.id === inspectTask.id ? updated : item)));
      setInspectTask(null);
      onNotice(`Đã cập nhật "${updated.title}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu thay đổi công việc.');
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
      if (inspectTask?.id === taskId) setInspectTask(null);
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
      setNoteDialogOpen(false);
      onNotice(`Đã lưu ghi chú "${document.title}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được ghi chú.');
    } finally {
      setBusy(false);
    }
  }

  const doneTaskCount = tasks.filter(t => t.status === 'done').length;
  const pct = tasks.length > 0 ? Math.round((doneTaskCount / tasks.length) * 100) : 0;

  return (
    <section className="flex flex-1 flex-col min-w-0" aria-labelledby="projects-heading">
      <WorkspaceHeader
        icon="projects"
        title="Sổ dự án"
        headingId="projects-heading"
        guide={{
          summary: 'Quản lý từng dự án theo dạng tệp notepad, theo dõi đầu việc ưu tiên và lưu tài liệu tham khảo riêng cho dự án.',
          steps: [
            'Bấm + Dự án mới hoặc chọn tên dự án trên dải tab phía trên.',
            'Thêm đầu việc vào danh sách hoặc chuyển sang chế độ Bảng / Sơ đồ phụ thuộc.',
            'Đính kèm tài liệu hoặc ghi chú ở khung bên dưới để Trợ lý Marten đọc cùng.',
          ],
          tip: 'Mẹo: Bấm vào bất kỳ đầu việc nào để mở bảng chi tiết hoặc bắt đầu phiên tập trung ngay.',
        }}
        badge={<Badge variant="secondary">{projects.length} dự án</Badge>}
        actions={
          <div className="flex items-center gap-2">
            {archivedCount > 0 && (
              <Button variant="ghost" size="sm" aria-pressed={showArchived} onClick={() => setShowArchived(v => !v)}>
                {showArchived ? 'Ẩn lưu trữ' : `Lưu trữ (${archivedCount})`}
              </Button>
            )}
            <Button size="sm" onClick={() => setProjectDialogOpen(true)}>
              + Dự án mới
            </Button>
          </div>
        }
      />

      {error && (
        <div className="border-b border-border px-5 py-2.5">
          <ErrorMessage message={error} retry={() => loadWorkspace(selectedProjectId)} />
        </div>
      )}

      {loading ? (
        <p role="status" className="p-5 text-[13px] text-muted-foreground">
          Đang mở sổ dự án…
        </p>
      ) : visibleProjects.length === 0 ? (
        <div className="mx-auto my-5 grid w-full max-w-[1360px] px-4 sm:px-6">
          <div className="grid max-w-lg justify-items-start gap-3 rounded-[2px] border border-dashed border-border p-6">
            <div className="flex flex-col items-start gap-1">
              <h2 className="m-0 text-sm font-semibold">Chưa có dự án nào</h2>
              <MartenMeadowCluster />
            </div>
            <p className="m-0 text-[13px] text-muted-foreground">
              Tạo sổ dự án đầu tiên để chia nhỏ đầu việc theo thứ tự ưu tiên, lưu tài liệu đính kèm và xếp lịch cùng Marten.
            </p>
            <Button size="sm" onClick={() => setProjectDialogOpen(true)}>
              + Tạo dự án đầu tiên
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col min-w-0">
          {/* Flat 34px Figma / Obsidian Style Horizontal Project Tab Strip */}
          <LayoutGroup id="projects-tabs">
            <div className="flex items-end gap-1 overflow-x-auto border-b border-border bg-muted/35 px-3 pt-1.5 sm:px-5">
              <div className="flex items-end gap-0.5" role="tablist" aria-label="Danh sách dự án">
                {visibleProjects.map((proj, index) => {
                  const selected = proj.id === activeProject?.id;
                  const dotColor = projectDotColors[index % projectDotColors.length];
                  return (
                    <button
                      key={proj.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => void selectProject(proj.id)}
                      className={cn(
                        'relative inline-flex h-8 max-w-[220px] shrink-0 items-center gap-2 rounded-t-[2px] border-x border-t px-3 text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25',
                        selected
                          ? '-mb-px z-10 border-border border-b-background bg-background text-foreground'
                          : 'border-transparent bg-transparent text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                      )}
                    >
                      {selected && (
                        <m.span
                          layoutId="project-tab-indicator"
                          transition={UI_SPRING}
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-2 top-0 h-0.5 rounded-full bg-primary"
                        />
                      )}
                      <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', dotColor)} aria-hidden="true" />
                      <span className="truncate">{proj.title}</span>
                      {proj.status === 'archived' && (
                        <Badge variant="outline" className="h-4 px-1 text-[10px]">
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
                aria-label="Tạo dự án nhanh"
                title="Tạo dự án mới"
                className="mb-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
              >
                <StaticIcon name="plus" size={14} />
              </button>
            </div>
          </LayoutGroup>

          {activeProject && (
            <div
              role="tabpanel"
              aria-label={`Nội dung dự án ${activeProject.title}`}
              className="flex flex-1 flex-col min-w-0"
            >
              {/* Single Unified 40px Project Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-1.5 sm:px-5">
                <LayoutGroup id="projects-mode-switch">
                  <div className="flex items-center gap-1" role="tablist" aria-label="Góc nhìn dự án">
                    {(
                      [
                        { id: 'list', label: `Danh sách (${tasks.length})` },
                        { id: 'kanban', label: 'Bảng Kanban' },
                        { id: 'dag', label: 'Sơ đồ phụ thuộc' },
                        { id: 'docs', label: `Tài liệu (${documents.length})` },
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
                            'relative inline-flex h-8 items-center rounded-[2px] px-2.5 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25',
                            selected
                              ? 'text-foreground'
                              : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground',
                          )}
                        >
                          {selected && (
                            <m.span
                              layoutId="project-mode-pill"
                              transition={UI_SPRING}
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 rounded-[2px] bg-muted"
                            />
                          )}
                          <span className="relative z-10">{tabItem.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </LayoutGroup>

                <div className="flex flex-wrap items-center gap-2">
                  {tasks.length > 0 && (
                    <div className="hidden items-center gap-2 sm:inline-flex" title={activeProject.goal ?? undefined}>
                      <span className="font-mono text-xs text-muted-foreground tabular-nums">
                        {doneTaskCount}/{tasks.length}
                      </span>
                      <div
                        className="h-1.5 w-16 overflow-hidden rounded-full bg-muted"
                        role="progressbar"
                        aria-label="Tiến độ hoàn thành dự án"
                        aria-valuenow={pct}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <span className="block h-full bg-primary transition-[width] duration-300" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  )}

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      const openTasks = tasks.filter(t => t.status !== 'done').length;
                      const docsNote = documents.length > 0 ? ` dựa trên ${documents.length} tài liệu đính kèm` : '';
                      const prompt =
                        openTasks > 0
                          ? `Hãy sắp xếp ${openTasks} đầu việc còn mở của dự án "${activeProject.title}"${docsNote} theo thứ tự ưu tiên và giữ nguyên khung giờ thói quen cố định.`
                          : `Hãy chia nhỏ bước làm và lập lịch cho dự án "${activeProject.title}"${docsNote}, giữ nguyên khung giờ thói quen cố định.`;
                      setReplanHandoff({
                        projectId: activeProject.id,
                        prompt,
                        autoRun: false,
                      });
                      onNavigate('assistant');
                    }}
                  >
                    <StaticIcon name="sparkle" size={13} />
                    <span>Lập lịch với Marten</span>
                  </Button>
                  <Button size="sm" onClick={() => setTaskDialogOpen(true)}>
                    + Thêm việc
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

              {activeProject.goal && (
                <div className="border-b border-border/60 bg-muted/15 px-5 py-1.5 text-xs text-muted-foreground">
                  {activeProject.goal}
                </div>
              )}

              {/* View 1: Grouped Linear Issue Rows + Side-Drawer */}
              {viewMode === 'list' && (
                <div className="mx-auto w-full max-w-[1360px] flex-1 min-w-0">
                  {tasks.length === 0 ? (
                    <div className="m-5 flex flex-wrap items-center justify-between gap-3 rounded-[2px] border border-dashed border-border p-5">
                      <div className="flex items-center gap-3">
                        <MartenMeadowCluster />
                        <p className="m-0 text-sm text-muted-foreground">Dự án này chưa có công việc nào.</p>
                      </div>
                      <Button variant="secondary" size="sm" onClick={() => setTaskDialogOpen(true)}>
                        + Thêm việc đầu tiên
                      </Button>
                    </div>
                  ) : (
                    <div>
                      {statusColumns.map(group => {
                        const groupTasks = tasks.filter(t => t.status === group.status);
                        if (groupTasks.length === 0) return null;
                        return (
                          <div key={group.status}>
                            <div className="flex h-8 items-center gap-2 border-b border-border bg-muted/25 px-5">
                              <span className={cn('h-1.5 w-1.5 rounded-full', group.dotClass)} aria-hidden="true" />
                              <h2 className="m-0 text-xs font-medium text-muted-foreground">{group.label}</h2>
                              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                                {groupTasks.length}
                              </span>
                            </div>
                            <ul className="m-0 list-none p-0">
                              {groupTasks.map(task => (
                                <li
                                  key={task.id}
                                  data-status={task.status}
                                  className="group flex min-h-12 items-center justify-between gap-3 border-b border-border/60 px-5 py-2 transition-colors hover:bg-muted/40"
                                >
                                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                                    <button
                                      type="button"
                                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
                                      aria-label={
                                        task.status === 'done' ? `Mở lại ${task.title}` : `Hoàn thành ${task.title}`
                                      }
                                      aria-pressed={task.status === 'done'}
                                      onClick={() => void handleToggleDone(task)}
                                    >
                                      <AnimatedActionIcon name="checkBox" size={16} active={task.status === 'done'} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openTaskSheet(task)}
                                      className={cn(
                                        'min-w-0 flex-1 truncate text-left text-sm font-medium transition-colors cursor-pointer hover:text-primary',
                                        task.status === 'done'
                                          ? 'line-through text-muted-foreground'
                                          : 'text-foreground',
                                      )}
                                    >
                                      {task.title}
                                    </button>
                                  </div>

                                  <div className="flex shrink-0 items-center gap-2">
                                    {task.dependsOnTaskIds.length > 0 && (
                                      <span className="hidden text-[11px] text-muted-foreground sm:inline">
                                        Chờ {task.dependsOnTaskIds.length}
                                      </span>
                                    )}
                                    <Badge variant="outline" dot>
                                      {categoryLabels[task.category]}
                                    </Badge>
                                    <Badge variant="secondary" className="hidden sm:inline-flex">
                                      {priorityLabels[task.priority]}
                                    </Badge>
                                    <span
                                      className="w-12 text-right font-mono text-xs text-muted-foreground tabular-nums"
                                      title={
                                        task.calibratedMinutes !== null
                                          ? `Dự kiến ${task.estimatedMinutes}p · Gợi ý theo nhịp thực tế ${task.calibratedMinutes}p`
                                          : undefined
                                      }
                                    >
                                      {task.calibratedMinutes ?? task.estimatedMinutes}p
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteTask(task.id)}
                                      aria-label={`Xóa công việc ${task.title}`}
                                      disabled={busy}
                                      className="inline-flex h-6 w-6 items-center justify-center rounded text-muted-foreground opacity-60 transition-opacity hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100 focus-visible:opacity-100 cursor-pointer"
                                    >
                                      <AnimatedActionIcon name="trash2" size={14} />
                                    </button>
                                  </div>
                                </li>
                              ))}
                            </ul>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* View 2: Dependency DAG */}
              {viewMode === 'dag' && (
                <div className="p-4 sm:p-5">
                  <TaskDagCanvas tasks={tasks} onToggleDone={t => void handleToggleDone(t)} />
                </div>
              )}

              {/* View 3: Minimal 4-Column Kanban */}
              {viewMode === 'kanban' && (
                <div className="grid flex-1 divide-y divide-border sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
                  {statusColumns.map(col => {
                    const colTasks = tasks.filter(t => t.status === col.status);
                    return (
                      <div key={col.status} className="flex flex-col gap-2 p-3">
                        <div className="flex items-center justify-between px-1 pb-1">
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
                            <span className={cn('h-1.5 w-1.5 rounded-full', col.dotClass)} aria-hidden="true" />
                            {col.label}
                          </span>
                          <span className="font-mono text-xs text-muted-foreground tabular-nums">{colTasks.length}</span>
                        </div>
                        {colTasks.map(t => (
                          <article
                            key={t.id}
                            className="grid gap-2 rounded-[2px] border border-border bg-card p-3 transition-colors hover:border-foreground/20"
                          >
                            <button
                              type="button"
                              onClick={() => openTaskSheet(t)}
                              className="text-left text-[13px] font-medium leading-snug text-foreground hover:text-primary cursor-pointer"
                            >
                              {t.title}
                            </button>
                            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
                              <span className="font-mono">{t.calibratedMinutes ?? t.estimatedMinutes}p</span>
                              <span>Tập trung {t.cognitiveLoad}/3</span>
                            </div>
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

              {/* View 4: Flat Document List + Dialog Note Composer */}
              {viewMode === 'docs' && (
                <div className="flex flex-1 flex-col min-w-0" aria-label="Tài liệu đính kèm của dự án">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/20 px-5 py-3">
                    <p className="m-0 text-xs text-muted-foreground">
                      Đính kèm PDF, DOCX, TXT, MD hoặc ghi chú để Marten tham chiếu khi lập lịch và hỏi đáp.
                    </p>
                    <div className="flex items-center gap-2">
                      <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[2px] border border-border bg-background px-3 text-[13px] font-medium text-foreground transition-colors hover:bg-muted/70">
                        <StaticIcon name="upload" size={14} />
                        <span>{busy ? 'Đang xử lý…' : 'Tải tệp lên'}</span>
                        <input
                          type="file"
                          accept=".pdf,.txt,.md,.doc,.docx"
                          disabled={busy}
                          onChange={e => void handleFileUpload(e)}
                          className="sr-only"
                        />
                      </label>
                      <Button size="sm" variant="secondary" onClick={() => setNoteDialogOpen(true)}>
                        + Viết ghi chú
                      </Button>
                    </div>
                  </div>

                  {documents.length === 0 ? (
                    <p className="p-5 text-[13px] text-muted-foreground">
                      Chưa có tài liệu nào được đính kèm trong dự án này.
                    </p>
                  ) : (
                    <ul className="m-0 list-none p-0">
                      {documents.map(doc => (
                        <li
                          key={doc.id}
                          className="flex h-11 items-center justify-between gap-3 border-b border-border/60 px-5 text-[13px] transition-colors hover:bg-muted/40"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="truncate font-medium text-foreground">{doc.title}</span>
                            <Badge variant="outline">{doc.sourceType}</Badge>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="font-mono text-xs text-muted-foreground tabular-nums">
                              {doc.chunkCount} đoạn
                            </span>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Xóa tài liệu ${doc.title}`}
                              disabled={busy}
                              onClick={() => setConfirmDeleteDoc(doc)}
                            >
                              <AnimatedActionIcon name="trash2" size={14} />
                            </Button>
                          </div>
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

      {/* Right Side-Drawer: Task Inspector & Editor */}
      <Sheet
        open={Boolean(inspectTask)}
        onClose={() => !busy && setInspectTask(null)}
        title={inspectTask ? inspectTask.title : 'Chi tiết công việc'}
        description="Chỉnh sửa thông số ước lượng và phụ thuộc công việc"
      >
        {inspectTask && (
          <form onSubmit={handleSaveInspectedTask} className="grid gap-3.5">
            <div className="grid gap-1.5">
              <Label htmlFor="sheet-task-title">Tên công việc</Label>
              <Input
                id="sheet-task-title"
                required
                maxLength={200}
                value={editTitle}
                onChange={e => setEditTitle(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="sheet-task-status">Trạng thái</Label>
                <AppSelect
                  id="sheet-task-status"
                  value={editStatus}
                  onValueChange={val => setEditStatus(val as TaskDagStatus)}
                  options={statusColumns.map(opt => ({ value: opt.status, label: opt.label }))}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="sheet-task-category">Phân loại</Label>
                <AppSelect
                  id="sheet-task-category"
                  value={editCategory}
                  onValueChange={val => setEditCategory(val as TaskCategory)}
                  options={Object.entries(categoryLabels).map(([val, label]) => ({ value: val, label }))}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="sheet-task-minutes">Thời lượng (phút)</Label>
                <Input
                  id="sheet-task-minutes"
                  type="number"
                  min={5}
                  max={600}
                  step={5}
                  value={editMinutes}
                  onChange={e => setEditMinutes(Math.max(5, Number(e.target.value) || 25))}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="sheet-task-priority">Ưu tiên</Label>
                <AppSelect
                  id="sheet-task-priority"
                  value={editPriority}
                  onValueChange={val => setEditPriority(val as PlannerPriority)}
                  options={[
                    { value: 'low', label: 'Thấp' },
                    { value: 'medium', label: 'Vừa' },
                    { value: 'high', label: 'Cao' },
                  ]}
                />
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="sheet-task-load">Mức tập trung (1–3)</Label>
              <AppSelect
                id="sheet-task-load"
                value={String(editLoad)}
                onValueChange={val => setEditLoad(Number(val) as CognitiveLoad)}
                options={[
                  { value: '1', label: '1 — Nhẹ' },
                  { value: '2', label: '2 — Trung bình' },
                  { value: '3', label: '3 — Tập trung sâu' },
                ]}
              />
            </div>

            {tasks.filter(t => t.id !== inspectTask.id).length > 0 && (
              <div className="grid gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">Phụ thuộc việc làm trước:</span>
                <div className="flex flex-wrap gap-1.5">
                  {tasks
                    .filter(t => t.id !== inspectTask.id)
                    .map(candidate => {
                      const pressed = editDeps.includes(candidate.id);
                      return (
                        <button
                          key={candidate.id}
                          type="button"
                          aria-pressed={pressed}
                          onClick={() =>
                            setEditDeps(prev =>
                              pressed ? prev.filter(id => id !== candidate.id) : [...prev, candidate.id],
                            )
                          }
                          className={cn(
                            'inline-flex h-7 items-center rounded-[2px] border px-2.5 text-xs font-medium transition-colors cursor-pointer',
                            pressed
                              ? 'border-primary bg-primary/10 text-primary'
                              : 'border-border bg-background text-muted-foreground hover:bg-muted',
                          )}
                        >
                          {candidate.title}
                        </button>
                      );
                    })}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={busy}
                onClick={() => void handleDeleteTask(inspectTask.id)}
              >
                Xóa việc
              </Button>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" disabled={busy} onClick={() => setInspectTask(null)}>
                  Hủy
                </Button>
                <Button type="submit" size="sm" disabled={busy || !editTitle.trim()}>
                  {busy ? 'Đang lưu…' : 'Lưu thay đổi'}
                </Button>
              </div>
            </div>
          </form>
        )}
      </Sheet>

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
                          'inline-flex h-7 items-center gap-1 rounded-[2px] border px-2.5 text-xs font-medium transition-colors cursor-pointer',
                          pressed
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-border bg-background text-muted-foreground hover:bg-muted',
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

      {noteDialogOpen && activeProject && (
        <Dialog title="Viết ghi chú vào dự án" onClose={() => !busy && setNoteDialogOpen(false)}>
          <form onSubmit={handleAddNote} className="grid gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="project-note-title">Tiêu đề ghi chú</Label>
              <Input
                id="project-note-title"
                autoFocus
                required
                maxLength={160}
                value={noteTitle}
                onChange={e => setNoteTitle(e.target.value)}
                placeholder="Tiêu đề ghi chú..."
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="project-note-content">Nội dung ghi chú</Label>
              <Textarea
                id="project-note-content"
                rows={4}
                required
                maxLength={50000}
                value={noteContent}
                onChange={e => setNoteContent(e.target.value)}
                placeholder="Dán nội dung đặc tả, yêu cầu hoặc ghi chú cần lưu..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" disabled={busy} onClick={() => setNoteDialogOpen(false)}>
                Hủy
              </Button>
              <Button type="submit" disabled={busy || !noteTitle.trim() || !noteContent.trim()}>
                {busy ? 'Đang lưu…' : 'Lưu ghi chú'}
              </Button>
            </div>
          </form>
        </Dialog>
      )}

      {confirmDeleteDoc && (
        <Dialog title={`Xóa "${confirmDeleteDoc.title}"?`} onClose={() => !busy && setConfirmDeleteDoc(null)}>
          <p className="m-0 text-xs text-muted-foreground">Tài liệu này sẽ bị xóa khỏi dự án.</p>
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
