import type {
  CreateWerewolfRoomInput,
  JoinWerewolfRoomInput,
  PostWerewolfMessageInput,
  RunTournamentInput,
  SubmitWerewolfActionInput,
  UpdateWerewolfRoomConfigInput,
  WerewolfGodView,
  WerewolfRoomSummary,
  WerewolfRoomView,
  WerewolfTournamentReport,
} from '@pyneath/contracts';
import { mutation, request } from '../transport';

export function listWerewolfRooms() {
  return request<{ rooms: WerewolfRoomSummary[] }>('/werewolf/rooms');
}

export function createWerewolfRoom(input: CreateWerewolfRoomInput) {
  return mutation<WerewolfRoomView>('/werewolf/rooms', 'POST', input);
}

export function joinWerewolfByCode(input: JoinWerewolfRoomInput) {
  return mutation<WerewolfRoomView & { roomId: string }>('/werewolf/rooms/join-by-code', 'POST', input);
}

export function joinWerewolfById(roomId: string, input: JoinWerewolfRoomInput = {}) {
  return mutation<WerewolfRoomView & { roomId: string }>(`/werewolf/rooms/${roomId}/join`, 'POST', input);
}

export function getWerewolfRoom(roomId: string) {
  return request<WerewolfRoomView>(`/werewolf/rooms/${roomId}`);
}

export function updateWerewolfRoomConfig(roomId: string, input: UpdateWerewolfRoomConfigInput) {
  return mutation<WerewolfRoomView>(`/werewolf/rooms/${roomId}/config`, 'PATCH', input);
}

export function rematchWerewolfRoom(roomId: string) {
  return mutation<WerewolfRoomView>(`/werewolf/rooms/${roomId}/rematch`, 'POST', {});
}

export function startWerewolfRoom(roomId: string, seed?: number) {
  return mutation<WerewolfRoomView>(`/werewolf/rooms/${roomId}/start`, 'POST', seed !== undefined ? { seed } : {});
}

export function submitWerewolfAction(roomId: string, input: SubmitWerewolfActionInput) {
  return mutation<WerewolfRoomView>(`/werewolf/rooms/${roomId}/actions`, 'POST', input);
}

export function postWerewolfMessage(roomId: string, input: PostWerewolfMessageInput) {
  return mutation<WerewolfRoomView>(`/werewolf/rooms/${roomId}/messages`, 'POST', input);
}

export function runWerewolfAiTurn(roomId: string, seed?: number) {
  return mutation<WerewolfRoomView>(`/werewolf/rooms/${roomId}/ai-turn`, 'POST', seed !== undefined ? { seed } : {});
}

export function advanceWerewolfPhase(roomId: string) {
  return mutation<WerewolfRoomView>(`/werewolf/rooms/${roomId}/advance`, 'POST', {});
}

export function getWerewolfGodView(roomId: string) {
  return request<WerewolfGodView>(`/werewolf/rooms/${roomId}/god-view`);
}

export function listWerewolfTournaments() {
  return request<{ tournaments: Array<WerewolfTournamentReport & { id: string }> }>('/werewolf/tournaments');
}

export function runWerewolfTournament(input: RunTournamentInput) {
  return mutation<WerewolfTournamentReport & { id: string }>('/werewolf/tournaments/run', 'POST', input);
}
