import { TaskState } from '../../types';

export interface TaskStore {
  tasks: TaskState[];
  activeTaskId?: string;
  history: TaskState[];
}

export type TaskAction = 
  | { type: 'ADD_TASK', payload: TaskState }
  | { type: 'UPDATE_TASK', payload: { id: string, status: string, progress: number } };
