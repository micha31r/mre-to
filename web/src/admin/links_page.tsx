import { Copy, Plus, TrashBin } from "@gravity-ui/icons";
import { Button, Chip, EmptyState, SearchField, Skeleton, Table, toast } from "@heroui/react";
import type { ReactNode } from "react";

import type { Link } from "../../../server/links";
import { deleteLink } from "./admin_api";
import { buildUtmParameters, copyLink, describeUtmTags } from "./copy_link";
import { FormDialog } from "./dialog";
import { ErrorAlert } from "./form_helpers";
import { Page, SettingsMenu } from "./page";
import { openPageHash } from "./page_hash";


type LinksPageProps = {
  // Null while they load.
  links: Link[] | null;
  error: unknown;
  search: string;
  onSearch: (search: string) => void;
  onChanged: () => Promise<void>;
};

export function LinksPage({ links, error, search, onSearch, onChanged }: LinksPageProps) {
  const searchedText = search.trim().toLowerCase();
  const foundLinks = links?.filter(({ slug, url, note = "" }) =>
    [slug, url, note].some((text) => text.toLowerCase().includes(searchedText)),
  );

  return (
    <Page
      title="Links"
      actions={
        <>
          <Button size="sm" onPress={() => openPageHash("new")}>
            <Plus />
            New link
          </Button>
          <SettingsMenu />
        </>
      }
    >
      <SearchField
        fullWidth
        aria-label="Search links"
        value={search}
        variant="secondary"
        onChange={onSearch}
      >
        <SearchField.Group>
          <SearchField.SearchIcon />
          <SearchField.Input
            placeholder={links === null ? "Search" : `Search ${describeLinkCount(links.length)}`}
          />
          <SearchField.ClearButton />
        </SearchField.Group>
      </SearchField>
      <ErrorAlert error={error} />
      {links === null && error !== null ? null : (
        <Table>
          <Table.ScrollContainer>
            <Table.Content aria-label="Links">
              <Table.Header className="sr-only">
                <Table.Column isRowHeader>Link</Table.Column>
                <Table.Column>Actions</Table.Column>
              </Table.Header>
              <Table.Body
                renderEmptyState={() => (
                  <EmptyState className="py-10 text-center">
                    {links?.length === 0 ? "You have no links yet." : "No links match."}
                  </EmptyState>
                )}
              >
                {foundLinks?.map((link) => (
                  <Table.Row
                    key={link.slug}
                    className="cursor-(--cursor-interactive)"
                    href={`#links/${link.slug}`}
                    id={link.slug}
                    textValue={link.slug}
                  >
                    <Table.Cell className="w-full max-w-0">
                      <LinkSummary link={link} />
                    </Table.Cell>
                    <Table.Cell className="align-top">
                      <div className="-my-2 flex justify-end md:-my-1.5">
                        <Button
                          isIconOnly
                          aria-label={`Copy /${link.slug}`}
                          size="sm"
                          variant="ghost"
                          onPress={() => copyLink(link.slug)}
                        >
                          <Copy />
                        </Button>
                        <DeleteLinkDialog
                          slug={link.slug}
                          trigger={
                            <Button
                              isIconOnly
                              aria-label={`Delete /${link.slug}`}
                              size="sm"
                              variant="ghost"
                            >
                              <TrashBin />
                            </Button>
                          }
                          onDeleted={onChanged}
                        />
                      </div>
                    </Table.Cell>
                  </Table.Row>
                )) ?? renderLoadingRows()}
              </Table.Body>
            </Table.Content>
          </Table.ScrollContainer>
        </Table>
      )}
    </Page>
  );
}

function describeLinkCount(count: number): string {
  return count === 1 ? "1 link" : `${count} links`;
}

function LinkSummary({ link }: { link: Link }) {
  const { slug, url, note, codes = [], utms = [] } = link;

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-medium wrap-anywhere">/{slug}</span>
        <LinkChips link={link} />
      </div>
      {note === undefined ? null : <p className="truncate">{note}</p>}
      <p className="truncate text-muted">{url}</p>
      {codes.length + utms.length === 0 ? null : (
        <div className="mt-1 flex flex-wrap gap-1">
          {codes.map((code) => (
            <CopyButton key={code} label={code} onPress={() => copyLink(slug, { code })} />
          ))}
          {utms.map((tags) => (
            <CopyButton
              key={describeUtmTags(tags)}
              label={describeUtmTags(tags)}
              onPress={() => copyLink(slug, buildUtmParameters(tags))}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function CopyButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Button
      aria-label={`Copy for ${label}`}
      className="h-7 max-w-full gap-1.5 px-2.5 text-xs [&_svg]:size-3"
      size="sm"
      variant="tertiary"
      onPress={onPress}
    >
      <Copy />
      <span className="truncate">{label}</span>
    </Button>
  );
}

function LinkChips({ link }: { link: Link }) {
  return (
    <>
      {link.hasPassword ? <Chip size="sm">Password</Chip> : null}
      {link.preview === undefined ? null : <Chip size="sm">Preview</Chip>}
      {link.expiresAt === undefined ? null : (
        <Chip className="whitespace-nowrap" size="sm">
          {describeExpiry(link.expiresAt)}
        </Chip>
      )}
    </>
  );
}

function describeExpiry(expiresAt: number): string {
  if (expiresAt <= Date.now()) {
    return "Expired";
  }

  return `Until ${new Date(expiresAt).toLocaleDateString(undefined, { dateStyle: "medium" })}`;
}

function renderLoadingRows() {
  return [1, 2, 3].map((row) => (
    <Table.Row key={row} id={`loading_${row}`}>
      <Table.Cell className="w-full">
        <Skeleton className="my-0.5 h-4 w-24 rounded-full" />
        <Skeleton className="mt-2 mb-0.5 h-4 w-48 rounded-full" />
      </Table.Cell>
      <Table.Cell>{null}</Table.Cell>
    </Table.Row>
  ));
}

type DeleteLinkDialogProps = {
  slug: string;
  trigger: ReactNode;
  onDeleted: () => Promise<void>;
};

export function DeleteLinkDialog({ slug, trigger, onDeleted }: DeleteLinkDialogProps) {
  return (
    <FormDialog
      trigger={trigger}
      title={`Delete /${slug}?`}
      submitLabel="Delete"
      submitVariant="danger"
      onSubmit={async () => {
        await deleteLink(slug);
        toast.success(`Deleted /${slug}`);
        await onDeleted();
      }}
    >
      <p>It stops working wherever you shared it.</p>
    </FormDialog>
  );
}
