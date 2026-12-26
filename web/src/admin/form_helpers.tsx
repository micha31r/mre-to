import { Alert, FieldError, Input, Label, TextField } from "@heroui/react";
import { useState } from "react";
import type { ComponentProps, SyntheticEvent } from "react";


export function useAction() {
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function run(action: () => Promise<void>) {
    setIsPending(true);
    setError(null);

    try {
      await action();
    } catch (caughtError) {
      setError(caughtError);
    } finally {
      setIsPending(false);
    }
  }

  return { isPending, error, run };
}

export function useFormSubmit(onSubmit: (fields: FormData) => Promise<void>) {
  const { isPending, error, run } = useAction();

  function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();

    // The form of a dialog must not also submit the form that the dialog was opened from.
    event.stopPropagation();
    const fields = new FormData(event.currentTarget);
    run(() => onSubmit(fields));
  }

  return { isPending, error, handleSubmit };
}

export function readField(fields: FormData, name: string): string {
  const value = fields.get(name);
  return typeof value === "string" ? value : "";
}

export function ErrorAlert({ error }: { error: unknown }) {
  if (error === null) {
    return null;
  }

  return (
    <Alert status="danger" role="alert">
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>
          {error instanceof Error ? error.message : "Something went wrong. Try again."}
        </Alert.Title>
      </Alert.Content>
    </Alert>
  );
}

type FormTextFieldProps = ComponentProps<typeof TextField> & {
  // Left out for a field with an aria-label.
  label?: string;
  placeholder?: string;
};

export function FormTextField({ label, placeholder, ...fieldProps }: FormTextFieldProps) {
  return (
    <TextField
      autoComplete="off"
      spellCheck="false"
      variant="secondary"
      {...fieldProps}
    >
      {label === undefined ? null : <Label className="after:content-none">{label}</Label>}
      <Input autoCapitalize="none" placeholder={placeholder} />
      <FieldError />
    </TextField>
  );
}
