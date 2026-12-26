import { useEffect, useState } from "react";

import type { Link } from "../../../server/links";
import { LoggedOutError, listLinks } from "./admin_api";
import { useAction } from "./form_helpers";
import { LinkPage } from "./link_page";
import { LinksPage } from "./links_page";
import { LogInPage } from "./log_in_page";
import { usePageHash } from "./page_hash";


const REFRESH_MILLISECONDS = 10_000;

export function AdminPage() {
  const [links, setLinks] = useState<Link[] | null>(null);
  const [search, setSearch] = useState("");
  const { error, run } = useAction();
  const pageHash = usePageHash();

  function loadLinks() {
    return run(async () => setLinks(await listLinks()));
  }

  useEffect(() => {
    loadLinks();
  }, []);

  useEffect(() => {
    // Shows what was changed in another window, and tries again after a failure later.
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        listLinks().then(setLinks).catch(() => {});
      }
    }, REFRESH_MILLISECONDS);

    return () => clearInterval(timer);
  }, []);

  if (error instanceof LoggedOutError) {
    return <LogInPage needsCode={error.needsCode} onLoggedIn={loadLinks} />;
  }

  const openSlug = pageHash.startsWith("links/") ? pageHash.slice("links/".length) : null;
  const openLink = links?.find((link) => link.slug === openSlug);

  if (pageHash === "new" || openLink !== undefined) {
    return <LinkPage key={pageHash} link={openLink ?? null} onChanged={loadLinks} />;
  }

  return (
    <LinksPage
      links={links}
      error={error}
      search={search}
      onSearch={setSearch}
      onChanged={loadLinks}
    />
  );
}
