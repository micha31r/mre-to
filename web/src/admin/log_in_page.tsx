import { Button, Card, Form, InputOTP, Label, REGEXP_ONLY_DIGITS, Typography } from "@heroui/react";
import { useId } from "react";

import { logIn } from "./admin_api";
import { ErrorAlert, FormTextField, readField, useFormSubmit } from "./form_helpers";


type LogInPageProps = {
  needsCode: boolean;
  onLoggedIn: () => void;
};

export function LogInPage({ needsCode, onLoggedIn }: LogInPageProps) {
  const { isPending, error, handleSubmit } = useFormSubmit(async (fields) => {
    await logIn(readField(fields, "password"), readField(fields, "code"));
    onLoggedIn();
  });

  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <Card className="w-full max-w-sm gap-6 p-6">
        <Card.Header className="items-center text-center">
          <img alt="" className="mb-4 size-12" src="/assets/icon.png" />
          <Typography type="h1" align="center" className="text-lg">
            Log in to {location.host}
          </Typography>
        </Card.Header>
        <Card.Content>
          <Form className="flex flex-col gap-4" onSubmit={handleSubmit}>
            <FormTextField
              isRequired
              autoComplete="current-password"
              label="Password"
              name="password"
              type="password"
            />
            {needsCode ? <CodeField /> : null}
            <ErrorAlert error={error} />
            <Button fullWidth type="submit" isPending={isPending}>
              Log in
            </Button>
          </Form>
        </Card.Content>
      </Card>
    </main>
  );
}

function CodeField() {
  const inputId = useId();

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={inputId}>Authenticator code</Label>
      <InputOTP
        required
        autoComplete="one-time-code"
        id={inputId}
        inputMode="numeric"
        maxLength={6}
        minLength={6}
        name="code"
        pasteTransformer={(pasted) => pasted.replace(/\D/g, "")}
        pattern={REGEXP_ONLY_DIGITS}
        variant="secondary"
      >
        <CodeSlots firstIndex={0} />
        <InputOTP.Separator />
        <CodeSlots firstIndex={3} />
      </InputOTP>
    </div>
  );
}

function CodeSlots({ firstIndex }: { firstIndex: number }) {
  return (
    <InputOTP.Group className="flex-1">
      {[0, 1, 2].map((position) => (
        <InputOTP.Slot key={position} index={firstIndex + position} />
      ))}
    </InputOTP.Group>
  );
}
