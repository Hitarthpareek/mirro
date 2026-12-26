import { useState } from 'react';
import { Button, Modal, Spinner } from '@heroui/react';
import { Download, FileCode2, FileImage, FileText } from 'lucide-react';
import { AlertMessage } from '../../ui/form/AlertMessage';

const FORMATS = [
  {
    id: 'png',
    title: 'PNG image',
    description: 'High-resolution raster image (2× sharp scale) with a crisp white background.',
    icon: FileImage,
    accent: 'text-blue-600 bg-blue-500/10',
  },
  {
    id: 'svg',
    title: 'SVG vector',
    description: 'Scalable vector graphics — stays razor sharp at any zoom level and tiny file size.',
    icon: FileCode2,
    accent: 'text-emerald-600 bg-emerald-500/10',
  },
  {
    id: 'pdf',
    title: 'PDF document',
    description: 'Print-ready PDF sized to match your board orientation and proportions.',
    icon: FileText,
    accent: 'text-rose-600 bg-rose-500/10',
  },
];

export function ExportBoardModal({ boardTitle, isOpen, onOpenChange, onExport }) {
  const [scope, setScope] = useState('all');
  const [exporting, setExporting] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function handleExport(format) {
    setError('');
    setSuccess('');
    setExporting(format);
    try {
      await onExport({ format, scope, title: boardTitle });
      setSuccess(`Exported "${boardTitle}" as ${format.toUpperCase()}.`);
    } catch (err) {
      setError(err?.message || `Failed to export as ${format.toUpperCase()}.`);
    } finally {
      setExporting(null);
    }
  }

  return (
    <Modal.Backdrop isOpen={isOpen} onOpenChange={onOpenChange}>
      <Modal.Container>
        <Modal.Dialog className="sm:max-w-lg">
          <Modal.CloseTrigger />
          <Modal.Header>
            <Modal.Heading className="flex items-center gap-2 pr-6">
              <Download className="size-4.5 text-accent" aria-hidden="true" />
              Export board
            </Modal.Heading>
          </Modal.Header>

          <Modal.Body className="space-y-4">
            {error && <AlertMessage status="danger" title={error} role="alert" />}
            {success && <AlertMessage status="success" title={success} role="status" />}

            <div className="space-y-2">
              <p className="text-xs font-medium uppercase tracking-wide text-muted">Area</p>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  size="sm"
                  variant={scope === 'all' ? 'primary' : 'secondary'}
                  onPress={() => setScope('all')}
                >
                  Whole board
                </Button>
                <Button
                  size="sm"
                  variant={scope === 'viewport' ? 'primary' : 'secondary'}
                  onPress={() => setScope('viewport')}
                >
                  Current view
                </Button>
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-medium uppercase tracking-wide text-muted">Format</p>
              {FORMATS.map(({ id, title, description, icon: Icon, accent }) => {
                const isBusy = exporting === id;
                return (
                  <div
                    key={id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-separator p-3.5"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <div className={`mt-0.5 rounded-lg p-2 ${accent}`}>
                        <Icon className="size-4.5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{title}</p>
                        <p className="text-xs leading-relaxed text-muted">{description}</p>
                      </div>
                    </div>

                    <Button
                      size="sm"
                      variant="secondary"
                      className="shrink-0"
                      isDisabled={Boolean(exporting)}
                      onPress={() => handleExport(id)}
                    >
                      {isBusy ? <Spinner size="sm" /> : <Download className="size-3.5" aria-hidden="true" />}
                      {id.toUpperCase()}
                    </Button>
                  </div>
                );
              })}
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
