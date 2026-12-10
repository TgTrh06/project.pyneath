export class ProjectsNotFoundError extends Error {
  constructor(message = 'Project resource not found') {
    super(message);
  }
}
