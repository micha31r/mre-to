import { AlertDialog, Button } from '@heroui/react';
import { useState } from 'react';
import { api } from './api.js';

// Confirms deleting a link, or resetting the home page (empty slug) to its default.
export default function DeleteDialog({ link, host, onClose, onDeleted }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const isRoot = link.slug === '';

  async function confirm() {
    setPending(true);
    setError('');
    try {
      await api(`link?slug=${encodeURIComponent(link.slug)}`, { method: 'DELETE' });
      await onDeleted();
    } catch (err) {
      setError(err.message);
      setPending(false);
    }
  }

  return (
    <AlertDialog.Backdrop isOpen onOpenChange={(open) => !open && !pending && onClose()}>
      <AlertDialog.Container size="sm" placement="center">
        <AlertDialog.Dialog>
          <AlertDialog.Header>
            <AlertDialog.Icon status={isRoot ? 'warning' : 'danger'} />
            <AlertDialog.Heading>{isRoot ? 'Reset the home page?' : 'Delete this link?'}</AlertDialog.Heading>
          </AlertDialog.Header>
          <AlertDialog.Body>
            <p>
              {isRoot
                ? `${host}/ will go back to its default destination, and its stats will be cleared.`
                : `${host}/${link.slug} will stop working and its stats will be deleted. This can't be undone.`}
            </p>
            {error && <p className="mt-2 text-sm text-danger">{error}</p>}
          </AlertDialog.Body>
          <AlertDialog.Footer>
            <Button variant="tertiary" onPress={onClose} isDisabled={pending}>
              Cancel
            </Button>
            <Button variant="danger" onPress={confirm} isPending={pending}>
              {isRoot ? 'Reset' : 'Delete'}
            </Button>
          </AlertDialog.Footer>
        </AlertDialog.Dialog>
      </AlertDialog.Container>
    </AlertDialog.Backdrop>
  );
}
