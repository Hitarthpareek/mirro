import { Card } from '@heroui/react';
import { FolderKanban } from 'lucide-react';
import { EmptyState } from '../../ui/EmptyState';

export function WorkspacesEmpty() {
  return (
    <Card className="px-6 py-20">
      <EmptyState
        icon={FolderKanban}
        title="No workspaces yet"
        description="Your workspaces will appear here once they are created."
      />
    </Card>
  );
}
