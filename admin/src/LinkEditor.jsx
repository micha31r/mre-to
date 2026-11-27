import { Copy, Picture } from '@gravity-ui/icons';
import {
  Alert,
  Button,
  Calendar,
  Card,
  DateField,
  DatePicker,
  Description,
  Input,
  InputGroup,
  Label,
  Modal,
  Radio,
  RadioGroup,
  Switch,
  Tabs,
  Tag,
  TagGroup,
  TextArea,
  TextField,
  TimeField,
} from '@heroui/react';
import { fromDate, getLocalTimeZone, now } from '@internationalized/date';
import { useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { bytes } from './format.js';
import { normalizeCode } from '../../src/sources.js';
import Stats from './Stats.jsx';

// Like the server: "google.com" means https://google.com.
const withScheme = (s) => {
  const t = s.trim();
  return !t || /^[a-z][a-z0-9+.-]*:\/\//i.test(t) ? t : `https://${t}`;
};
const isHttpUrl = (s) => /^https?:\/\/[^\s/]+\.[^\s]+$/.test(withScheme(s));

// Waits until `value` stops changing for `ms` before returning it.
function useDebounced(value, ms) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

export default function LinkEditor({ link, host, origin, revision, onClose, onSaved, onDelete, onCopy }) {
  const isNew = !link;
  const isRoot = link?.slug === '';
  // Existing links open on Stats, so nothing gets edited by accident.
  const [tab, setTab] = useState(isNew ? 'details' : 'stats');

  // Stats load when the dialog opens and again when the revision changes (a
  // click or edit somewhere); switching tabs doesn't refetch them.
  const [stats, setStats] = useState({ data: null, error: '' });
  useEffect(() => {
    if (isNew) return;
    api(`link?slug=${encodeURIComponent(link.slug)}`)
      .then((data) => setStats({ data: data.stats, error: '' }))
      .catch((err) => setStats({ data: null, error: err.message }));
  }, [isNew, link, revision]);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  const [slug, setSlug] = useState(link?.slug ?? '');
  const [url, setUrl] = useState(link?.url ?? '');
  const [note, setNote] = useState(link?.note ?? '');
  const [expires, setExpires] = useState(link?.expiresAt ? fromDate(new Date(link.expiresAt), getLocalTimeZone()) : null);
  const [isProtected, setProtected] = useState(Boolean(link?.protected));
  const [password, setPassword] = useState('');
  const [hasPreview, setHasPreview] = useState(Boolean(link?.preview));
  const [title, setTitle] = useState(link?.preview?.title ?? '');
  const [description, setDescription] = useState(link?.preview?.description ?? '');
  const [imageMode, setImageMode] = useState(link?.preview?.noImage ? 'none' : link?.preview?.image ? 'custom' : 'destination');
  const [image, setImage] = useState(link?.preview?.image ?? '');
  const [codes, setCodes] = useState(link?.codes ?? []);
  const [utms, setUtms] = useState(link?.utms ?? []);
  const emptyUtm = { source: '', medium: '', campaign: '', content: '' };
  const [utmDraft, setUtmDraft] = useState(emptyUtm);
  const utmKey = (u) => [u.source, u.medium, u.campaign, u.content].map((v) => (v ?? '').trim()).join('|');
  function addUtm() {
    const next = Object.fromEntries(Object.entries(utmDraft).map(([k, v]) => [k, v.trim() || undefined]));
    if (next.source && !utms.some((u) => utmKey(u) === utmKey(next))) setUtms([...utms, next]);
    setUtmDraft(emptyUtm);
  }
  const [newCode, setNewCode] = useState('');
  const pendingCode = normalizeCode(newCode);
  function addCode() {
    if (pendingCode && !codes.includes(pendingCode)) setCodes([...codes, pendingCode]);
    setNewCode('');
  }

  // The destination's own preview, which blank fields fall back to.
  const destinationUrl = useDebounced(withScheme(url), 500);
  const [destination, setDestination] = useState({ url: null, meta: {}, loading: false });
  useEffect(() => {
    if (!hasPreview || isProtected || !isHttpUrl(destinationUrl)) return;
    let current = true;
    setDestination({ url: destinationUrl, meta: {}, loading: true });
    api(`meta?url=${encodeURIComponent(destinationUrl)}`)
      .then(({ meta }) => current && setDestination({ url: destinationUrl, meta, loading: false }))
      .catch(() => current && setDestination({ url: destinationUrl, meta: {}, loading: false }));
    return () => {
      current = false;
    };
  }, [hasPreview, isProtected, destinationUrl]);
  const meta = !isProtected && destination.url === destinationUrl ? destination.meta : {};

  // Turning the custom preview on fills empty fields with the destination's
  // own title and description (once they've loaded), ready to edit.
  const autofill = useRef(false);
  function togglePreview(on) {
    setHasPreview(on);
    autofill.current = on;
  }
  useEffect(() => {
    if (!autofill.current || !hasPreview || destination.loading || destination.url !== destinationUrl) return;
    autofill.current = false;
    setTitle((t) => t || destination.meta.title || '');
    setDescription((d) => d || destination.meta.description || '');
  }, [hasPreview, destination, destinationUrl]);

  const previewImage = imageMode === 'none' ? null : imageMode === 'custom' ? withScheme(image) : meta.image;
  const checkedImage = useDebounced(previewImage && isHttpUrl(previewImage) ? previewImage : null, 500);
  const [imageCheck, setImageCheck] = useState(null);
  useEffect(() => {
    setImageCheck(null);
    if (!hasPreview || !checkedImage) return;
    let current = true;
    api(`image?url=${encodeURIComponent(checkedImage)}`)
      .then((data) => current && setImageCheck({ url: checkedImage, ...data }))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [hasPreview, checkedImage]);

  // Everything Save would send, so the form can tell whether it changed.
  // Preview fields only count while the preview is on; text is trimmed.
  const formState = () =>
    JSON.stringify({
      slug: slug.trim(),
      url: url.trim(),
      note: note.trim(),
      expires: expires ? expires.toDate().getTime() : null,
      isProtected,
      password,
      preview: hasPreview ? { title: title.trim(), description: description.trim(), imageMode, image: imageMode === 'custom' ? image.trim() : '' } : null,
      codes,
      utms,
      // Typed but not yet added: Save includes these, so they're a change.
      pendingCode: pendingCode && !codes.includes(pendingCode) ? pendingCode : '',
      utmDraft: utmDraft.source.trim() ? utmDraft : null,
    });
  const [initialState] = useState(formState);
  const changed = isNew || formState() !== initialState;

  async function save() {
    if (!changed) return; // e.g. Enter pressed with nothing edited
    setError('');
    setPending(true);
    const body = {
      slug,
      url,
      note,
      expiresAt: expires ? expires.toDate().getTime() : null,
      protected: isProtected,
      password,
      preview: hasPreview ? { title, description, image: imageMode === 'custom' ? image : '', noImage: imageMode === 'none' } : {},
      // A code still typed in the box counts as added.
      codes: pendingCode && !codes.includes(pendingCode) ? [...codes, pendingCode] : codes,
      // A UTM set still typed in the boxes counts as added.
      utms: utmDraft.source.trim() ? [...utms, utmDraft] : utms,
    };
    try {
      const { link: saved } = isNew
        ? await api('links', { method: 'POST', body })
        : await api(`link?slug=${encodeURIComponent(link.slug)}`, { method: 'PUT', body });
      await onSaved(saved, isNew);
    } catch (err) {
      setError(err.message);
      setPending(false);
    }
  }

  const details = (
    <form
      id="link-form"
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <TextField variant="secondary" value={slug} onChange={setSlug} isDisabled={isRoot} autoFocus={isNew}>
        <Label>Short link</Label>
        <InputGroup variant="secondary">
          <InputGroup.Prefix>{host}/</InputGroup.Prefix>
          <InputGroup.Input placeholder={isNew ? 'random' : ''} autoCapitalize="off" autoComplete="off" spellCheck={false} />
        </InputGroup>
        <Description>
          {isRoot ? `Where ${host} itself sends visitors.` : isNew ? 'Leave blank for a random 5-character slug.' : 'Renaming keeps the stats.'}
        </Description>
      </TextField>

      {/* type="text" so the browser doesn't reject "google.com"; the server adds https://. */}
      <TextField variant="secondary" value={url} onChange={setUrl} isRequired>
        <Label>Destination</Label>
        <Input variant="secondary" placeholder="example.com/page" inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
      </TextField>

      <TextField variant="secondary" value={note} onChange={setNote}>
        <Label>Note</Label>
        <Input variant="secondary" maxLength={200} />
        <Description>Only you see this.</Description>
      </TextField>

      <div className="flex items-end gap-2">
        <DatePicker
          className="flex-1"
          value={expires}
          onChange={setExpires}
          granularity="minute"
          hideTimeZone
          placeholderValue={now(getLocalTimeZone())}
          minValue={now(getLocalTimeZone())}
        >
          {({ state }) => (
            <>
              <Label>Expires</Label>
              <DateField.Group fullWidth variant="secondary">
                <DateField.Input>{(segment) => <DateField.Segment segment={segment} />}</DateField.Input>
                <DateField.Suffix>
                  <DatePicker.Trigger>
                    <DatePicker.TriggerIndicator />
                  </DatePicker.Trigger>
                </DateField.Suffix>
              </DateField.Group>
              <DatePicker.Popover>
                <Calendar aria-label="Expiry date">
                  <Calendar.Header>
                    <Calendar.YearPickerTrigger>
                      <Calendar.YearPickerTriggerHeading />
                      <Calendar.YearPickerTriggerIndicator />
                    </Calendar.YearPickerTrigger>
                    <Calendar.NavButton slot="previous" />
                    <Calendar.NavButton slot="next" />
                  </Calendar.Header>
                  <Calendar.Grid>
                    <Calendar.GridHeader>{(day) => <Calendar.HeaderCell>{day}</Calendar.HeaderCell>}</Calendar.GridHeader>
                    <Calendar.GridBody>{(date) => <Calendar.Cell date={date} />}</Calendar.GridBody>
                  </Calendar.Grid>
                  <Calendar.YearPickerGrid>
                    <Calendar.YearPickerGridBody>{({ year }) => <Calendar.YearPickerCell year={year} />}</Calendar.YearPickerGridBody>
                  </Calendar.YearPickerGrid>
                </Calendar>
                <div className="flex items-center justify-between gap-3 px-3 pb-3">
                  <span className="text-sm text-muted">Time</span>
                  <TimeField aria-label="Time" granularity="minute" hideTimeZone value={state.timeValue} onChange={(v) => state.setTimeValue(v)}>
                    <TimeField.Group variant="secondary">
                      <TimeField.Input>{(segment) => <TimeField.Segment segment={segment} />}</TimeField.Input>
                    </TimeField.Group>
                  </TimeField>
                </div>
              </DatePicker.Popover>
              <Description>{expires ? 'After this, the link shows “This link has expired”.' : 'Never expires.'}</Description>
            </>
          )}
        </DatePicker>
        {expires && (
          <Button variant="tertiary" onPress={() => setExpires(null)} className="mb-6">
            Clear
          </Button>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <Switch isSelected={isProtected} onChange={setProtected}>
          <Switch.Content>
            <Switch.Control>
              <Switch.Thumb />
            </Switch.Control>
            Password protect
          </Switch.Content>
          <Description>Visitors enter a password before they’re sent on.</Description>
        </Switch>
        {isProtected && (
          <TextField variant="secondary" value={password} onChange={setPassword} type="password">
            <Label>Link password</Label>
            {/* A password for visitors, not an account: keep password managers from saving or filling it. */}
            <Input
              variant="secondary"
              autoComplete="off"
              data-bwignore="true"
              data-1p-ignore="true"
              data-lpignore="true"
              data-form-type="other"
              placeholder={link?.protected ? 'Leave blank to keep the current password' : ''}
            />
          </TextField>
        )}
      </div>

      <div className="flex flex-col gap-4">
        <Switch isSelected={hasPreview} onChange={togglePreview}>
          <Switch.Content>
            <Switch.Control>
              <Switch.Thumb />
            </Switch.Control>
            Custom preview
          </Switch.Content>
          <Description>Change what iMessage, WhatsApp, Slack and others show. Blank fields keep the destination’s own.</Description>
        </Switch>

        {hasPreview && (
          <>
            <TextField variant="secondary" value={title} onChange={setTitle}>
              <Label>Title</Label>
              <Input variant="secondary" maxLength={200} placeholder={meta.title || 'Destination’s title'} />
            </TextField>
            <TextField variant="secondary" value={description} onChange={setDescription}>
              <Label>Description</Label>
              <TextArea variant="secondary" rows={2} maxLength={500} placeholder={meta.description || 'Destination’s description'} />
            </TextField>
            <div className="flex flex-col gap-2">
              <Label id="image-mode-label">Image</Label>
              <RadioGroup variant="secondary" aria-labelledby="image-mode-label" value={imageMode} onChange={setImageMode} orientation="horizontal">
                {[
                  ['destination', 'Destination’s'],
                  ['custom', 'Custom'],
                  ['none', 'No image'],
                ].map(([value, label]) => (
                  <Radio key={value} value={value}>
                    <Radio.Content>
                      <Radio.Control>
                        <Radio.Indicator />
                      </Radio.Control>
                      <Label>{label}</Label>
                    </Radio.Content>
                  </Radio>
                ))}
              </RadioGroup>
            </div>
            {imageMode === 'custom' && (
              <TextField variant="secondary" value={image} onChange={setImage}>
                <Label>Image URL</Label>
                <Input variant="secondary" placeholder="example.com/image.png" inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
              </TextField>
            )}

            <PreviewCard
              host={host}
              title={title.trim() || meta.title || hostnameOf(url) || 'Untitled'}
              description={description.trim() || meta.description}
              image={previewImage}
              loading={destination.loading}
            />
            {isProtected && (
              <p className="text-sm text-muted">Password-protected links only show what you fill in here, so the destination stays private.</p>
            )}
            {imageCheck && previewImage && imageCheck.url === previewImage && (
              imageCheck.warning ? (
                <Alert status="warning">
                  <Alert.Indicator />
                  <Alert.Content>
                    <Alert.Title>This image may not show everywhere</Alert.Title>
                    <Alert.Description>{imageCheck.warning}</Alert.Description>
                  </Alert.Content>
                </Alert>
              ) : (
                imageCheck.info?.width && (
                  <p className="text-sm text-muted">
                    Image {imageCheck.info.width}×{imageCheck.info.height}
                    {imageCheck.info.bytes ? ` · ${bytes(imageCheck.info.bytes)}` : ''}
                  </p>
                )
              )
            )}
          </>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <Label id="share-codes-label">Share codes</Label>
        {codes.length > 0 && (
          <TagGroup aria-labelledby="share-codes-label" onRemove={(keys) => setCodes(codes.filter((c) => !keys.has(c)))}>
            <TagGroup.List>
              {codes.map((code) => (
                <Tag key={code} id={code} textValue={code}>
                  {code}
                  <Tag.RemoveButton />
                </Tag>
              ))}
            </TagGroup.List>
          </TagGroup>
        )}
        <TextField variant="secondary" aria-labelledby="share-codes-label" value={newCode} onChange={setNewCode}>
          <InputGroup variant="secondary">
            <InputGroup.Input
              placeholder="e.g. poster, linkedin, newsletter"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault(); // don't submit the form
                  addCode();
                }
              }}
            />
            <InputGroup.Suffix className="pe-1">
              <Button size="sm" variant="tertiary" onPress={addCode} isDisabled={!pendingCode || codes.includes(pendingCode)}>
                Add
              </Button>
            </InputGroup.Suffix>
          </InputGroup>
          <Description>
            One for each place you share this link. Copy the link with a code from the top of this dialog, and see clicks per code in Stats.
            Other codes still work; these are just the named ones.
          </Description>
        </TextField>
      </div>

      <div className="flex flex-col gap-2">
        <Label id="utm-label">UTM links</Label>
        {utms.length > 0 && (
          <TagGroup aria-labelledby="utm-label" onRemove={(keys) => setUtms(utms.filter((u) => !keys.has(utmKey(u))))}>
            <TagGroup.List>
              {utms.map((u) => (
                <Tag key={utmKey(u)} id={utmKey(u)} textValue={utmLabel(u)}>
                  {utmLabel(u)}
                  <Tag.RemoveButton />
                </Tag>
              ))}
            </TagGroup.List>
          </TagGroup>
        )}
        {/* Source and medium, then campaign and content: two aligned rows. */}
        <div
          className="grid grid-cols-2 gap-2"
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault(); // don't submit the form
              addUtm();
            }
          }}
        >
          {[
            ['source', 'Source', 'e.g. linkedin'],
            ['medium', 'Medium', 'e.g. social'],
            ['campaign', 'Campaign', 'e.g. launch'],
            ['content', 'Content', 'e.g. bio-link'],
          ].map(([key, label, placeholder]) => (
            <TextField key={key} variant="secondary" value={utmDraft[key]} onChange={(v) => setUtmDraft({ ...utmDraft, [key]: v })}>
              <Label className="text-xs">{label}</Label>
              <Input variant="secondary" placeholder={placeholder} autoCapitalize="off" autoCorrect="off" spellCheck={false} />
            </TextField>
          ))}
        </div>
        <Button variant="tertiary" onPress={addUtm} isDisabled={!utmDraft.source.trim()} className="self-end">
          Add UTM link
        </Button>
        <Description>
          For when the destination has its own analytics: UTM tags are passed on to it, while share codes are not. Clicks show under
          Sources, Campaigns and Ad content in Stats.
        </Description>
      </div>

      {error && (
        <Alert status="danger">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{error}</Alert.Title>
          </Alert.Content>
        </Alert>
      )}
    </form>
  );

  return (
    <Modal.Backdrop isOpen onOpenChange={(open) => !open && onClose()}>
      {/* center: HeroUI's "auto" pins the dialog to the bottom on phones but only fades it in. */}
      <Modal.Container size="lg" scroll="inside" placement="center">
        {/* Wider than HeroUI's lg, and a fixed height so switching tabs doesn't resize it. */}
        {/* p-4: tighter than HeroUI's p-6 (keep --dialog-pad in index.css in sync). */}
        <Modal.Dialog className="p-4 sm:max-w-2xl sm:h-[min(52rem,calc(100dvh-4rem))]">
          {/* Close button sits in the header row so it lines up with the heading. */}
          {/* HeroUI puts 8px between header and body; pb-1 makes it 12px, matching the footer gap below. */}
          <Modal.Header className="flex-row items-center justify-between gap-3 pb-1">
            <Modal.Heading className="truncate">{isNew ? 'New link' : isRoot ? 'Home page' : `/${link.slug}`}</Modal.Heading>
            <Modal.CloseTrigger className="static shrink-0" />
          </Modal.Header>
          <Modal.Body ref={dialogBodyRef} className="dialog-scroll scrollbar-on-scroll flex flex-col gap-4" onScroll={showScrollbarWhileScrolling}>
            {!isNew && <ShortLinkField url={`${origin}/${link.slug}`} onCopy={() => onCopy(link.slug)} />}
            {!isNew && (link.codes?.length > 0 || link.utms?.length > 0) && (
              <div className="-mt-1 flex flex-wrap items-center gap-1.5">
                <span className="me-1 text-xs text-muted">Copy for</span>
                {(link.codes ?? []).map((code) => (
                  <Button key={code} size="sm" variant="tertiary" onPress={() => onCopy(link.slug, { code })}>
                    <Copy />
                    {code}
                  </Button>
                ))}
                {(link.utms ?? []).map((u) => (
                  <Button
                    key={utmKey(u)}
                    size="sm"
                    variant="tertiary"
                    onPress={() => onCopy(link.slug, { utm_source: u.source, utm_medium: u.medium, utm_campaign: u.campaign, utm_content: u.content })}
                  >
                    <Copy />
                    {utmLabel(u)}
                  </Button>
                ))}
              </div>
            )}
            {isNew ? (
              details
            ) : (
              <Tabs selectedKey={tab} onSelectionChange={setTab}>
                <Tabs.ListContainer>
                  <Tabs.List aria-label="Link">
                    <Tabs.Tab id="stats">
                      Stats
                      <Tabs.Indicator />
                    </Tabs.Tab>
                    <Tabs.Tab id="details">
                      Details
                      <Tabs.Indicator />
                    </Tabs.Tab>
                  </Tabs.List>
                </Tabs.ListContainer>
                {/* HeroUI pads panels on all sides; drop the sides so content lines up with the tabs. */}
                <Tabs.Panel id="stats" className="px-0 pb-0 pt-4">
                  <Stats stats={stats.data} error={stats.error} codes={link.codes} />
                </Tabs.Panel>
                <Tabs.Panel id="details" className="px-0 pb-0 pt-4">
                  {details}
                </Tabs.Panel>
              </Tabs>
            )}
          </Modal.Body>
          {/* mt-3: 12px above the footer (HeroUI: 20px), same as below the header. */}
          <Modal.Footer className="mt-3">
            {!isNew && !(isRoot && link.isDefault) && (
              <Button variant="danger-soft" onPress={() => onDelete(link)} className="mr-auto">
                {isRoot ? 'Reset' : 'Delete'}
              </Button>
            )}
            <Button slot="close" variant="tertiary">
              {tab === 'stats' ? 'Close' : 'Cancel'}
            </Button>
            {tab === 'details' && (
              <Button type="submit" form="link-form" isPending={pending} isDisabled={!changed}>
                {isNew ? 'Create' : 'Save'}
              </Button>
            )}
          </Modal.Footer>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}

// Measures the dialog body's scrollbar so .dialog-scroll (index.css) can keep
// the content's right edge in line with the header.
function dialogBodyRef(el) {
  if (el) el.style.setProperty('--scrollbar', `${el.offsetWidth - el.clientWidth}px`);
}

// Marks the element as scrolling (see .scrollbar-on-scroll in index.css), and
// unmarks it a moment after scrolling stops. Writes the DOM directly so
// scrolling doesn't re-render the dialog.
const scrollTimers = new WeakMap();
function showScrollbarWhileScrolling(event) {
  const el = event.currentTarget;
  el.setAttribute('data-scrolling', '');
  clearTimeout(scrollTimers.get(el));
  scrollTimers.set(el, setTimeout(() => el.removeAttribute('data-scrolling'), 900));
}

// "linkedin · social · launch"
function utmLabel(u) {
  return [u.source, u.medium, u.campaign, u.content].filter(Boolean).join(' · ');
}

// The short link itself, read-only, with a copy button.
function ShortLinkField({ url, onCopy }) {
  return (
    <TextField variant="secondary" aria-label="Short link" value={url} isReadOnly>
      <InputGroup variant="secondary">
        <InputGroup.Input className="font-medium" />
        <InputGroup.Suffix className="pe-1">
          <Button isIconOnly size="sm" variant="ghost" aria-label="Copy short link" onPress={onCopy}>
            <Copy />
          </Button>
        </InputGroup.Suffix>
      </InputGroup>
    </TextField>
  );
}

function hostnameOf(url) {
  try {
    return new URL(withScheme(url)).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

// Roughly how a chat app unfurls the link.
function PreviewCard({ host, title, description, image, loading }) {
  const [failed, setFailed] = useState(null);
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">How it’ll look</span>
      <Card variant="secondary" className="overflow-hidden p-0 shadow-none">
        {image !== null && (
          <div className="relative grid aspect-[1.91/1] place-items-center overflow-hidden bg-default text-muted">
            {image && failed !== image ? (
              <img src={image} alt="" referrerPolicy="no-referrer" onError={() => setFailed(image)} className="absolute inset-0 size-full object-cover" />
            ) : (
              <Picture className="size-6" />
            )}
          </div>
        )}
        <Card.Header className="p-3">
          <Card.Description className="text-xs">{loading ? 'Reading the destination’s preview…' : host}</Card.Description>
          <Card.Title className="line-clamp-2 text-base">{title}</Card.Title>
          {description && <Card.Description className="line-clamp-2">{description}</Card.Description>}
        </Card.Header>
      </Card>
    </div>
  );
}
