import { createTaskAction } from "@/app/actions";
import { listTasks } from "@/lib/tasks/api";

import { CreateTaskForm } from "./_components/create-task-form";
import { TaskList } from "./_components/task-list";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const result = await listTasks();

  return (
    <main id="main-content">
      <h1 className="section-title">Tasks</h1>

      <section className="section" aria-labelledby="new-task-title">
        <div className="section-head">
          <h2 id="new-task-title" className="section-title">
            New task
          </h2>
        </div>
        <CreateTaskForm action={createTaskAction} />
      </section>

      <section className="section" aria-labelledby="all-tasks-title">
        <div className="section-head">
          <h2 id="all-tasks-title" className="section-title">
            All tasks
          </h2>
        </div>
        <TaskList result={result} />
      </section>
    </main>
  );
}
