import { Gear } from "@gravity-ui/icons";
import { Button, Dropdown, Header, Label, Typography, useTheme } from "@heroui/react";
import type { ReactNode } from "react";

import { logOut } from "./admin_api";
import { openPageHash } from "./page_hash";


type PageProps = {
  title: string;

  // Shows the way back to the list of links.
  isInList?: boolean;

  // The page's main buttons.
  actions: ReactNode;
  children: ReactNode;
};

export function Page({ title, isInList = false, actions, children }: PageProps) {
  return (
    <>
      <header className="sticky top-0 z-10 border-b border-separator bg-background">
        <div className="mx-auto flex h-14 max-w-2xl items-center gap-2 px-4">
          {isInList ? (
            <>
              <Button
                className="-ms-3 text-muted"
                size="sm"
                variant="ghost"
                onPress={() => openPageHash("")}
              >
                Links
              </Button>
              <span aria-hidden className="-ms-2 text-muted">
                /
              </span>
            </>
          ) : null}
          <Typography type="h1" className="me-auto truncate text-base font-medium">
            {title}
          </Typography>
          {actions}
        </div>
      </header>
      <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 pt-6 pb-8">{children}</main>
    </>
  );
}

const THEMES = [
  { id: "system", label: "System" },
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
];

export function SettingsMenu() {
  const { theme, setTheme } = useTheme();

  async function endSession() {
    await logOut().catch(() => {});
    location.reload();
  }

  return (
    <Dropdown>
      <Button isIconOnly aria-label="Settings" size="sm" variant="ghost">
        <Gear />
      </Button>
      <Dropdown.Popover placement="bottom end">
        <Dropdown.Menu aria-label="Settings">
          <Dropdown.Section
            disallowEmptySelection
            selectedKeys={[theme]}
            selectionMode="single"
            onSelectionChange={(keys) => setTheme(String([...keys][0]))}
          >
            <Header>Theme</Header>
            {THEMES.map(({ id, label }) => (
              <Dropdown.Item key={id} id={id} textValue={label}>
                <Dropdown.ItemIndicator />
                <Label>{label}</Label>
              </Dropdown.Item>
            ))}
          </Dropdown.Section>
          <Dropdown.Item
            className="ps-7"
            id="log_out"
            textValue="Log out"
            onAction={endSession}
          >
            <Label>Log out</Label>
          </Dropdown.Item>
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}
