import { useState } from 'react';
import { Button, Modal, Spinner } from '@heroui/react';
import { TextInput } from '../../ui/form/TextInput';
import { AlertMessage } from '../../ui/form/AlertMessage';

export function BoardFormModal({ isOpen, onOpenChange, mode = 'create', initialBoard = null, onSubmit }) {
  const isEdit = mode === 'edit';
  const [title, setTitle] = useState(initialBoard?.title || '');
  const [description, setDescription] = useState(initialBoard?.description || '');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Board title is required');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      await onSubmit({
        title: cleanTitle,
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
          <form onSubmit={handleSubmit}>
            <Modal.Header>
              <Modal.Heading>{isEdit ? 'Rename board' : 'Create board'}</Modal.Heading>
            </Modal.Header>

            <Modal.Body className="space-y-4">
              {error && <AlertMessage status="danger" title={error} role="alert" />}

              <TextInput
                name="title"
                label="Board title"
                placeholder="e.g. Product Roadmap"
                value={title}
                onChange={setTitle}
                autoFocus
                isRequired
              />

              <TextInput
                name="description"
                label="Description"
                placeholder="Optional short description"
                value={description}
                onChange={setDescription}
              />
            </Modal.Body>

            <Modal.Footer>
              <Button variant="secondary" onPress={() => onOpenChange(false)} isDisabled={submitting}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" isDisabled={submitting}>
                {submitting && <Spinner size="sm" />}
                {isEdit ? 'Save changes' : 'Create board'}
              </Button>
            </Modal.Footer>
          </form>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
