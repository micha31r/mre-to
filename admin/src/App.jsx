import { Spinner, Toast, useTheme } from '@heroui/react';
import { useEffect, useState } from 'react';
import { api, SignedOutError, setSignedOutHandler } from './api.js';
import Links from './Links.jsx';
import Login from './Login.jsx';

export default function App() {
  const { theme, setTheme } = useTheme('system'); // device setting until changed in the header
  const [auth, setAuth] = useState({ status: 'loading' });

  useEffect(() => {
    setSignedOutHandler((options) => setAuth({ status: 'signedOut', options }));
    api('session')
      .then(({ origin }) => setAuth({ status: 'signedIn', origin }))
      .catch((err) => {
        // A 401 has already switched to the sign-in form.
        if (!(err instanceof SignedOutError)) setAuth({ status: 'signedOut', options: {} });
      });
  }, []);

  return (
    <>
      <Toast.Provider placement="bottom" />
      {auth.status === 'loading' && (
        <div className="grid min-h-dvh place-items-center">
          <Spinner />
        </div>
      )}
      {auth.status === 'signedOut' && (
        <Login options={auth.options} onSignedIn={(origin) => setAuth({ status: 'signedIn', origin })} />
      )}
      {auth.status === 'signedIn' && <Links origin={auth.origin || location.origin} theme={theme} setTheme={setTheme} />}
    </>
  );
}
