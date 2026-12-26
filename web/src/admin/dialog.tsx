import { Button, Modal } from "@heroui/react";
import type { KeyboardEvent, ReactNode } from "react";

import { ErrorAlert, useFormSubmit } from "./form_helpers";


type DialogFormProps = {
  title: string;
  submitLabel: string;
  submitVariant?: "primary" | "danger";

  // The dialog closes when this succeeds.
  onSubmit: (fields: FormData) => Promise<void>;
  children: ReactNode;
};

type FormDialogProps = DialogFormProps & {
  // The button that opens the dialog.
  trigger: ReactNode;
};

/**
 * What the dialog shows is removed when it closes, so it opens empty again.
 */
export function FormDialog({ trigger, ...formProps }: FormDialogProps) {
  return (
    <Modal>
      {trigger}
      <Modal.Backdrop isDismissable={false}>
        <Modal.Container>
          <Modal.Dialog>
            {({ close }) => <DialogForm {...formProps} close={close} />}
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}

/**
 * Cannot be closed while onSubmit runs, so its error is always seen.
 */
function DialogForm({
  title,
  submitLabel,
  submitVariant = "primary",
  onSubmit,
  close,
  children,
}: DialogFormProps & { close: () => void }) {
  const { isPending, error, handleSubmit } = useFormSubmit(async (fields) => {
    await onSubmit(fields);
    close();
  });

  function keepOpenWhilePending(event: KeyboardEvent) {
    if (isPending && event.key === "Escape") {
      event.stopPropagation();
    }
  }

  return (
    <form className="contents" onSubmit={handleSubmit} onKeyDown={keepOpenWhilePending}>
      <Modal.CloseTrigger isDisabled={isPending} />
      <Modal.Header>
        <Modal.Heading>{title}</Modal.Heading>
      </Modal.Header>
      <Modal.Body className="flex flex-col gap-4">
        {children}
        <ErrorAlert error={error} />
      </Modal.Body>
      <Modal.Footer>
        <Button slot="close" variant="tertiary" isDisabled={isPending}>
          Cancel
        </Button>
        <Button type="submit" variant={submitVariant} isPending={isPending}>
          {submitLabel}
        </Button>
      </Modal.Footer>
    </form>
  );
}
