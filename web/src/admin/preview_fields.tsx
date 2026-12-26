import { Picture } from "@gravity-ui/icons";
import {
  Alert,
  Card,
  Input,
  Label,
  Skeleton,
  TextArea,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
} from "@heroui/react";
import { useEffect, useRef, useState } from "react";

import type { LinkPreview } from "../../../server/links";
import { checkImage, loadPagePreview } from "./admin_api";
import type { CheckedImage } from "./admin_api";
import { FormTextField } from "./form_helpers";


const TYPING_MILLISECONDS = 500;

type ImageChoice = "destination" | "custom" | "none";

type PreviewFieldsProps = {
  preview: LinkPreview;

  // The destination of the link.
  url: string;
  isProtected: boolean;
  onChange: (preview: LinkPreview) => void;
};

export function PreviewFields({ preview, url, isProtected, onChange }: PreviewFieldsProps) {
  // A link with a password keeps its destination private, so its preview does too.
  const destinationUrl = isProtected ? null : readWebAddress(url);
  const destination = useLoaded(destinationUrl, loadPagePreview);

  // A new preview starts with the texts of the destination.
  const canFillIn = useRef(Object.keys(preview).length === 0);

  useEffect(() => {
    if (canFillIn.current && destination !== null) {
      canFillIn.current = false;
      onChange({
        ...preview,
        title: preview.title || destination.title,
        description: preview.description || destination.description,
      });
    }
  }, [destination]);

  const imageChoice = findImageChoice(preview);
  const customImage = readWebAddress(preview.image ?? "");
  const image = { destination: destination?.image, custom: customImage, none: null }[imageChoice];

  function chooseImage(choice: ImageChoice) {
    const { image: _image, noImage: _noImage, ...texts } = preview;
    const changes = { destination: {}, custom: { image: "" }, none: { noImage: true } };
    onChange({ ...texts, ...changes[choice] });
  }

  return (
    <>
      <TextField
        maxLength={200}
        value={preview.title ?? ""}
        variant="secondary"
        onChange={(title) => onChange({ ...preview, title })}
      >
        <Label>Title</Label>
        <Input placeholder={destination?.title} />
      </TextField>
      <TextField
        maxLength={500}
        value={preview.description ?? ""}
        variant="secondary"
        onChange={(description) => onChange({ ...preview, description })}
      >
        <Label>Description</Label>
        <TextArea placeholder={destination?.description} rows={2} />
      </TextField>
      <div className="flex items-center justify-between gap-4">
        <span className="text-sm font-medium">Image</span>
        <ToggleButtonGroup
          aria-label="Image"
          disallowEmptySelection
          selectedKeys={[imageChoice]}
          selectionMode="single"
          size="sm"
          onSelectionChange={([choice]) => chooseImage(choice as ImageChoice)}
        >
          <ToggleButton id="destination">Original</ToggleButton>
          <ToggleButton id="custom">
            <ToggleButtonGroup.Separator />
            Custom
          </ToggleButton>
          <ToggleButton id="none">
            <ToggleButtonGroup.Separator />
            None
          </ToggleButton>
        </ToggleButtonGroup>
      </div>
      {imageChoice === "custom" ? (
        <FormTextField
          isRequired
          inputMode="url"
          label="Address of the image"
          placeholder="example.com/image.png"
          value={preview.image ?? ""}
          onChange={(newImage) => onChange({ ...preview, image: newImage })}
        />
      ) : null}
      <PreviewCard
        title={preview.title || destination?.title || nameHost(destinationUrl)}
        description={preview.description || destination?.description}
        image={image ?? null}
        hasImage={imageChoice === "custom" || (imageChoice === "destination" && !isProtected)}
        isLoading={destinationUrl !== null && destination === null}
      />
      <ImageCheck image={image ?? null} />
      {isProtected ? (
        <p className="text-sm text-pretty text-muted">
          With a password, apps only show what you enter here.
        </p>
      ) : null}
    </>
  );
}

function findImageChoice({ image, noImage }: LinkPreview): ImageChoice {
  if (noImage) {
    return "none";
  }

  return image === undefined ? "destination" : "custom";
}

/**
 * Reads what was typed like the server does, or returns null if it is no web address yet.
 */
function readWebAddress(text: string): string | null {
  const trimmed = text.trim();
  const address = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return /^https?:\/\/[^\s/]+\.[^\s]+$/.test(address) ? address : null;
}

function nameHost(address: string | null): string {
  return address === null ? "Protected link" : new URL(address).hostname;
}

/**
 * Loads something about an address once it is no longer being typed. Returns null until
 * then, and an empty object if it cannot be loaded.
 */
function useLoaded<Result extends object>(
  address: string | null,
  load: (address: string) => Promise<Result>,
): Partial<Result> | null {
  const [loaded, setLoaded] = useState<{ address: string; result: Partial<Result> } | null>(null);

  useEffect(() => {
    if (address === null) {
      return;
    }

    let isLatest = true;
    const timer = setTimeout(async () => {
      const result = await load(address).catch(() => ({}));

      if (isLatest) {
        setLoaded({ address, result });
      }
    }, TYPING_MILLISECONDS);

    return () => {
      isLatest = false;
      clearTimeout(timer);
    };
  }, [address]);

  return loaded !== null && loaded.address === address ? loaded.result : null;
}

type PreviewCardProps = {
  title: string;
  description?: string;
  image: string | null;
  hasImage: boolean;
  isLoading: boolean;
};

/**
 * Shows the link roughly as a chat app does.
 */
function PreviewCard({ title, description, image, hasImage, isLoading }: PreviewCardProps) {
  const [failedImage, setFailedImage] = useState<string | null>(null);

  return (
    <Card
      aria-label="Preview"
      className="w-full max-w-sm gap-0 self-center overflow-hidden p-0"
      variant="secondary"
    >
      {hasImage ? (
        <div className="flex aspect-[1.91] items-center justify-center bg-default text-muted">
          {image === null || image === failedImage ? (
            <Picture className="size-6" />
          ) : (
            <img
              alt=""
              className="size-full object-cover"
              referrerPolicy="no-referrer"
              src={image}
              onError={() => setFailedImage(image)}
            />
          )}
        </div>
      ) : null}
      <Card.Header className="p-4">
        {isLoading ? (
          <Skeleton className="my-1 h-4 w-40 rounded-full" />
        ) : (
          <Card.Title className="line-clamp-2">{title}</Card.Title>
        )}
        {description ? (
          <Card.Description className="line-clamp-2">{description}</Card.Description>
        ) : null}
        <Card.Description>{location.host}</Card.Description>
      </Card.Header>
    </Card>
  );
}

function ImageCheck({ image }: { image: string | null }) {
  const info = useLoaded<CheckedImage>(image, checkImage);

  if (info === null) {
    return null;
  }

  if (!info.problem) {
    return info.width === undefined ? null : (
      <p className="text-center text-sm text-muted">{describeSize(info)}</p>
    );
  }

  return (
    <Alert status="warning">
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>{info.problem}</Alert.Title>
      </Alert.Content>
    </Alert>
  );
}

function describeSize({ width, height, bytes }: Partial<CheckedImage>): string {
  const pixels = `${width} × ${height}`;
  return bytes === undefined ? pixels : `${pixels}, ${Math.ceil(bytes / 1024)} KB`;
}
