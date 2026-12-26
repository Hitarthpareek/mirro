import { useState } from 'react';
import { Button, Modal, Spinner } from '@heroui/react';
import { AlertMessage } from '../../ui/form/AlertMessage';
import { TextInput } from '../../ui/form/TextInput';

export function WorkspaceFormModal({
  isOpen,
  onOpenChange,
  mode = 'create',
  initialWorkspace = null,
  onSubmit,
}) {
  const [name, setName] = useState(initialWorkspace?.name || '');
  const [description, setDescription] = useState(initialWorkspace?.description || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Workspace name is required.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      await onSubmit({
        name: trimmedName,
        description: description.trim() || null,
      });
      onOpenChange(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal.Backdrop isOpen={isOpen} onOpenChange={onOpenChange}>
      <Modal.Container>
        <Modal.Dialog className="sm:max-w-md">
          <Modal.CloseTrigger />
          <Modal.Header>
            <Modal.Heading>
              {mode === 'edit' ? 'Edit workspace' : 'Create workspace'}
            </Modal.Heading>
          </Modal.Header>

          <form onSubmit={handleSubmit}>
            <Modal.Body className="space-y-4">
              {error && <AlertMessage status="danger" title={error} role="alert" />}

              <TextInput
                name="name"
                label="Workspace name"
                placeholder="e.g. Product Design Team"
                value={name}
                onChange={setName}
                isRequired
              />

              <TextInput
                name="description"
                label="Description (optional)"
                placeholder="What belongs in this workspace?"
                value={description}
                onChange={setDescription}
              />
            </Modal.Body>

            <Modal.Footer>
              <Button variant="secondary" onPress={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" isDisabled={submitting}>
                {submitting && <Spinner size="sm" />}
                {mode === 'edit' ? 'Save changes' : 'Create workspace'}
              </Button>
            </Modal.Footer>
          </form>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
