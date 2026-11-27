import { AlertDialog, Button, Input, Label, TextField } from '@heroui/react';
import { useState } from 'react';
import { api } from './api.js';

// Confirms clearing every link's click data. The links themselves stay.
export default function ResetStatsDialog({ onClose, onReset }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [password, setPassword] = useState('');

  async function confirm() {
    if (!password || pending) return;
    setPending(true);
    setError('');
    try {
      await api('reset-stats', { method: 'POST', body: { password } });
      await onReset();
    } catch (err) {
      setError(err.message);
      setPassword('');
      setPending(false);
    }
  }

  return (
    <AlertDialog.Backdrop isOpen onOpenChange={(open) => !open && !pending && onClose()}>
      <AlertDialog.Container size="sm" placement="center">
        <AlertDialog.Dialog>
          <AlertDialog.Header>
            <AlertDialog.Icon status="danger" />
            <AlertDialog.Heading>Reset all stats?</AlertDialog.Heading>
          </AlertDialog.Header>
          <AlertDialog.Body>
            <p>Clicks, visitors, sources and every other count go back to zero for all links. Your links stay as they are. This can't be undone.</p>
            <form
              className="mt-4"
              onSubmit={(e) => {
                e.preventDefault();
                confirm();
              }}
            >
              <TextField variant="secondary" type="password" value={password} onChange={setPassword} isInvalid={Boolean(error)} autoFocus>
                <Label>Admin password</Label>
                {/* Keep password managers out: Bitwarden ignores autocomplete="off"
                    on password fields but honours data-bwignore. */}
                <Input
                  variant="secondary"
                  name="confirm-reset"
                  autoComplete="off"
                  data-bwignore="true"
                  data-1p-ignore="true"
                  data-lpignore="true"
                  data-form-type="other"
                />
              </TextField>
            </form>
            {error && <p className="mt-2 text-sm text-danger">{error}</p>}
          </AlertDialog.Body>
          <AlertDialog.Footer>
            <Button variant="tertiary" onPress={onClose} isDisabled={pending}>
              Cancel
            </Button>
            <Button variant="danger" onPress={confirm} isPending={pending} isDisabled={!password}>
              Reset stats
            </Button>
          </AlertDialog.Footer>
        </AlertDialog.Dialog>
      </AlertDialog.Container>
    </AlertDialog.Backdrop>
  );
}
