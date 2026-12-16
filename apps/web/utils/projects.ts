import type { ProjectSummary } from '~/types';

export function activeProjectOptions(projects: ProjectSummary[]) {
  return projects.filter(project => project.isActive).map(project => ({ label: project.name, value: project.key }));
}

export function projectLabel(projects: ProjectSummary[], key: string) {
  return projects.find(project => project.key === key)?.name ?? key;
}
