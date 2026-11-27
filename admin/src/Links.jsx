import { ArrowRightFromSquare, Copy, Plus, TrashBin } from '@gravity-ui/icons';
import { Button, Card, Chip, EmptyState, SearchField, Spinner, Table, Tooltip, toast } from '@heroui/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from './api.js';
import DeleteDialog from './DeleteDialog.jsx';
import { ago, dateTime } from './format.js';
import LinkEditor from './LinkEditor.jsx';
import ResetStatsDialog from './ResetStatsDialog.jsx';
import ThemeToggle from './ThemeToggle.jsx';

export default function Links({ origin, theme, setTheme }) {
  const host = origin.replace(/^https?:\/\//, '');
  const [links, setLinks] = useState(null);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(null); // { link } to edit, { link: null } for a new one
  const [deleting, setDeleting] = useState(null);
  const [resetting, setResetting] = useState(false);

  const load = useCallback(async () => {
    const data = await api('links');
    setLinks(data.links);
  }, []);

  useEffect(() => {
    load().catch((err) => toast.danger(err.message));
  }, [load]);

  // Live updates: every 10 seconds (while the tab is visible) ask for the
  // revision, one Redis read, and reload only when it has changed.
  const [revision, setRevision] = useState(null);
  useEffect(() => {
    let last = null;
    let busy = false;
    async function check() {
      if (busy || document.visibilityState !== 'visible') return;
      busy = true;
      try {
        const { revision: next } = await api('revision');
        if (last !== null && next !== last) await load();
        last = next;
        setRevision(next);
      } catch {
        // Offline or signed out: the next check tries again.
      } finally {
        busy = false;
      }
    }
    check();
    const timer = setInterval(check, 10_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [load]);

  // `params` is added as the query: { code } for a share code, or UTM tags.
  async function copy(slug, params = {}) {
    const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
    const path = `${slug}${query ? `?${query}` : ''}`;
    const url = `${origin}/${path}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success(`Copied ${host}/${path}`);
    } catch {
      toast(url);
    }
  }

  async function signOut() {
    await api('logout', { method: 'POST' }).catch(() => {});
    location.reload();
  }

  const rows = useMemo(() => {
    if (!links) return [];
    const q = query.trim().toLowerCase();
    return links
      .filter(({ link }) => !q || [link.slug, link.url, link.note].some((v) => (v || '').toLowerCase().includes(q)))
      .sort((a, b) => (a.link.slug === '' ? -1 : b.link.slug === '' ? 1 : 0)) // home page first
      .map((item) => ({ ...item, id: item.link.slug === '' ? '/' : item.link.slug }));
  }, [links, query]);

  const totals = useMemo(() => {
    const all = links ?? [];
    const top = [...all].sort((a, b) => b.clicks - a.clicks)[0];
    return {
      links: all.filter((i) => i.link.slug !== '').length,
      clicks: all.reduce((n, i) => n + i.clicks, 0),
      top: top?.clicks ? `/${top.link.slug}` : '–',
    };
  }, [links]);

  const actions = (item) => (
    <div className="flex justify-end gap-1">
      <IconButton label="Copy short link" onPress={() => copy(item.link.slug)}>
        <Copy />
      </IconButton>
      {/* The home page can't be deleted (reset it from its dialog); the
          disabled button keeps every row's actions lined up. */}
      <IconButton
        label={item.link.slug === '' ? 'The home page can’t be deleted' : 'Delete'}
        danger
        isDisabled={item.link.slug === ''}
        onPress={() => setDeleting(item.link)}
      >
        <TrashBin />
      </IconButton>
    </div>
  );

  const empty = (
    <EmptyState className="flex flex-col items-center gap-1 py-12 text-center">
      <span className="text-sm font-medium">{query ? 'No matching links' : 'No links yet'}</span>
      <span className="text-sm text-muted">{query ? 'Try a different search.' : 'Create one with New link.'}</span>
    </EmptyState>
  );

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-6 sm:gap-6 sm:px-6 sm:py-10">
      <header className="flex items-center gap-2 sm:gap-3">
        <div className="mr-auto min-w-0">
          <h1 className="text-xl font-semibold sm:text-2xl">Link Shortener</h1>
          <p className="truncate text-sm text-muted">Short links on {host}</p>
        </div>
        <ThemeToggle theme={theme} setTheme={setTheme} />
        {/* Icon only on phones, with a label from sm up. */}
        <span className="sm:hidden">
          <IconButton label="Sign out" onPress={signOut}>
            <ArrowRightFromSquare />
          </IconButton>
        </span>
        <Button variant="ghost" onPress={signOut} className="hidden sm:inline-flex">
          <ArrowRightFromSquare />
          Sign out
        </Button>
      </header>

      <section className="grid grid-cols-3 gap-3 sm:gap-4" aria-label="Totals">
        <Stat label="Links" value={totals.links.toLocaleString()} />
        <Stat label="Total clicks" value={totals.clicks.toLocaleString()} />
        <Stat label="Most clicked" value={totals.top} />
      </section>

      {/* items-stretch + h-auto: the button takes the search field's height. */}
      <div className="flex items-stretch gap-3">
        <SearchField aria-label="Search links" value={query} onChange={setQuery} fullWidth className="min-w-0 flex-1">
          <SearchField.Group>
            <SearchField.SearchIcon />
            <SearchField.Input placeholder="Search links" />
            <SearchField.ClearButton />
          </SearchField.Group>
        </SearchField>
        <Button onPress={() => setEditing({ link: null })} className="h-auto shrink-0">
          <Plus />
          New link
        </Button>
      </div>

      {links === null ? (
        <div className="grid place-items-center py-16">
          <Spinner />
        </div>
      ) : (
        <>
          {/* Phones: one row per link, status at the top right. */}
          <Card className="p-0 sm:hidden">
            {rows.length === 0 ? (
              empty
            ) : (
              <ul className="divide-y divide-separator">
                {rows.map((item) => (
                  <li key={item.id} className="flex flex-col gap-2 px-4 py-3">
                    <button
                      type="button"
                      className="flex min-w-0 cursor-pointer flex-col gap-0.5 rounded-lg text-start outline-none focus-visible:ring-2 focus-visible:ring-focus"
                      onClick={() => setEditing({ link: item.link })}
                    >
                      <span className="flex items-start justify-between gap-3">
                        <span className="min-w-0 truncate font-medium">/{item.link.slug}</span>
                        <span className="flex shrink-0 flex-wrap justify-end gap-1.5">
                          <LinkChips link={item.link} />
                        </span>
                      </span>
                      {item.link.note && <span className="truncate text-sm text-muted">{item.link.note}</span>}
                      <span className="truncate text-sm text-muted">{item.link.url}</span>
                    </button>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm tabular-nums text-muted">
                        {item.clicks.toLocaleString()} {item.clicks === 1 ? 'click' : 'clicks'}
                        {item.lastClick ? ` · ${ago(item.lastClick, 'short')}` : ''}
                      </span>
                      {actions(item)}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Tablets and up: a table. */}
          <Table className="hidden sm:block">
            <Table.ScrollContainer>
              <Table.Content aria-label="Short links" onRowAction={(id) => setEditing({ link: rows.find((r) => r.id === id)?.link })}>
                <Table.Header>
                  <Table.Column>Status</Table.Column>
                  <Table.Column isRowHeader>Short link</Table.Column>
                  <Table.Column className="hidden md:table-cell">Destination</Table.Column>
                  <Table.Column className="text-end">Clicks</Table.Column>
                  <Table.Column className="text-end">
                    <span className="sr-only">Actions</span>
                  </Table.Column>
                </Table.Header>
                <Table.Body items={rows} renderEmptyState={() => empty}>
                  {(item) => (
                    <Table.Row id={item.id} className="cursor-pointer" /* clicking a row opens it */>
                      <Table.Cell>
                        <div className="flex flex-wrap gap-1.5">
                          <LinkChips link={item.link} />
                        </div>
                      </Table.Cell>
                      <Table.Cell>
                        <div className="flex min-w-0 flex-col gap-1">
                          <span className="font-medium">/{item.link.slug}</span>
                          {item.link.note && <span className="text-xs text-muted">{item.link.note}</span>}
                          {/* No Destination column until md. */}
                          <span className="max-w-[14rem] truncate text-xs text-muted md:hidden">{item.link.url}</span>
                        </div>
                      </Table.Cell>
                      <Table.Cell className="hidden md:table-cell">
                        <span className="block max-w-xs truncate text-muted" title={item.link.url}>
                          {item.link.url}
                        </span>
                      </Table.Cell>
                      <Table.Cell className="text-end">
                        <div className="flex flex-col items-end" title={item.lastClick ? `Last click ${dateTime(item.lastClick)}` : undefined}>
                          <span className="font-medium tabular-nums">{item.clicks.toLocaleString()}</span>
                          <span className="text-xs text-muted">{item.lastClick ? ago(item.lastClick) : 'no clicks'}</span>
                        </div>
                      </Table.Cell>
                      <Table.Cell>{actions(item)}</Table.Cell>
                    </Table.Row>
                  )}
                </Table.Body>
              </Table.Content>
            </Table.ScrollContainer>
          </Table>

          <div className="flex justify-end">
            <Button variant="ghost" size="sm" className="text-danger" onPress={() => setResetting(true)}>
              Reset all stats
            </Button>
          </div>
        </>
      )}

      {resetting && (
        <ResetStatsDialog
          onClose={() => setResetting(false)}
          onReset={async () => {
            setResetting(false);
            await load();
            toast.success('All stats reset');
          }}
        />
      )}

      {editing && (
        <LinkEditor
          revision={revision}
          link={editing.link}
          host={host}
          origin={origin}
          onClose={() => setEditing(null)}
          onSaved={async (saved, isNew) => {
            setEditing(null);
            await load();
            if (isNew) await copy(saved.slug);
            else toast.success('Saved');
          }}
          onDelete={(link) => setDeleting(link)}
          onCopy={copy}
        />
      )}

      {deleting && (
        <DeleteDialog
          link={deleting}
          host={host}
          onClose={() => setDeleting(null)}
          onDeleted={async () => {
            const wasRoot = deleting.slug === '';
            setDeleting(null);
            setEditing(null);
            await load();
            toast.success(wasRoot ? 'Home page reset' : `Deleted ${host}/${deleting.slug}`);
          }}
        />
      )}
    </main>
  );
}

function Stat({ label, value }) {
  return (
    <Card className="max-sm:p-3">
      <Card.Header>
        <Card.Description className="truncate max-sm:text-xs">{label}</Card.Description>
        {/* leading-normal: truncate hides overflow, so a tight line height clips descenders. */}
        <Card.Title className="truncate text-lg leading-normal tabular-nums sm:text-2xl">{value}</Card.Title>
      </Card.Header>
    </Card>
  );
}

function IconButton({ label, onPress, danger = false, isDisabled = false, children }) {
  return (
    <Tooltip delay={300} isDisabled={isDisabled}>
      <Button isIconOnly size="sm" variant="ghost" aria-label={label} onPress={onPress} isDisabled={isDisabled} className={danger ? 'text-danger' : undefined}>
        {children}
      </Button>
      <Tooltip.Content>{label}</Tooltip.Content>
    </Tooltip>
  );
}

export function LinkChips({ link }) {
  const expired = link.expiresAt && link.expiresAt <= Date.now();
  return (
    <>
      {link.slug === '' && (
        <Chip size="sm" variant="soft" color="accent">
          Home
        </Chip>
      )}
      {link.protected && (
        <Chip size="sm" variant="soft" color="warning">
          Password
        </Chip>
      )}
      {link.preview && (
        <Chip size="sm" variant="soft">
          Preview
        </Chip>
      )}
      {link.expiresAt && (
        <Chip size="sm" variant="soft" color={expired ? 'danger' : 'default'}>
          {expired ? 'Expired' : `Expires ${ago(link.expiresAt)}`}
        </Chip>
      )}
    </>
  );
}
