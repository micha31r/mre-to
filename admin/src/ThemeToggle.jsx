import { Display, Moon, Sun } from '@gravity-ui/icons';
import { ToggleButton, ToggleButtonGroup, Tooltip } from '@heroui/react';

const OPTIONS = [
  { id: 'system', label: 'Device theme', Icon: Display },
  { id: 'light', label: 'Light theme', Icon: Sun },
  { id: 'dark', label: 'Dark theme', Icon: Moon },
];

// Device / light / dark, as one pill. `useTheme` (in App) saves the choice.
export default function ThemeToggle({ theme, setTheme }) {
  return (
    <ToggleButtonGroup
      aria-label="Theme"
      size="sm"
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={new Set([theme])}
      onSelectionChange={(keys) => {
        const [next] = keys;
        if (next) setTheme(next);
      }}
    >
      {OPTIONS.map(({ id, label, Icon }) => (
        <Tooltip key={id} delay={300}>
          <ToggleButton id={id} isIconOnly aria-label={label}>
            <Icon />
          </ToggleButton>
          <Tooltip.Content>{label}</Tooltip.Content>
        </Tooltip>
      ))}
    </ToggleButtonGroup>
  );
}
