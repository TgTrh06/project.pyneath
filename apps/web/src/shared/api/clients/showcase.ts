import type {
  ShowcaseEvaluationOrgResponse,
  ShowcaseScenario,
} from '@pyneath/contracts';
import { apiUrl } from '../config';
import { mutation, request } from '../transport';

export const listShowcaseScenarios = () =>
  request<{ scenarios: ShowcaseScenario[] }>('/showcase/scenarios');

export const getShowcaseDownloadUrl = (scenarioId: string, filename: string) =>
  `${apiUrl}/showcase/scenarios/${encodeURIComponent(scenarioId)}/download/${encodeURIComponent(filename)}`;

export const createShowcaseEvaluationOrg = () =>
  mutation<ShowcaseEvaluationOrgResponse>('/showcase/evaluation-org', 'POST', {});
