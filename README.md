# truvane

Official Node.js SDK for the [Truvane Image](https://truvane.ai) forensics API — tells you whether a product damage photo is real or AI-generated.

## Install

```
npm install truvane
```

## Usage

```ts
import { TruvaneClient } from "truvane";
import { readFile } from "node:fs/promises";

const client = new TruvaneClient({ apiKey: "tv_..." });

const image = await readFile("damage.jpg");
const result = await client.verify({ image });

console.log(result.authentic, result.confidence);
```

You can also pass a file path, a `Buffer`/`Blob`, or a remote image URL:

```ts
await client.verify({ image: "damage.jpg" });
await client.verify({ imageUrl: "https://cdn.example.com/damage.jpg" });
```

### Errors

```ts
import { TruvaneAuthError, TruvaneRateLimitError, TruvaneValidationError } from "truvane";

try {
  await client.verify({ image: "damage.jpg" });
} catch (err) {
  if (err instanceof TruvaneAuthError) { /* invalid or revoked API key */ }
  if (err instanceof TruvaneRateLimitError) { /* too many requests / quota exceeded */ }
  if (err instanceof TruvaneValidationError) { /* bad image, unsupported format, or bad imageUrl */ }
}
```

## API key

Get a key from your Truvane contact, then either set it in your environment:

```
export TRUVANE_API_KEY=tv_...
```

or pass it explicitly: `new TruvaneClient({ apiKey: "tv_..." })`.

Requires Node.js 18 or later (uses the built-in `fetch`).
