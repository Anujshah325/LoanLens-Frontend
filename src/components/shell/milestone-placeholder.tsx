import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export interface MilestonePlaceholderProps {
  title: string;
  task: string;
  description: string;
}

export function MilestonePlaceholder({
  title,
  task,
  description,
}: MilestonePlaceholderProps) {
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex items-center justify-between border-b border-border-subtle pb-3">
        <h1 className="text-lg font-semibold tracking-tight text-ink-primary">{title}</h1>
        <span className="rounded-md border border-border-subtle bg-muted-well px-2.5 py-1 font-mono text-xs text-ink-secondary">
          Scheduled: {task}
        </span>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Module Ready for Next Implementation Step</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-ink-secondary">
          <p>{description}</p>
        </CardContent>
      </Card>
    </div>
  );
}
