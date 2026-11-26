import { Alert, Button, Card, Input, InputOTP, Label, REGEXP_ONLY_DIGITS, TextField } from '@heroui/react';
import { useState } from 'react';
import { api } from './api.js';

export default function Login({ options, onSignedIn }) {
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError('');
    setPending(true);
    try {
      await api('login', { method: 'POST', body: { password, code } });
      const { origin } = await api('session');
      onSignedIn(origin);
    } catch (err) {
      setError(err.message);
      setCode('');
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <Card className="w-full max-w-sm">
        <form onSubmit={submit} className="contents">
          <Card.Header>
            <Card.Title>Sign in</Card.Title>
            <Card.Description>
              {options.devNoPassword ? 'Local development: no password needed.' : 'Manage your mre.to short links.'}
            </Card.Description>
          </Card.Header>
          <Card.Content className="flex flex-col gap-4">
            {!options.devNoPassword && (
              <TextField variant="secondary" name="password" type="password" value={password} onChange={setPassword} isRequired autoFocus>
                <Label>Password</Label>
                <Input variant="secondary" autoComplete="current-password" />
              </TextField>
            )}
            {options.totp && (
              <div className="flex flex-col gap-2">
                <Label>Authenticator code</Label>
                {/* Full width: the groups and slots share the card's width. */}
                <InputOTP variant="secondary" className="w-full" maxLength={6} pattern={REGEXP_ONLY_DIGITS} value={code} onChange={setCode} aria-label="Authenticator code">
                  <InputOTP.Group className="flex-1">
                    <InputOTP.Slot index={0} className="flex-1" />
                    <InputOTP.Slot index={1} className="flex-1" />
                    <InputOTP.Slot index={2} className="flex-1" />
                  </InputOTP.Group>
                  <InputOTP.Separator />
                  <InputOTP.Group className="flex-1">
                    <InputOTP.Slot index={3} className="flex-1" />
                    <InputOTP.Slot index={4} className="flex-1" />
                    <InputOTP.Slot index={5} className="flex-1" />
                  </InputOTP.Group>
                </InputOTP>
              </div>
            )}
            {error && (
              <Alert status="danger">
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Title>{error}</Alert.Title>
                </Alert.Content>
              </Alert>
            )}
          </Card.Content>
          <Card.Footer>
            <Button type="submit" fullWidth isPending={pending}>
              Sign in
            </Button>
          </Card.Footer>
        </form>
      </Card>
    </main>
  );
}
