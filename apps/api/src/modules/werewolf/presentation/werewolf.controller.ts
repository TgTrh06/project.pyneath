import { Controller, Get, HttpCode, Param, Patch, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import {
  createWerewolfRoomSchema,
  joinWerewolfRoomSchema,
  postWerewolfMessageSchema,
  runTournamentSchema,
  submitWerewolfActionSchema,
  updateWerewolfRoomConfigSchema,
} from '@pyneath/contracts';
import { body, principal } from '../../../platform/http/request';
import { WerewolfService } from '../application/werewolf.service';

const startRoomBodySchema = z.object({ seed: z.number().int().optional() }).strict();
const aiTurnBodySchema = z.object({ seed: z.number().int().optional() }).strict();

@Controller('api/v1/werewolf')
export class WerewolfController {
  constructor(private readonly werewolf: WerewolfService) {}

  @Get('rooms')
  async listRooms(@Req() req: Request) {
    const user = principal(req);
    return { rooms: await this.werewolf.listLobbyRooms(user.id) };
  }

  @Post('rooms')
  async createRoom(@Req() req: Request) {
    const user = principal(req);
    const input = body(createWerewolfRoomSchema, req);
    const created = await this.werewolf.createRoom(user.id, user.email, input);
    return this.werewolf.projectFromState(created, user.id, user.role);
  }

  @Post('rooms/join-by-code')
  @HttpCode(200)
  async joinByCode(@Req() req: Request) {
    const user = principal(req);
    const input = body(joinWerewolfRoomSchema, req);
    return this.werewolf.joinRoom(user.id, user.role, user.email, { code: input.code }, input);
  }

  @Post('rooms/:roomId/join')
  @HttpCode(200)
  async joinById(@Param('roomId') roomId: string, @Req() req: Request) {
    const user = principal(req);
    const input = body(joinWerewolfRoomSchema, req);
    return this.werewolf.joinRoom(user.id, user.role, user.email, { roomId }, input);
  }

  @Get('rooms/:roomId')
  async getRoom(@Param('roomId') roomId: string, @Req() req: Request) {
    const user = principal(req);
    return this.werewolf.getRoomView(roomId, user.id, user.role);
  }

  @Patch('rooms/:roomId/config')
  async updateRoomConfig(@Param('roomId') roomId: string, @Req() req: Request) {
    const user = principal(req);
    const input = body(updateWerewolfRoomConfigSchema, req);
    const rawHouseRules =
      req.body && typeof req.body === 'object' && 'houseRules' in req.body
      && req.body.houseRules && typeof req.body.houseRules === 'object'
        ? (req.body.houseRules as Record<string, unknown>)
        : null;
    const normalizedInput = input.houseRules && rawHouseRules
      ? {
          ...input,
          houseRules: {
            ...(Object.prototype.hasOwnProperty.call(rawHouseRules, 'revealRoleOnDeath') && rawHouseRules.revealRoleOnDeath !== undefined
              ? { revealRoleOnDeath: input.houseRules.revealRoleOnDeath }
              : {}),
            ...(Object.prototype.hasOwnProperty.call(rawHouseRules, 'tieBreakRule') && rawHouseRules.tieBreakRule !== undefined
              ? { tieBreakRule: input.houseRules.tieBreakRule }
              : {}),
            ...(Object.prototype.hasOwnProperty.call(rawHouseRules, 'witchCanSelfHeal') && rawHouseRules.witchCanSelfHeal !== undefined
              ? { witchCanSelfHeal: input.houseRules.witchCanSelfHeal }
              : {}),
          },
        }
      : input;
    return this.werewolf.updateRoomConfig(roomId, user.id, user.role, normalizedInput);
  }

  @Post('rooms/:roomId/rematch')
  async rematchRoom(@Param('roomId') roomId: string, @Req() req: Request) {
    const user = principal(req);
    return this.werewolf.rematchRoom(roomId, user.id, user.role, user.email);
  }

  @Post('rooms/:roomId/start')
  @HttpCode(200)
  async startRoom(@Param('roomId') roomId: string, @Req() req: Request) {
    const user = principal(req);
    const parsed = req.body && Object.keys(req.body as object).length > 0
      ? body(startRoomBodySchema, req)
      : {};
    return this.werewolf.startRoom(roomId, user.id, user.role, parsed.seed);
  }

  @Post('rooms/:roomId/actions')
  @HttpCode(200)
  async submitAction(@Param('roomId') roomId: string, @Req() req: Request) {
    const user = principal(req);
    const input = body(submitWerewolfActionSchema, req);
    return this.werewolf.submitAction(roomId, user.id, user.role, input);
  }

  @Post('rooms/:roomId/messages')
  async postMessage(@Param('roomId') roomId: string, @Req() req: Request) {
    const user = principal(req);
    const input = body(postWerewolfMessageSchema, req);
    return this.werewolf.postMessage(roomId, user.id, user.role, input);
  }

  @Post('rooms/:roomId/ai-turn')
  @HttpCode(200)
  async runAiTurn(@Param('roomId') roomId: string, @Req() req: Request) {
    const user = principal(req);
    const parsed = req.body && Object.keys(req.body as object).length > 0
      ? body(aiTurnBodySchema, req)
      : {};
    return this.werewolf.triggerAiTurn(roomId, user.id, user.role, parsed.seed);
  }

  @Post('rooms/:roomId/advance')
  @HttpCode(200)
  async advancePhase(@Param('roomId') roomId: string, @Req() req: Request) {
    const user = principal(req);
    return this.werewolf.advancePhase(roomId, user.id, user.role);
  }

  @Get('rooms/:roomId/god-view')
  async getGodView(@Param('roomId') roomId: string, @Req() req: Request) {
    const user = principal(req);
    return this.werewolf.getGodView(roomId, user.id, user.role);
  }

  @Get('tournaments')
  async listTournaments() {
    return { tournaments: await this.werewolf.listTournaments() };
  }

  @Post('tournaments/run')
  async runTournament(@Req() req: Request) {
    const user = principal(req);
    const input = body(runTournamentSchema, req);
    return this.werewolf.runAndSaveTournament(user.id, input);
  }
}
