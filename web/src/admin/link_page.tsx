import { Copy, TrashBin } from "@gravity-ui/icons";
import {
  Button,
  Card,
  FieldError,
  Input,
  InputGroup,
  Label,
  Switch,
  TextField,
  toast,
} from "@heroui/react";
import { useState } from "react";
import type { ReactNode } from "react";

import type { Link, LinkInput } from "../../../server/links";
import { changeLink, createLink } from "./admin_api";
import { copyLink } from "./copy_link";
import { ErrorAlert, FormTextField, useFormSubmit } from "./form_helpers";
import { DeleteLinkDialog } from "./links_page";
import { Page } from "./page";
import { openPageHash } from "./page_hash";
import { PreviewFields } from "./preview_fields";
import { ShareCodes, UtmLinks } from "./shared_links";


const FORM_ID = "link";

type LinkPageProps = {
  // Null for a new link.
  link: Link | null;
  onChanged: () => Promise<void>;
};

export function LinkPage({ link, onChanged }: LinkPageProps) {
  const [savedInput] = useState<LinkInput>(() => link ?? { slug: "", url: "", hasPassword: false });
  const [input, setInput] = useState(savedInput);

  // Null for a link that does not expire, and empty until a date is chosen.
  const [savedExpiry] = useState(() => toLocalDateTime(link?.expiresAt));
  const [expiry, setExpiry] = useState(savedExpiry);

  const isChanged =
    expiry !== savedExpiry || JSON.stringify(input) !== JSON.stringify(savedInput);

  const { isPending, error, handleSubmit } = useFormSubmit(async () => {
    const newInput = {
      ...input,
      expiresAt: expiry === null ? undefined : new Date(expiry).getTime(),
    };

    if (link === null) {
      const { slug } = await createLink(newInput);
      copyLink(slug);
    } else {
      await changeLink(link.slug, newInput);
      toast.success("Saved");
    }

    await onChanged();
    openPageHash("");
  });

  function change(changes: Partial<LinkInput>) {
    setInput({ ...input, ...changes });
  }

  return (
    <Page
      isInList
      title={link === null ? "New link" : link.slug}
      actions={
        <>
          {link === null ? null : (
            <DeleteLinkDialog
              slug={link.slug}
              trigger={
                <Button isIconOnly aria-label="Delete link" size="sm" variant="ghost">
                  <TrashBin />
                </Button>
              }
              onDeleted={async () => {
                await onChanged();
                openPageHash("");
              }}
            />
          )}
          <Button
            form={FORM_ID}
            isDisabled={!isChanged}
            isPending={isPending}
            size="sm"
            type="submit"
          >
            {link === null ? "Create link" : "Save"}
          </Button>
        </>
      }
    >
      <form className="contents" id={FORM_ID} onSubmit={handleSubmit}>
        <ErrorAlert error={error} />
        <Card>
          <Card.Content className="gap-4">
            <AddressField link={link} value={input.slug} onChange={(slug) => change({ slug })} />
            <FormTextField
              isRequired
              inputMode="url"
              label="Destination"
              placeholder="example.com"
              value={input.url}
              onChange={(url) => change({ url })}
            />
            <TextField
              maxLength={200}
              value={input.note ?? ""}
              variant="secondary"
              onChange={(note) => change({ note })}
            >
              <Label>Note</Label>
              <Input placeholder="Only you see this" />
            </TextField>
          </Card.Content>
        </Card>
        <Card>
          <Card.Content className="gap-5">
            <ShareCodes
              link={link}
              codes={input.codes ?? []}
              onChange={(codes) => change({ codes })}
            />
            <UtmLinks link={link} utms={input.utms ?? []} onChange={(utms) => change({ utms })} />
            <Option
              title="Custom preview"
              description="What chat apps show for this link."
              isOn={input.preview !== undefined}
              onChange={(isOn) => change({ preview: isOn ? (savedInput.preview ?? {}) : undefined })}
            >
              <PreviewFields
                preview={input.preview ?? {}}
                url={input.url}
                isProtected={input.hasPassword}
                onChange={(preview) => change({ preview })}
              />
            </Option>
            <Option
              title="Expiry"
              description="Stop the link at a date and time."
              isOn={expiry !== null}
              onChange={(isOn) => setExpiry(isOn ? (savedExpiry ?? "") : null)}
            >
              <FormTextField
                isRequired
                aria-label="Expiry"
                type="datetime-local"
                value={expiry ?? ""}
                onChange={setExpiry}
              />
            </Option>
            <Option
              title="Password"
              description="Ask for it before the link opens."
              isOn={input.hasPassword}
              onChange={(hasPassword) => change({ hasPassword, password: undefined })}
            >
              <FormTextField
                isRequired={!link?.hasPassword}
                aria-label="Password"
                placeholder={link?.hasPassword ? "Unchanged" : undefined}
                value={input.password ?? ""}
                onChange={(password) => change({ password: password || undefined })}
              />
            </Option>
          </Card.Content>
        </Card>
      </form>
    </Page>
  );
}

type AddressFieldProps = {
  link: Link | null;
  value: string;
  onChange: (value: string) => void;
};

function AddressField({ link, value, onChange }: AddressFieldProps) {
  return (
    <TextField
      autoComplete="off"
      isRequired={link !== null}
      spellCheck="false"
      value={value}
      onChange={onChange}
    >
      <Label className="after:content-none">Address</Label>
      <InputGroup variant="secondary">
        <InputGroup.Prefix className="pe-0 text-base sm:text-sm">
          {location.host}/
        </InputGroup.Prefix>
        <InputGroup.Input
          autoCapitalize="none"
          className="ps-0.5"
          placeholder={link === null ? "random" : undefined}
        />
        {link === null ? null : (
          <InputGroup.Suffix className="pe-1">
            <Button
              isIconOnly
              aria-label="Copy link"
              size="sm"
              variant="ghost"
              onPress={() => copyLink(link.slug)}
            >
              <Copy />
            </Button>
          </InputGroup.Suffix>
        )}
      </InputGroup>
      <FieldError />
    </TextField>
  );
}

type OptionProps = {
  title: string;
  description: string;
  isOn: boolean;
  onChange: (isOn: boolean) => void;

  // The fields that show while the option is on.
  children: ReactNode;
};

function Option({ title, description, isOn, onChange, children }: OptionProps) {
  return (
    <div className="flex flex-col gap-4">
      <Switch isSelected={isOn} onChange={onChange}>
        <Switch.Content className="w-full justify-between gap-4">
          <span className="min-w-0">
            {title}
            <span className="block font-normal text-pretty text-muted">{description}</span>
          </span>
          <Switch.Control>
            <Switch.Thumb />
          </Switch.Control>
        </Switch.Content>
      </Switch>
      {isOn ? children : null}
    </div>
  );
}

/**
 * Returns the value of a datetime-local field, which is in the browser's time zone.
 */
function toLocalDateTime(milliseconds: number | undefined): string | null {
  if (milliseconds === undefined) {
    return null;
  }

  const offsetMilliseconds = new Date(milliseconds).getTimezoneOffset() * 60 * 1000;
  const localDate = new Date(milliseconds - offsetMilliseconds);
  return localDate.toISOString().slice(0, "2026-01-31T09:30".length);
}
