import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  createProjectSchema,
  createScheduleBlockSchema,
  createTaskNodeSchema,
  dateTimeSchema,
  idSchema,
  recordPomodoroTelemetrySchema,
  updateProjectSchema,
  updateTaskNodeSchema,
  upsertHabitSlotSchema,
} from '@pyneath/contracts';
import { body, principal } from '../../../platform/http/request';
import { PROJECTS_ACCESS, type ProjectsAccess } from '../application/projects.ports';
import { ProjectsNotFoundError } from '../application/projects.service';
import { CyclicTaskDependencyError } from '../domain/dag-validation';

@Controller('api/v1/me')
export class ProjectsController {
  constructor(@Inject(PROJECTS_ACCESS) private readonly projects: ProjectsAccess) {}

  @Get('projects')
  async listProjects(@Req() req: Request) {
    return { projects: await this.projects.listProjects(principal(req).id) };
  }

  @Post('projects')
  async createProject(@Req() req: Request) {
    return { project: await this.projects.createProject(principal(req).id, body(createProjectSchema, req)) };
  }

  @Patch('projects/:id')
  async updateProject(@Req() req: Request, @Param('id') rawId: string) {
    const id = idSchema.parse(rawId);
    try {
      return { project: await this.projects.updateProject(principal(req).id, id, body(updateProjectSchema, req)) };
    } catch (error) {
      if (error instanceof ProjectsNotFoundError) throw new NotFoundException(error.message);
      throw error;
    }
  }

  @Delete('projects/:id')
  @HttpCode(204)
  async removeProject(@Req() req: Request, @Param('id') rawId: string) {
    const id = idSchema.parse(rawId);
    try {
      await this.projects.removeProject(principal(req).id, id);
    } catch (error) {
      if (error instanceof ProjectsNotFoundError) throw new NotFoundException(error.message);
      throw error;
    }
  }

  @Get('tasks')
  async listTasks(@Req() req: Request, @Query('projectId') projectId?: string) {
    const parsedProjectId = projectId ? idSchema.parse(projectId) : undefined;
    return { tasks: await this.projects.listTasks(principal(req).id, parsedProjectId) };
  }

  @Post('tasks')
  async createTask(@Req() req: Request) {
    try {
      return { task: await this.projects.createTask(principal(req).id, body(createTaskNodeSchema, req)) };
    } catch (error) {
      if (error instanceof ProjectsNotFoundError) throw new NotFoundException(error.message);
      if (error instanceof CyclicTaskDependencyError) throw new BadRequestException(error.message);
      throw error;
    }
  }

  @Patch('tasks/:id')
  async updateTask(@Req() req: Request, @Param('id') rawId: string) {
    const id = idSchema.parse(rawId);
    try {
      return { task: await this.projects.updateTask(principal(req).id, id, body(updateTaskNodeSchema, req)) };
    } catch (error) {
      if (error instanceof ProjectsNotFoundError) throw new NotFoundException(error.message);
      if (error instanceof CyclicTaskDependencyError) throw new BadRequestException(error.message);
      throw error;
    }
  }

  @Delete('tasks/:id')
  @HttpCode(204)
  async removeTask(@Req() req: Request, @Param('id') rawId: string) {
    const id = idSchema.parse(rawId);
    try {
      await this.projects.removeTask(principal(req).id, id);
    } catch (error) {
      if (error instanceof ProjectsNotFoundError) throw new NotFoundException(error.message);
      throw error;
    }
  }

  @Get('schedule-blocks')
  async listScheduleBlocks(@Req() req: Request, @Query('from') from?: string, @Query('to') to?: string) {
    const range = {
      from: from ? dateTimeSchema.parse(from) : undefined,
      to: to ? dateTimeSchema.parse(to) : undefined,
    };
    return { blocks: await this.projects.listScheduleBlocks(principal(req).id, range) };
  }

  @Post('schedule-blocks')
  async createScheduleBlock(@Req() req: Request) {
    try {
      return { block: await this.projects.createScheduleBlock(principal(req).id, body(createScheduleBlockSchema, req)) };
    } catch (error) {
      if (error instanceof ProjectsNotFoundError) throw new NotFoundException(error.message);
      throw error;
    }
  }

  @Delete('schedule-blocks/:id')
  @HttpCode(204)
  async removeScheduleBlock(@Req() req: Request, @Param('id') rawId: string) {
    const id = idSchema.parse(rawId);
    try {
      await this.projects.removeScheduleBlock(principal(req).id, id);
    } catch (error) {
      if (error instanceof ProjectsNotFoundError) throw new NotFoundException(error.message);
      throw error;
    }
  }

  @Get('habit-slots')
  async listHabitSlots(@Req() req: Request) {
    return { slots: await this.projects.listHabitSlots(principal(req).id) };
  }

  @Put('habit-slots')
  async upsertHabitSlot(@Req() req: Request) {
    try {
      return { slot: await this.projects.upsertHabitSlot(principal(req).id, body(upsertHabitSlotSchema, req)) };
    } catch (error) {
      if (error instanceof ProjectsNotFoundError) throw new NotFoundException(error.message);
      throw error;
    }
  }

  @Get('pomodoro-telemetry')
  async listTelemetry(@Req() req: Request, @Query('limit') rawLimit?: string) {
    const parsed = rawLimit ? Number(rawLimit) : 200;
    const limit = Number.isFinite(parsed) ? Math.min(500, Math.max(1, Math.floor(parsed))) : 200;
    return { telemetry: await this.projects.listTelemetry(principal(req).id, limit) };
  }

  @Post('pomodoro-telemetry')
  async recordTelemetry(@Req() req: Request) {
    try {
      return { telemetry: await this.projects.recordTelemetry(principal(req).id, body(recordPomodoroTelemetrySchema, req)) };
    } catch (error) {
      if (error instanceof ProjectsNotFoundError) throw new NotFoundException(error.message);
      throw error;
    }
  }
}
