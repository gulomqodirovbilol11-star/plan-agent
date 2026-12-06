export interface TaskItemDTO {
  title: string;
  description?: string;
  due_date?: string | null;
}

export interface AITasksResponse {
  tasks: TaskItemDTO[];
}
