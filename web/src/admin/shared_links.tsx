import { Copy, Plus, Xmark } from "@gravity-ui/icons";
import { Button } from "@heroui/react";
import type { ReactNode } from "react";

import type { Link, UtmTags } from "../../../server/links";
import { normalizeCode } from "../../../server/sources";
import { buildUtmParameters, copyLink, describeUtmTags } from "./copy_link";
import { FormDialog } from "./dialog";
import { FormTextField, readField } from "./form_helpers";


type ShareCodesProps = {
  // Null for a link that is not saved yet, so there is nothing to copy.
  link: Link | null;
  codes: string[];
  onChange: (codes: string[]) => void;
};

export function ShareCodes({ link, codes, onChange }: ShareCodesProps) {
  return (
    <SharedLinks
      title="Share codes"
      description="One for each place you share this link, to count them apart."
      link={link}
      items={codes.map((code) => ({
        label: code,
        parameters: { code },
        onRemove: () => onChange(codes.filter((other) => other !== code)),
      }))}
    >
      <FormDialog
        trigger={<AddButton label="Add a share code" />}
        title="New share code"
        submitLabel="Add"
        onSubmit={async (fields) => {
          const code = normalizeCode(readField(fields, "code"));

          if (code === "") {
            throw new Error("Use letters and numbers.");
          }

          onChange([...new Set([...codes, code])]);
        }}
      >
        <FormTextField autoFocus isRequired label="Code" name="code" placeholder="poster" />
      </FormDialog>
    </SharedLinks>
  );
}

type UtmLinksProps = {
  link: Link | null;
  utms: UtmTags[];
  onChange: (utms: UtmTags[]) => void;
};

export function UtmLinks({ link, utms, onChange }: UtmLinksProps) {
  return (
    <SharedLinks
      title="UTM links"
      description="Like share codes, but the destination sees them too."
      link={link}
      items={utms.map((tags) => ({
        label: describeUtmTags(tags),
        parameters: buildUtmParameters(tags),
        onRemove: () => onChange(utms.filter((other) => other !== tags)),
      }))}
    >
      <FormDialog
        trigger={<AddButton label="Add a UTM link" />}
        title="New UTM link"
        submitLabel="Add"
        onSubmit={async (fields) => {
          const tags = {
            source: readField(fields, "source").trim(),
            medium: readField(fields, "medium").trim() || undefined,
            campaign: readField(fields, "campaign").trim() || undefined,
            content: readField(fields, "content").trim() || undefined,
          };
          const isNew = utms.every((other) => describeUtmTags(other) !== describeUtmTags(tags));
          onChange(isNew ? [...utms, tags] : utms);
        }}
      >
        <FormTextField autoFocus isRequired label="Source" name="source" placeholder="linkedin" />
        <FormTextField label="Medium" name="medium" placeholder="social" />
        <FormTextField label="Campaign" name="campaign" placeholder="launch" />
        <FormTextField label="Content" name="content" placeholder="bio" />
      </FormDialog>
    </SharedLinks>
  );
}

function AddButton({ label }: { label: string }) {
  return (
    <Button aria-label={label} size="sm" variant="tertiary">
      <Plus />
      Add
    </Button>
  );
}

type SharedLinksProps = {
  title: string;
  description: string;
  link: Link | null;
  items: {
    label: string;

    // What is added to the link when it is copied.
    parameters: Record<string, string>;
    onRemove: () => void;
  }[];

  // The button that adds one.
  children: ReactNode;
};

function SharedLinks({ title, description, link, items, children }: SharedLinksProps) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0 text-sm">
          <p className="font-medium">{title}</p>
          <p className="text-pretty text-muted">{description}</p>
        </div>
        {children}
      </div>
      {items.length === 0 ? null : (
        <ul>
          {items.map(({ label, parameters, onRemove }) => (
            <li key={label} className="-me-2 flex items-center text-sm">
              <span className="me-auto truncate">{label}</span>
              {link === null ? null : (
                <Button
                  isIconOnly
                  aria-label={`Copy for ${label}`}
                  size="sm"
                  variant="ghost"
                  onPress={() => copyLink(link.slug, parameters)}
                >
                  <Copy />
                </Button>
              )}
              <Button
                isIconOnly
                aria-label={`Remove ${label}`}
                size="sm"
                variant="ghost"
                onPress={onRemove}
              >
                <Xmark />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
