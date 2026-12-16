import { MSG_NO_DUE_DATE, MSG_NO_TASKS, MSG_UNAVAILABLE } from "@/lib/tasks/model";
import type { ListResult } from "@/lib/tasks/model";

export type TaskListProps = { result: ListResult };

export function TaskList({ result }: TaskListProps) {
  if (!result.ok) {
    return <p>{MSG_UNAVAILABLE}</p>;
  }
  if (result.tasks.length === 0) {
    return <p>{MSG_NO_TASKS}</p>;
  }
  return (
    <ul className="task-list">
      {result.tasks.map((task) => (
        <li key={task.id} className="task-row">
          <span>{task.title}</span>
          {task.due_date ? <time dateTime={task.due_date}>{task.due_date}</time> : <span>{MSG_NO_DUE_DATE}</span>}
        </li>
      ))}
    </ul>
  );
}
