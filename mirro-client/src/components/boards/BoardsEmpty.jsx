import { Card } from '@heroui/react';
import { LayoutGrid } from 'lucide-react';
import { EmptyState } from '../../ui/EmptyState';

export function BoardsEmpty({ title = 'No boards yet', description = 'Create your first board to get started.', action }) {
  return (
    <Card className="px-6 py-16">
      <EmptyState
        icon={LayoutGrid}
        title={title}
        description={description}
        action={action}
      />
    </Card>
  );
}
