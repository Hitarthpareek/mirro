import { useState } from 'react';
import { Button, Modal } from '@heroui/react';
import { LayoutTemplate, Plus } from 'lucide-react';
import { StatusChip } from '../../ui/StatusChip';
import { AlertMessage } from '../../ui/form/AlertMessage';
import { BOARD_TEMPLATES } from './canvas/templates';

export function TemplatesModal({ isOpen, onOpenChange, onInsertTemplate }) {
  const [error, setError] = useState('');

  function handleSelect(templateId) {
    setError('');
    try {
      const result = onInsertTemplate(templateId);
      if (!result) {
        setError('Board is still syncing. Please try again in a moment.');
        return;
      }
      onOpenChange(false);
    } catch (err) {
      setError(err?.message || 'Failed to insert template.');
    }
  }

  return (
    <Modal.Backdrop isOpen={isOpen} onOpenChange={onOpenChange}>
      <Modal.Container>
        <Modal.Dialog className="sm:max-w-xl">
          <Modal.CloseTrigger />
          <Modal.Header>
            <Modal.Heading className="flex items-center gap-2 pr-6">
              <LayoutTemplate className="size-4.5 text-accent" aria-hidden="true" />
              Insert template
            </Modal.Heading>
          </Modal.Header>

          <Modal.Body className="space-y-4">
            {error && <AlertMessage status="danger" title={error} role="alert" />}
            <p className="text-sm text-muted">
              Templates are placed at your current view center and synced live to everyone on the
              board. Press <kbd className="rounded border border-separator px-1.5 py-0.5 text-xs">Ctrl+Z</kbd>{' '}
              to undo the entire template at once.
            </p>

            <div className="grid gap-3 sm:grid-cols-2">
              {BOARD_TEMPLATES.map((tpl) => (
                <div
                  key={tpl.id}
                  className="flex flex-col justify-between gap-4 rounded-xl border border-separator p-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex gap-1.5" aria-hidden="true">
                      {tpl.swatches.map((hex) => (
                        <span
                          key={hex}
                          className="h-2.5 flex-1 rounded-full"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold">{tpl.name}</h3>
                      </div>
                      <StatusChip color="accent" size="sm">
                        {tpl.badge}
                      </StatusChip>
                    </div>

                    <p className="text-xs leading-relaxed text-muted">{tpl.description}</p>
                  </div>

                  <Button
                    variant="primary"
                    size="sm"
                    className="w-full"
                    onPress={() => handleSelect(tpl.id)}
                  >
                    <Plus className="size-4" aria-hidden="true" />
                    Add template
                  </Button>
                </div>
              ))}
            </div>
          </Modal.Body>

          <Modal.Footer>
            <Button variant="secondary" onPress={() => onOpenChange(false)}>
              Close
            </Button>
          </Modal.Footer>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
